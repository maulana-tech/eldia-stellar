import { swapArgs, swapPath } from "@eldia/stellar";
import {
  Asset,
  BASE_FEE,
  Horizon,
  Keypair,
  Operation,
  rpc,
  TransactionBuilder,
  type xdr,
} from "@stellar/stellar-sdk";
import { balanceOf, quote, server, settle, xlmBalanceOf } from "./chain";
import { dep, env, PASSPHRASE } from "./env";
import { kept } from "./kept";

/**
 * The test trader. Nobody on testnet trades the USDC/XLM pool for long, so its chart is mostly
 * flat lines. When `MARKET_BOT=1`, this trades it now and then with its own key: a few thousand
 * XLM each way, leaning back towards half XLM and half USDC, so the price wanders and comes back.
 * Its trades are real swaps on chain, and Trade marks each one as the test trader's
 * (`isTestTrader`), so nothing it does passes for someone else's.
 *
 * It holds only test money and can reach nothing else: it is a plain Stellar account, not the
 * relayer, and the relayer never signs for it. Its key is `MARKET_BOT_SECRET`, or a fresh friendbot
 * key at each start. Every address it has used is kept (`kind: "market-bot"`, public keys only), so
 * older trades stay marked after a restart. When it runs low, friendbot funds a new account that is
 * merged into it.
 */

const ONE = 10_000_000n;
/** XLM it always keeps, for its reserve and fees. */
const KEEP_XLM = 100n * ONE;
/** Below this much, in XLM at the pool's price, it takes another friendbot account. */
const REFILL_BELOW = 4_000n * ONE;
/** A trade, in XLM, between these. */
const MIN_TRADE = 1_500n * ONE;
const MAX_TRADE = 6_000n * ONE;
/** The least it accepts back, under the quote. */
const SLIPPAGE_BPS = 200n;

export type Side = "sell-xlm" | "buy-xlm";

/**
 * The next trade, from what it holds (both in XLM at the pool's price) and two random numbers in
 * [0, 1): which side, leaning seven in ten towards evening out, and how much, within what it can
 * spend. Null when it cannot trade. Pure.
 */
export function nextTrade(
  xlm: bigint,
  usdcAsXlm: bigint,
  pickSide: number,
  pickSize: number,
): { side: Side; xlm: bigint } | null {
  const lean: Side = xlm > usdcAsXlm ? "sell-xlm" : "buy-xlm";
  const side: Side = pickSide < 0.7 ? lean : lean === "sell-xlm" ? "buy-xlm" : "sell-xlm";
  const room = side === "sell-xlm" ? xlm - KEEP_XLM : usdcAsXlm;
  const want = MIN_TRADE + ((MAX_TRADE - MIN_TRADE) * BigInt(Math.floor(pickSize * 1000))) / 1000n;
  const size = want < room ? want : room;
  return size >= MIN_TRADE / 2n ? { side, xlm: size } : null;
}

export const needsRefill = (xlm: bigint, usdcAsXlm: bigint) => xlm + usdcAsXlm < REFILL_BELOW;

const addresses = new Set(kept.all<{ address: string }>("market-bot").map((r) => r.address));

/** Whether an address is the test trader's, now or before a restart. */
export const isTestTrader = (address: string) => addresses.has(address);

const horizon = new Horizon.Server(env.horizonUrl);
const usdc = () => new Asset("USDC", dep.usdc_issuer);

async function friendbot(address: string): Promise<void> {
  const res = await fetch(`https://friendbot.stellar.org/?addr=${address}`);
  if (!res.ok) throw new Error(`friendbot refused: ${res.status}`);
}

async function botKey(): Promise<Keypair> {
  if (process.env.MARKET_BOT_SECRET) return Keypair.fromSecret(process.env.MARKET_BOT_SECRET);
  const kp = Keypair.random();
  await friendbot(kp.publicKey());
  return kp;
}

/** Classic operations, sent through Horizon with the bot as source. */
async function classic(kp: Keypair, ops: xdr.Operation[]) {
  const account = await horizon.loadAccount(kp.publicKey());
  const b = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: PASSPHRASE });
  for (const op of ops) b.addOperation(op);
  const tx = b.setTimeout(60).build();
  tx.sign(kp);
  await horizon.submitTransaction(tx);
}

