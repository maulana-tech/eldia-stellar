import {
  credentialAddress,
  firstLine,
  i128,
  type Refusal,
  refusal,
  SWAP_ASSETS,
  type SwapAsset,
  sacOf,
  scAddr,
} from "@eldia/stellar";
import {
  Account,
  Address,
  BASE_FEE,
  Keypair,
  Operation,
  rpc,
  scValToNative,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk";
import { dep, env, PASSPHRASE } from "./env";

/**
 * The relayer: one testnet account that pays every fee.
 *
 * It can pay and nothing else. A card account's money only moves on the account's own signature,
 * which the browser makes; the relayer never holds a key that can authorise a transfer. What it
 * would sign on its own behalf is refused before simulation (see `assertNoSourceAuth`).
 */

/** A refusal read from whichever of our contracts raised it. */
const refuse = (sim: rpc.Api.SimulateTransactionErrorResponse) =>
  refusal(sim, [dep.card_policy, dep.card_policy_previous], dep.recovery_policy, dep.merchant_pay);

export const server = new rpc.Server(env.rpcUrl);

let relayer: Promise<Keypair> | null = null;
/** Memoised as a promise, so two requests at start-up get the same key rather than two. */
export function relayerKey(): Promise<Keypair> {
  relayer ??= (async () => {
    if (env.relayerSecret) return Keypair.fromSecret(env.relayerSecret);
    const kp = Keypair.random();
    const res = await fetch(`https://friendbot.stellar.org/?addr=${kp.publicKey()}`);
    if (!res.ok) throw new Error(`friendbot refused to fund a relayer: ${res.status}`);
    console.warn(`RELAYER_SECRET unset: using a fresh testnet relayer ${kp.publicKey()}`);
    return kp;
  })().catch((err) => {
    relayer = null;
    throw err;
  });
  return relayer;
}

/** One transaction from the relayer at a time, so two requests never take the same sequence
 *  number. Only building and sending is serialised; waiting for the ledger is not. */
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(work: () => Promise<T>): Promise<T> {
  const next = queue.then(work, work);
  queue = next.catch(() => undefined);
  return next;
}

export type Sent =
  | { ok: true; hash: string; value: unknown; ledger: number }
  | { ok: false; refused: Refusal; hash?: string };

/** The most the relayer pays for one call, in stroops. Testnet XLM, but a cap is still a cap. */
const MAX_FEE = 5_000_000;

/** Simulated, never sent. The source only has to be well formed for a read. */
export async function read(contract: string, fn: string, args: xdr.ScVal[]): Promise<unknown> {
  const kp = await relayerKey();
  const tx = new TransactionBuilder(new Account(kp.publicKey(), "0"), {
    fee: BASE_FEE,
    networkPassphrase: PASSPHRASE,
  })
    .addOperation(Operation.invokeContractFunction({ contract, function: fn, args }))
    .setTimeout(60)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(`${fn}: ${firstLine(sim.error)}`);
  return sim.result ? scValToNative(sim.result.retval) : undefined;
}

export const balanceOf = async (who: string): Promise<bigint> =>
  (await read(dep.usdc_sac, "balance", [scAddr(who)])) as bigint;

/** XLM in the native asset's contract, which a contract account holds without a trustline. */
export const xlmBalanceOf = async (who: string): Promise<bigint> =>
  (await read(dep.xlm_sac, "balance", [scAddr(who)])) as bigint;

export const eurcBalanceOf = async (who: string): Promise<bigint> =>
  (await read(dep.eurc_sac, "balance", [scAddr(who)])) as bigint;

/** What an account holds of each asset it can swap, read from each asset's contract. */
export async function holdingsOf(who: string): Promise<Record<SwapAsset, bigint>> {
  const units = await Promise.all(
    SWAP_ASSETS.map((a) =>
      (read(sacOf(a, dep), "balance", [scAddr(who)]) as Promise<bigint>).catch(() => 0n),
    ),
  );
  return Object.fromEntries(SWAP_ASSETS.map((a, i) => [a, units[i] ?? 0n])) as Record<
    SwapAsset,
    bigint
  >;
}

/**
 * What Soroswap would pay out for `amountIn` along `path`, read from the router. A quote, not a
 * promise: the swap itself carries a minimum and the router refuses below it.
 */
export async function quote(amountIn: bigint, path: readonly string[]): Promise<bigint> {
  const out = (await read(dep.soroswap_router, "router_get_amounts_out", [
    i128(amountIn),
    xdr.ScVal.scvVec(path.map(scAddr)),
  ])) as bigint[];
  const last = out[out.length - 1];
  if (last === undefined) throw new RelayError("no quote");
  return last;
}

/** The relayer must never be asked to authorise anything itself. */
function assertNoSourceAuth(entries: xdr.SorobanAuthorizationEntry[]): void {
  for (const e of entries) {
    if (credentialAddress(e) === null) {
      throw new RelayError("the call asks the fee payer to authorise it, which it never does");
    }
  }
}

export class RelayError extends Error {}

/**
 * Step one of a signed call: simulate in recording mode and hand back the auth entries the
 * account has to sign. Nothing is sent.
 */
export async function prepare(
  contract: string,
  fn: string,
  args: xdr.ScVal[],
): Promise<
  | { ok: true; entries: xdr.SorobanAuthorizationEntry[]; latestLedger: number }
  | { ok: false; refused: Refusal }
> {
  const kp = await relayerKey();
  const tx = new TransactionBuilder(new Account(kp.publicKey(), "0"), {
    fee: BASE_FEE,
    networkPassphrase: PASSPHRASE,
  })
    .addOperation(Operation.invokeContractFunction({ contract, function: fn, args }))
    .setTimeout(60)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) return { ok: false, refused: refuse(sim) };
  const entries = sim.result?.auth ?? [];
  assertNoSourceAuth(entries);
  return { ok: true, entries, latestLedger: sim.latestLedger };
}

