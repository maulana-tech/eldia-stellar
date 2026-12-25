// Helpers for driving the contracts on testnet from a script.
//
// The one non-obvious part is signing for a card account. The account is an
// OpenZeppelin smart account, so its signers do not sign the host's
// signature payload directly. They sign
//   sha256(xdr(AuthDigestPreimage { account, signature_payload, context_rule_ids }))
// and the auth entry's signature is an AuthPayload naming the rule to use.
// Simulation cannot know that, so a call is simulated twice: once in
// recording mode to get the auth entry, and again after signing so the
// footprint includes everything __check_auth and the policy read.
//
// SDK 17 uses the immutable XDR classes, and simulation hands back
// ADDRESS_V2 credentials (CAP-71), whose payload binds the signer's address.
// authorizeEntry computes that payload for us.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  Address,
  authorizeEntry,
  BASE_FEE,
  hash,
  Keypair,
  nativeToScVal,
  Operation,
  rpc,
  scValToNative,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk";

/** The repository root: this file is apps/stellar-demo/src/lib.ts. */
export const ROOT = join(import.meta.dir, "..", "..", "..");
export const NETWORK = process.env.NETWORK ?? "testnet";
export const RPC_URL = process.env.RPC_URL ?? "https://soroban-testnet.stellar.org";
export const PASSPHRASE = "Test SDF Network ; September 2015";
export const EXPLORER = "https://stellar.expert/explorer/testnet/tx/";
export const USDC = 10_000_000n; // 7 decimals

export type Deployments = {
  admin: string;
  usdc_issuer: string;
  usdc_sac: string;
  verifier_ed25519: string;
  verifier_webauthn: string;
  merchant_registry: string;
  card_policy: string;
  card_account_wasm: string;
  merchant_registry_wasm: string;
  card_policy_wasm: string;
  xlm_sac: string;
  soroswap_router: string;
  merchant_pay: string;
  merchant_pay_wasm: string;
};

export const dep: Deployments = JSON.parse(
  readFileSync(join(ROOT, "soroban", "deployments", `${NETWORK}.json`), "utf8"),
);
export const server = new rpc.Server(RPC_URL);

/**
 * The admin pays fees and runs setup. In order: ADMIN_SECRET from the
 * environment, the stellar CLI identity `orbit-admin` (whose secret stays in
 * the CLI keystore), or a fresh testnet account funded by friendbot. The last
 * is what a judge running the demo gets.
 */
export async function adminKeypair(): Promise<Keypair> {
  if (process.env.ADMIN_SECRET) return Keypair.fromSecret(process.env.ADMIN_SECRET);
  const name = process.env.ADMIN ?? "orbit-admin";
  try {
    const out = Bun.spawnSync(["stellar", "keys", "show", name]);
    if (out.exitCode === 0) return Keypair.fromSecret(out.stdout.toString().trim());
  } catch {
    // no stellar CLI installed
  }
  const kp = Keypair.random();
  const res = await fetch(`https://friendbot.stellar.org/?addr=${kp.publicKey()}`);
  if (!res.ok) throw new Error(`friendbot refused to fund a fresh admin: ${res.status}`);
  console.log(`  using a fresh testnet admin ${kp.publicKey()}`);
  return kp;
}

// ScVal builders. Struct fields are a map with symbol keys in sorted order;
// enum variants with data are a vec of [symbol, ...fields].

const sym = (s: string) => xdr.ScVal.scvSymbol(s);
const addr = (a: string) => Address.fromString(a).toScVal();
const bytes = (b: Uint8Array) => xdr.ScVal.scvBytes(Buffer.from(b));
const u32 = (n: number) => xdr.ScVal.scvU32(n);
export const i128 = (n: bigint) => nativeToScVal(n, { type: "i128" });
const u64 = (n: bigint) => nativeToScVal(n, { type: "u64" });
const vec = (items: xdr.ScVal[]) => xdr.ScVal.scvVec(items);
export const scAddr = addr;
export const scSym = sym;
export const scU32 = u32;
export const scBool = (b: boolean) => xdr.ScVal.scvBool(b);

function struct(fields: Record<string, xdr.ScVal>): xdr.ScVal {
  const entries = Object.entries(fields).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return xdr.ScVal.scvMap(entries.map(([k, val]) => new xdr.ScMapEntry({ key: sym(k), val })));
}

/** Map entries must be sorted by key the way the host orders ScVals. For our
 * keys (signers on the same verifier, or addresses) comparing XDR bytes gives
 * the same order. */
function sortedMap(entries: [xdr.ScVal, xdr.ScVal][]): xdr.ScVal {
  const sorted = [...entries].sort((a, b) =>
    Buffer.compare(Buffer.from(a[0].toXdr()), Buffer.from(b[0].toXdr())),
  );
  return xdr.ScVal.scvMap(sorted.map(([key, val]) => new xdr.ScMapEntry({ key, val })));
}

