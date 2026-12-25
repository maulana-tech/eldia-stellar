// Brings Soroswap testnet's XLM/EURC pool to the euro's price, so an account can swap to EURC.
//
//   bun run --cwd apps/stellar-demo eurc-pool
//
// Nobody sells EURC on testnet, so it comes from Circle's faucet, which needs a browser and a
// captcha and pays one address 20 EURC at a time. Soroswap keeps one pool per pair, and both EURC
// pools there were made by someone else at absurd prices: USDC/EURC at about 8,400 USDC to the
// euro, which would take hundreds of EURC to fix, and XLM/EURC at about 72,000 XLM, which takes
// about 38. So this script fixes XLM/EURC, and the app swaps USDC and EURC through XLM
// (`swapRoute` in `@eldia/stellar`).
//
// It opens the admin's EURC trustline, collects any EURC the helper key `orbit-eurc` was paid by
// the faucet, sells just enough EURC into the pool to bring it to 1.15 USDC per euro (priced in XLM
// by our own USDC/XLM pool), adds what is left as liquidity at that price, and reads the quote back.
// Run it again after another faucet payment and it moves the price the rest of the way, or adds.

import { SWAP_NAME, swapPath, TESTNET } from "@eldia/stellar";
import {
  Asset,
  BASE_FEE,
  Horizon,
  Keypair,
  nativeToScVal,
  Operation,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk";
import { adminKeypair, call, dep, i128, PASSPHRASE, read, scAddr, USDC } from "./lib";

const EURC_ISSUER = "GB3Q6QDZYTHWT7E5PVS3W7FUT5GVAFC5KSZFFLPU25GO7VTC3NM2ZTVO";
/** USDC per EURC, in base units per one: about the euro's price in dollars. */
const USDC_PER_EURC = 11_500_000n;
const FACTORY = "CDP3HMUH6SMS3S7NPGNDJLULCOXXEPSHY4JKUKMBNQMATHDHWXRRJTBY";
const horizon = new Horizon.Server(
  process.env.HORIZON_URL ?? "https://horizon-testnet.stellar.org",
);
const eurc = new Asset("EURC", EURC_ISSUER);
const show = (units: bigint, unit: string) =>
  `${units / USDC}.${(units % USDC).toString().padStart(7, "0").slice(0, 4)} ${unit}`;
const sqrt = (n: bigint) => {
  if (n < 2n) return n;
  let x = n;
  let y = (x + 1n) / 2n;
  while (y < x) {
    x = y;
    y = (x + n / x) / 2n;
  }
  return x;
};

const admin = await adminKeypair();
const balanceOf = async (who: string) =>
  (await read(admin, TESTNET.eurc_sac, "balance", [scAddr(who)])) as bigint;

async function classic(from: Keypair, op: xdr.Operation) {
  const account = await horizon.loadAccount(from.publicKey());
  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
    .addOperation(op)
    .setTimeout(60)
    .build();
  tx.sign(from);
  return (await horizon.submitTransaction(tx)).hash;
}

// 1. The admin's trustline.
const lines = (await horizon.loadAccount(admin.publicKey())).balances;
if (
  !lines.some((b) => "asset_code" in b && b.asset_code === "EURC" && b.asset_issuer === EURC_ISSUER)
)
  console.log(
    `  EURC trustline opened  ${await classic(admin, Operation.changeTrust({ asset: eurc }))}`,
  );

// 2. What the helper key was paid by the faucet, moved to the admin.
const helperSecret = Bun.spawnSync(["stellar", "keys", "show", "orbit-eurc"]);
if (helperSecret.exitCode === 0) {
  const helper = Keypair.fromSecret(helperSecret.stdout.toString().trim());
  const has = await balanceOf(helper.publicKey()).catch(() => 0n);
  if (has > 0n) {
    const amount = `${has / USDC}.${(has % USDC).toString().padStart(7, "0")}`;
    const hash = await classic(
      helper,
      Operation.payment({ destination: admin.publicKey(), asset: eurc, amount }),
    );
    console.log(`  collected ${show(has, "EURC")} from orbit-eurc  ${hash}`);
  }
}

const held = await balanceOf(admin.publicKey());
if (held === 0n) {
  console.log(`
  The admin holds no EURC. At https://faucet.circle.com choose EURC and Stellar testnet, and
  paste ${admin.publicKey()} (or orbit-eurc's address). Then run this again.`);
  process.exit(0);
}
console.log(`  admin holds ${show(held, "EURC")}`);

// 3. The pool as it stands, and the price it should have.
type Reserves = { eurc: bigint; xlm: bigint };
const pair = String(
  await read(admin, FACTORY, "get_pair", [scAddr(TESTNET.xlm_sac), scAddr(TESTNET.eurc_sac)]),
);
async function reserves(): Promise<Reserves> {
  const [a, b] = (await read(admin, pair, "get_reserves", [])) as bigint[];
  const t0 = String(await read(admin, pair, "token_0", []));
  return t0 === TESTNET.eurc_sac
    ? { eurc: a ?? 0n, xlm: b ?? 0n }
    : { eurc: b ?? 0n, xlm: a ?? 0n };
}
const amountsOut = async (amount: bigint, path: string[]) => {
  const out = (await read(admin, dep.soroswap_router, "router_get_amounts_out", [
    i128(amount),
    xdr.ScVal.scvVec(path.map(scAddr)),
  ])) as bigint[];
  return out[out.length - 1] ?? 0n;
};
// XLM per EURC at the euro's price: 1.15 USDC, in XLM at what our USDC/XLM pool pays for it.
const xlmPerEurc = await amountsOut(USDC_PER_EURC, [TESTNET.usdc_sac, TESTNET.xlm_sac]);
let r = await reserves();
console.log(
  `  pool ${pair}: ${show(r.eurc, "EURC")} and ${show(r.xlm, "XLM")}, ${show((r.xlm * USDC) / r.eurc, "XLM")} per EURC; fair is ${show(xlmPerEurc, "XLM")}`,
);

// 4. Sell EURC until the pool's price is the fair one: x * y stays k, so the EURC side must reach
//    sqrt(k / price). Keep a cent back.
const target = sqrt((r.eurc * r.xlm * USDC) / xlmPerEurc);
const need = target - r.eurc;
const spare = held - 100_000n;
const deadline = () => nativeToScVal(BigInt(Math.floor(Date.now() / 1000) + 600), { type: "u64" });
if (need > 0n && spare > 0n) {
  const sell = need < spare ? need : spare;
  const quoted = await amountsOut(sell, [TESTNET.eurc_sac, TESTNET.xlm_sac]);
  const sold = await call(admin, dep.soroswap_router, "swap_exact_tokens_for_tokens", [
    i128(sell),
    i128((quoted * 99n) / 100n),
    xdr.ScVal.scvVec([scAddr(TESTNET.eurc_sac), scAddr(TESTNET.xlm_sac)]),
    scAddr(admin.publicKey()),
    deadline(),
  ]);
  if (!sold.ok) throw new Error(`swap: ${sold.error}`);
  console.log(`  sold ${show(sell, "EURC")} for ${show(quoted, "XLM")}  ${sold.hash}`);
  if (sell < need)
    console.log(
      `  ${show(need - sell, "EURC")} more is needed to reach the fair price: fetch more and run again`,
    );
  r = await reserves();
}

// 5. What is left goes in as liquidity at the pool's price, once that price is the fair one.
const left = (await balanceOf(admin.publicKey())) - 100_000n;
const price = (r.xlm * USDC) / r.eurc;
const close = price * 100n <= xlmPerEurc * 103n && price * 100n >= xlmPerEurc * 97n;
if (close && left > 1_000_000n) {
  const xlmIn = (left * r.xlm) / r.eurc;
  const added = await call(admin, dep.soroswap_router, "add_liquidity", [
    scAddr(TESTNET.xlm_sac),
    scAddr(TESTNET.eurc_sac),
    i128(xlmIn),
    i128(left),
    i128((xlmIn * 95n) / 100n),
    i128((left * 95n) / 100n),
    scAddr(admin.publicKey()),
    deadline(),
  ]);
  if (!added.ok) throw new Error(`add_liquidity: ${added.error}`);
  console.log(`  added ${show(left, "EURC")} and ${show(xlmIn, "XLM")}  ${added.hash}`);
  r = await reserves();
}

// 6. Read back: what 1 USDC buys along the app's route, and the pool.
const one = await amountsOut(USDC, swapPath("usdc", "eurc"));
console.log(`  pool now ${show(r.eurc, "EURC")} and ${show(r.xlm, "XLM")}`);
console.log(
  `  1 ${SWAP_NAME.usdc} buys ${show(one, "EURC")} through XLM (fair: ${show((USDC * USDC) / USDC_PER_EURC, "EURC")})`,
);