/** A trustline for USDC. */
async function ensureTrustlines(kp: Keypair): Promise<void> {
  const account = await horizon.loadAccount(kp.publicKey());
  const has = (code: string, issuer: string) =>
    account.balances.some(
      (b) => "asset_code" in b && b.asset_code === code && b.asset_issuer === issuer,
    );
  const ops: xdr.Operation[] = [];
  if (!has("USDC", dep.usdc_issuer)) ops.push(Operation.changeTrust({ asset: usdc() }));
  if (ops.length) await classic(kp, ops);
}

/** Another friendbot account, merged into the bot: about 10,000 more XLM. */
async function refill(kp: Keypair): Promise<void> {
  const extra = Keypair.random();
  await friendbot(extra.publicKey());
  const account = await horizon.loadAccount(extra.publicKey());
  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
    .addOperation(Operation.accountMerge({ destination: kp.publicKey() }))
    .setTimeout(60)
    .build();
  tx.sign(extra);
  await horizon.submitTransaction(tx);
}

/** One swap through Soroswap's router, the bot's own call, its output read back. */
async function swap(kp: Keypair, path: string[], amountIn: bigint): Promise<string> {
  const out = await quote(amountIn, path);
  const minOut = out - (out * SLIPPAGE_BPS) / 10_000n;
  const deadline = BigInt(Math.floor(Date.now() / 1000) + 300);
  const source = await server.getAccount(kp.publicKey());
  const tx = new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
    .addOperation(
      Operation.invokeContractFunction({
        contract: dep.soroswap_router,
        function: "swap_exact_tokens_for_tokens",
        args: swapArgs(amountIn, minOut, path, kp.publicKey(), deadline),
      }),
    )
    .setTimeout(60)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(sim.error.split("\n")[0]);
  const ready = rpc.assembleTransaction(tx, sim).build();
  ready.sign(kp);
  const res = await server.sendTransaction(ready);
  if (res.status === "ERROR") throw new Error("the network would not take the swap");
  const done = await settle(res.hash);
  if (!done.ok) throw new Error(`${done.refused.detail} (${res.hash})`);
  return res.hash;
}

/** One turn: read what it holds, top it up if low, then trade once. */
export async function tradeOnce(kp: Keypair): Promise<string | null> {
  const [xlm, usd] = await Promise.all([
    xlmBalanceOf(kp.publicKey()),
    balanceOf(kp.publicKey()).catch(() => 0n),
  ]);
  // USDC in XLM at the pool's price: what one XLM fetches, read from the router.
  const perXlm = await quote(ONE, swapPath("xlm", "usdc"));
  const usdAsXlm = perXlm > 0n ? (usd * ONE) / perXlm : 0n;
  if (needsRefill(xlm, usdAsXlm)) {
    await refill(kp);
    return null;
  }
  const t = nextTrade(xlm, usdAsXlm, Math.random(), Math.random());
  if (!t) return null;
  const amountIn = t.side === "sell-xlm" ? t.xlm : (t.xlm * perXlm) / ONE;
  return swap(
    kp,
    t.side === "sell-xlm" ? swapPath("xlm", "usdc") : swapPath("usdc", "xlm"),
    amountIn,
  );
}

/** Starts the test trader when `MARKET_BOT=1`: a trade every few minutes, never two at once. */
export function startMarketBot(): void {
  if (process.env.MARKET_BOT !== "1") return;
  const every = Number(process.env.MARKET_BOT_EVERY_MS ?? 5 * 60_000);
  void (async () => {
    let kp: Keypair;
    try {
      kp = await botKey();
      await ensureTrustlines(kp);
    } catch (err) {
      console.warn(`test trader not started: ${(err as Error).message}`);
      return;
    }
    addresses.add(kp.publicKey());
    kept.put("market-bot", kp.publicKey(), { address: kp.publicKey() });
    console.log(`test trader ${kp.publicKey()}, every ${Math.round(every / 60_000)} min`);
    const turn = async () => {
      try {
        const hash = await tradeOnce(kp);
        if (hash) console.log(`test trader swapped: ${hash}`);
      } catch (err) {
        console.warn(`test trader: ${(err as Error).message}`);
      }
      // Some jitter, so its trades do not fall on the same minute of every candle.
      setTimeout(turn, every * (0.7 + Math.random() * 0.6));
    };
    void turn();
  })();
}