/** A card or agent key: ed25519, checked by verifier_ed25519. */
export class CardKey {
  constructor(public readonly kp: Keypair = Keypair.random()) {}
  get publicKey(): Uint8Array {
    return this.kp.rawPublicKey();
  }
  /** Signer::External(verifier, public_key) */
  signer(): xdr.ScVal {
    return vec([sym("External"), addr(dep.verifier_ed25519), bytes(this.publicKey)]);
  }
}

export type CardParams = {
  cardKey: CardKey;
  approvers?: CardKey[];
  perTxLimit?: bigint;
  periodLimit: bigint;
  periodSecs?: bigint;
  approvalAbove?: bigint;
  merchants?: string[];
  categories?: string[];
};

export function cardParams(p: CardParams): xdr.ScVal {
  return struct({
    token: addr(dep.usdc_sac),
    card_signer: p.cardKey.signer(),
    approvers: vec((p.approvers ?? []).map((k) => k.signer())),
    per_tx_limit: i128(p.perTxLimit ?? 0n),
    period_limit: i128(p.periodLimit),
    period_secs: u64(p.periodSecs ?? 0n),
    approval_above: i128(p.approvalAbove ?? 0n),
    merchants: vec((p.merchants ?? []).map(addr)),
    categories: vec((p.categories ?? []).map(sym)),
  });
}

export type Sent =
  | { ok: true; hash: string; value: unknown }
  | { ok: false; error: string; hash?: string };

const CARD_ERRORS: Record<number, string> = {
  1: "NotInstalled",
  2: "AlreadyInstalled",
  3: "WrongScope",
  4: "SignerNotInRule",
  5: "InvalidParams",
  6: "Frozen",
  7: "NotAllowed",
  8: "InvalidAmount",
  9: "CardSignerMissing",
  10: "PerTxLimitExceeded",
  11: "PeriodLimitExceeded",
  12: "ApprovalRequired",
  13: "DestinationNotAllowed",
};
// OpenZeppelin stellar-accounts 0.8.0 SmartAccountError
const ACCOUNT_ERRORS: Record<number, string> = {
  3000: "ContextRuleNotFound",
  3002: "UnvalidatedContext",
  3003: "ExternalVerificationFailed",
  3004: "NoSignersAndPolicies",
  3005: "PastValidUntil",
  3006: "SignerNotFound",
  3007: "DuplicateSigner",
  3008: "PolicyNotFound",
  3009: "DuplicatePolicy",
  3010: "TooManySigners",
  3011: "TooManyPolicies",
  3012: "MathOverflow",
  3013: "KeyDataTooLarge",
  3014: "ContextRuleIdsLengthMismatch",
  3015: "NameTooLong",
  3016: "UnauthorizedSigner",
  3017: "DelegatedSignerIsContextContract",
  3018: "SelfDelegatedSigner",
};

/** The first contract error in a failed simulation's diagnostic events, named.
 * The top-level error of a refused card payment is always the generic
 * Error(Auth, InvalidAction); the reason is the policy's own error below it. */
function reason(sim: rpc.Api.SimulateTransactionErrorResponse): string {
  for (const ev of sim.events ?? []) {
    // biome-ignore lint/suspicious/noExplicitAny: JSON form of a diagnostic event
    const j = (ev as any).toJson?.() as any;
    const e = j?.event;
    const topics = e?.body?.v0?.topics;
    const code = topics?.[1]?.error?.contract;
    if (topics?.[0]?.symbol !== "error" || typeof code !== "number") continue;
    if (e.contract_id === dep.card_policy) return `card_policy: ${CARD_ERRORS[code] ?? `#${code}`}`;
    if (ACCOUNT_ERRORS[code]) return `smart account: ${ACCOUNT_ERRORS[code]}`;
    return `contract ${e.contract_id} error #${code}`;
  }
  return firstLine(sim.error);
}

/** The call an entry authorises and every call beneath it. */
const contextCount = (inv: xdr.SorobanAuthorizedInvocation): number =>
  1 + inv.subInvocations.reduce((n, sub) => n + contextCount(sub), 0);

/** What a person or agent signs with, for one call on one card account. */
export type AccountSigning = { account: string; ruleId: number; keys: CardKey[] };

/** The AuthPayload an OZ smart account expects, signed over the digest that
 * binds the host's payload to the account and the chosen rule. */
function authPayload(payload: Uint8Array, s: AccountSigning, contexts: number): xdr.ScVal {
  // One rule id per auth context: a payment has one, a swap has the router call and the transfer.
  const ruleIds = vec(Array.from({ length: contexts }, () => u32(s.ruleId)));
  const digest = hash(
    Buffer.from(
      struct({
        account: addr(s.account),
        signature_payload: bytes(payload),
        context_rule_ids: ruleIds,
      }).toXdr(),
    ),
  );
  const signers = sortedMap(s.keys.map((k) => [k.signer(), bytes(k.kp.sign(digest))]));
  return struct({ signers, context_rule_ids: ruleIds });
}