/**
 * Step two: the same call with the signed entries. Simulated again in enforcing mode, which runs
 * the account's `__check_auth` and the card policy; a refusal there is returned and nothing is
 * broadcast. Otherwise sent, and waited for until the ledger says it succeeded.
 */
export async function submit(
  contract: string,
  fn: string,
  args: xdr.ScVal[],
  auth: xdr.SorobanAuthorizationEntry[],
): Promise<Sent> {
  assertNoSourceAuth(auth);
  if (auth.length === 0)
    throw new RelayError("a relayed call has to carry the account's signature");
  const kp = await relayerKey();

  const sent = await serial(async () => {
    const source = await server.getAccount(kp.publicKey());
    const tx = new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
      .addOperation(Operation.invokeContractFunction({ contract, function: fn, args, auth }))
      .setTimeout(60)
      .build();
    const sim = await server.simulateTransaction(tx);
    if (rpc.Api.isSimulationError(sim)) {
      return { ok: false as const, refused: refuse(sim) };
    }
    if (Number(sim.minResourceFee) > MAX_FEE) {
      throw new RelayError(`the call would cost ${sim.minResourceFee} stroops, over the cap`);
    }
    const ready = rpc.assembleTransaction(tx, sim).build();
    ready.sign(kp);
    const res = await server.sendTransaction(ready);
    if (res.status === "ERROR") {
      throw new Error(`send failed: ${JSON.stringify(res.errorResult?.toJson())}`);
    }
    return { ok: true as const, hash: res.hash };
  });
  if (!sent.ok) return sent;
  return settle(sent.hash);
}

/**
 * Why a signed call would be refused, by simulation alone: nothing is sent. The reference
 * facilitator reports only `simulation_failed`; this names the rule, as a relayed refusal does.
 */
export async function whyRefused(
  contract: string,
  fn: string,
  args: xdr.ScVal[],
  auth: xdr.SorobanAuthorizationEntry[],
): Promise<ReturnType<typeof refuse> | null> {
  const kp = await relayerKey();
  const source = await server.getAccount(kp.publicKey());
  const tx = new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
    .addOperation(Operation.invokeContractFunction({ contract, function: fn, args, auth }))
    .setTimeout(60)
    .build();
  const sim = await server.simulateTransaction(tx);
  return rpc.Api.isSimulationError(sim) ? refuse(sim) : null;
}

/** A receipt is not a success: wait for the ledger and read its status. */
export async function settle(hash: string): Promise<Sent> {
  const done = await server.pollTransaction(hash, { attempts: 30 });
  if (done.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
    return {
      ok: false,
      hash,
      refused: { source: "host", code: String(done.status), detail: `transaction ${done.status}` },
    };
  }
  return {
    ok: true,
    hash,
    ledger: done.ledger,
    value: done.returnValue ? scValToNative(done.returnValue) : undefined,
  };
}

/** A call the relayer makes as itself, for setup it owns: deploying accounts, the faucet. */
export async function invokeAsRelayer(
  op: xdr.Operation,
): Promise<{ hash: string; value: unknown }> {
  const kp = await relayerKey();
  const hash = await serial(async () => {
    const source = await server.getAccount(kp.publicKey());
    const tx = new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
      .addOperation(op)
      .setTimeout(60)
      .build();
    const sim = await server.simulateTransaction(tx);
    if (rpc.Api.isSimulationError(sim)) throw new Error(firstLine(sim.error));
    const ready = rpc.assembleTransaction(tx, sim).build();
    ready.sign(kp);
    const res = await server.sendTransaction(ready);
    if (res.status === "ERROR") {
      throw new Error(`send failed: ${JSON.stringify(res.errorResult?.toJson())}`);
    }
    return res.hash;
  });
  const done = await settle(hash);
  if (!done.ok) throw new Error(`${done.refused.detail} (${hash})`);
  return { hash, value: done.value };
}

/** Which wasm a contract runs, or null if there is no such contract. */
export async function wasmOf(contract: string): Promise<string | null> {
  try {
    const entry = await server.getContractData(
      contract,
      xdr.ScVal.scvLedgerKeyContractInstance(),
      rpc.Durability.Persistent,
    );
    // biome-ignore lint/suspicious/noExplicitAny: JSON form of a ledger entry
    const j = (entry.val as any).toJson?.() as any;
    return j?.contract_data?.val?.contract_instance?.executable?.wasm ?? null;
  } catch {
    return null;
  }
}

const accounts = new Set<string>();
/** True when `address` is a card account: it runs one of the card account wasms. Cached once true,
 *  since a contract cannot change its code without an upgrade function, and this one has none.
 *  Two, not one: accounts opened before recovery was added keep the code they were deployed with. */
export async function isCardAccount(address: string): Promise<boolean> {
  if (accounts.has(address)) return true;
  if (!address.startsWith("C")) return false;
  const wasm = await wasmOf(address);
  const ok = wasm === dep.card_account_wasm || wasm === dep.card_account_wasm_previous;
  if (ok) accounts.add(address);
  return ok;
}

export { Address };