function credentialAddress(entry: xdr.SorobanAuthorizationEntry): string | null {
  const c = entry.credentials;
  switch (c.type) {
    case "sorobanCredentialsAddress":
      return Address.fromScAddress(c.address.address).toString();
    case "sorobanCredentialsAddressV2":
      return Address.fromScAddress(c.addressV2.address).toString();
    case "sorobanCredentialsAddressWithDelegates":
      return Address.fromScAddress(c.addressWithDelegates.addressCredentials.address).toString();
    default:
      return null;
  }
}

/**
 * Calls `contract.fn(args)` with the admin paying the fee. When `as` is set,
 * the call's auth for that card account is signed with its keys; any other
 * auth (the admin's own) is source-account auth.
 */
export async function call(
  admin: Keypair,
  contract: string,
  fn: string,
  args: xdr.ScVal[],
  as?: AccountSigning,
): Promise<Sent> {
  const build = async (auth?: xdr.SorobanAuthorizationEntry[]) => {
    const source = await server.getAccount(admin.publicKey());
    return new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
      .addOperation(Operation.invokeContractFunction({ contract, function: fn, args, auth }))
      .setTimeout(60)
      .build();
  };

  let tx = await build();
  let sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) return { ok: false, error: reason(sim) };

  if (as) {
    const latest = await server.getLatestLedger();
    const entries = sim.result?.auth ?? [];
    let found = 0;
    const signed = await Promise.all(
      entries.map((e) => {
        if (credentialAddress(e) !== as.account) return e;
        found++;
        // authorizeEntry builds the right preimage for the credential type
        // (CAP-71 V2 binds the address into it) and hands us its hash.
        return authorizeEntry(
          e,
          async (_preimage, payload) => ({
            signatureScVal: authPayload(payload, as, contextCount(e.rootInvocation)),
          }),
          latest.sequence + 200,
          PASSPHRASE,
          as.account,
        );
      }),
    );
    if (found === 0) return { ok: false, error: "simulation asked for no auth from the account" };
    tx = await build(signed);
    sim = await server.simulateTransaction(tx);
    if (rpc.Api.isSimulationError(sim)) return { ok: false, error: reason(sim) };
  }

  const ready = rpc.assembleTransaction(tx, sim).build();
  ready.sign(admin);
  const sent = await server.sendTransaction(ready);
  if (sent.status === "ERROR")
    return { ok: false, error: `send failed: ${JSON.stringify(sent.errorResult?.toJson())}` };
  const done = await server.pollTransaction(sent.hash, { attempts: 30 });
  if (done.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
    return { ok: false, error: `transaction ${done.status}`, hash: sent.hash };
  }
  return {
    ok: true,
    hash: sent.hash,
    value: done.returnValue ? scValToNative(done.returnValue) : undefined,
  };
}

/** A read: simulated, never sent. */
export async function read(
  admin: Keypair,
  contract: string,
  fn: string,
  args: xdr.ScVal[],
): Promise<unknown> {
  const source = await server.getAccount(admin.publicKey());
  const tx = new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
    .addOperation(Operation.invokeContractFunction({ contract, function: fn, args }))
    .setTimeout(60)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(firstLine(sim.error));
  return sim.result ? scValToNative(sim.result.retval) : undefined;
}

export async function balance(admin: Keypair, who: string): Promise<bigint> {
  return (await read(admin, dep.usdc_sac, "balance", [addr(who)])) as bigint;
}

/** Deploys a contract from an uploaded wasm hash. Returns its C-address. */
export async function deployFromHash(
  admin: Keypair,
  wasmHash: string,
  constructorArgs: xdr.ScVal[],
): Promise<string> {
  const source = await server.getAccount(admin.publicKey());
  const tx = new TransactionBuilder(source, { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
    .addOperation(
      Operation.createCustomContract({
        address: Address.fromString(admin.publicKey()),
        wasmHash: Buffer.from(wasmHash, "hex"),
        salt: Buffer.from(Keypair.random().rawPublicKey()),
        constructorArgs,
      }),
    )
    .setTimeout(60)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(firstLine(sim.error));
  const ready = rpc.assembleTransaction(tx, sim).build();
  ready.sign(admin);
  const sent = await server.sendTransaction(ready);
  const done = await server.pollTransaction(sent.hash, { attempts: 30 });
  if (done.status !== rpc.Api.GetTransactionStatus.SUCCESS || !done.returnValue) {
    throw new Error(`deploy failed: ${done.status} ${sent.hash}`);
  }
  return Address.fromScVal(done.returnValue).toString();
}

/** Deploys a card account owned by `owner`. Returns its C-address. */
export function deployAccount(admin: Keypair, owner: CardKey): Promise<string> {
  return deployFromHash(admin, dep.card_account_wasm, [owner.signer()]);
}

/** The host's error line, which names the contract error code. */
export function firstLine(error: string): string {
  const m = error.match(/Error\((Contract|Auth|Value|Storage|Budget), #?\w+\)/g);
  return m ? m.join(" ") : (error.split("\n")[0] ?? "").slice(0, 200);
}

export const fmt = (units: bigint) =>
  `${units / USDC}.${(units % USDC).toString().padStart(7, "0").slice(0, 2)} USDC`;
