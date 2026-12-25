import {
  authDigest,
  contextCount,
  credentialAddress,
  entryWithSignatures,
  externalSigner,
  fromHex,
  payloadOf,
  toHex,
} from "@eldia/stellar";
import { Address, Keypair, StrKey, type xdr } from "@stellar/stellar-sdk";
import { isCardAccount, prepare, RelayError, read, submit } from "./chain";
import { dep, PASSPHRASE } from "./env";
import { rulesOf } from "./reads";
import { type Call, jsonable } from "./relay";

/**
 * Recovery: people the owner trusts move the account to a new key after the old one is lost.
 *
 * The rule and its limits are on chain (`recovery_policy`): the guardians' rule is scoped to the
 * account's own calls, a threshold of them must sign, and the new key can only be installed after
 * a delay the owner can use to cancel. What lives here is the same thing approvals need: the new
 * device and each guardian are on different devices, so the call is prepared once, each guardian
 * signs the same digest, and the server puts the signatures into one entry when there are enough.
 *
 * It holds signatures, never keys, and cannot finish anything alone: with too few guardians the
 * policy refuses exactly as it would on its own. In memory only; a restart drops waiting requests,
 * and the on-chain delay, once started, is not affected by that.
 */

type NativeSigner = [string, string, Uint8Array];
type Key = { verifier: string; publicKey: string };

export type RecoverySetup = {
  ruleId: number;
  /** Guardians' ed25519 public keys, hex. */
  guardians: string[];
  threshold: number;
  delaySecs: number;
  /** A recovery started on chain and not yet finished or cancelled. */
  pending: { newOwner: Key; readyAt: number } | null;
};

type Request = {
  id: string;
  account: string;
  step: "start" | "finish";
  newOwner: Key;
  setup: RecoverySetup;
  call: Call;
  entry: xdr.SorobanAuthorizationEntry;
  validUntil: number;
  signatures: Map<string, Uint8Array>;
  createdAt: number;
  status: "pending" | "sent" | "failed";
  hash?: string;
  reason?: string;
};

const requests = new Map<string, Request>();
const MAX_REQUESTS = 200;
/** About a day of ledgers: how long guardians have to sign one request. */
const SIGN_LEDGERS = 17_280;

const keyOf = (s: NativeSigner): Key => ({ verifier: s[1], publicKey: toHex(s[2]) });

/** The account's recovery rule, read from the chain. Null when the owner has not set one up. */
export async function recoveryOf(account: string): Promise<RecoverySetup | null> {
  const rules = await rulesOf(account);
  const rule = rules.find(
    (r) =>
      r.context_type[0] === "CallContract" &&
      r.context_type[1] === account &&
      r.policies.includes(dep.recovery_policy),
  );
  if (!rule) return null;
  const [params, pending] = (await Promise.all([
    read(dep.recovery_policy, "params", [scAccount(account)]),
    read(dep.recovery_policy, "pending", [scAccount(account)]),
  ])) as [
    { threshold: number; delay_secs: bigint } | null,
    { new_owner: NativeSigner; ready_at: bigint } | null,
  ];
  if (!params) return null;
  return {
    ruleId: rule.id,
    guardians: rule.signers.map((s) => toHex(s[2])),
    threshold: params.threshold,
    delaySecs: Number(params.delay_secs),
    pending: pending
      ? { newOwner: keyOf(pending.new_owner), readyAt: Number(pending.ready_at) }
      : null,
  };
}

const scAccount = (a: string) => Address.fromString(a).toScVal();

function parseKey(v: unknown): Key {
  const k = (v ?? {}) as { verifier?: unknown; publicKey?: unknown };
  if (k.verifier !== dep.verifier_ed25519 && k.verifier !== dep.verifier_webauthn) {
    throw new RelayError("the new key's verifier is not one of ours");
  }
  const len = k.verifier === dep.verifier_ed25519 ? 64 : 130;
  if (typeof k.publicKey !== "string" || !new RegExp(`^[0-9a-f]{${len}}$`).test(k.publicKey)) {
    throw new RelayError("the new key is malformed");
  }
  return { verifier: k.verifier, publicKey: k.publicKey };
}

async function digestOf(r: Pick<Request, "entry" | "validUntil" | "account" | "setup">) {
  const payload = await payloadOf(r.entry, r.validUntil, PASSPHRASE, r.account);
  return authDigest(r.account, payload, r.setup.ruleId, contextCount(r.entry));
}

/**
 * From the new device: ask the guardians to start, or after the delay to finish, moving the account
 * to `newOwner`. Checked against the chain first, so a request that could only be refused is not
 * kept.
 */
/** The request's fields, checked against the chain. Throws a RelayError for anything refusable. */
async function parseRequest(body: unknown) {
  const b = (body ?? {}) as { account?: unknown; step?: unknown; newOwner?: unknown };
  if (typeof b.account !== "string" || !(await isCardAccount(b.account))) {
    throw new RelayError("not a card account");
  }
  if (b.step !== "start" && b.step !== "finish") throw new RelayError("step is start or finish");
  const account = b.account;
  const step: "start" | "finish" = b.step;
  const newOwner = parseKey(b.newOwner);
  const setup = await recoveryOf(account);
  if (!setup) throw new RelayError("this account has no trusted contacts");
  if (step === "finish") {
    const p = setup.pending;
    if (!p) throw new RelayError("no recovery has been started");
    if (p.newOwner.publicKey !== newOwner.publicKey || p.newOwner.verifier !== newOwner.verifier) {
      throw new RelayError("the recovery was started for a different key");
    }
  }
  return { account, step, newOwner, setup };
}

export async function startRequest(body: unknown) {
  const { account, step, newOwner, setup } = await parseRequest(body);

  const call: Call = {
    contract: account,
    fn: step === "start" ? "start_recovery" : "recover",
    args: [externalSigner(newOwner.verifier, fromHex(newOwner.publicKey))],
  };
  const prepared = await prepare(call.contract, call.fn, call.args);
  if (!prepared.ok) return jsonable(prepared);
  const entry = prepared.entries.find((e) => credentialAddress(e) === account);
  if (!entry) throw new RelayError("the call needs no signature from the account");
  if (requests.size >= MAX_REQUESTS) throw new RelayError("too many requests are waiting");

  // One waiting request per account and step: asking again replaces the last one.
  for (const [id, r] of requests) {
    if (r.account === account && r.step === step && r.status === "pending") requests.delete(id);
  }
  const id = crypto.randomUUID();
  requests.set(id, {
    id,
    account,
    step,
    newOwner,
    setup,
    call,
    entry,
    validUntil: prepared.latestLedger + SIGN_LEDGERS,
    signatures: new Map(),
    createdAt: Date.now(),
    status: "pending",
  });
  return { ok: true, id };
}

const view = (r: Request, digest: Uint8Array | null) => ({
  id: r.id,
  account: r.account,
  step: r.step,
  newOwner: r.newOwner,
  threshold: r.setup.threshold,
  guardians: r.setup.guardians,
  signed: [...r.signatures.keys()],
  status: r.status,
  hash: r.hash ?? null,
  reason: r.reason ?? null,
  createdAt: r.createdAt,
  /** What each guardian's key signs: hex. */
  digest: digest ? toHex(digest) : null,
});

export async function request(id: string) {
  const r = requests.get(id);
  return r ? view(r, r.status === "pending" ? await digestOf(r) : null) : null;
}

/** The account's recovery setup and its waiting requests, each with the digest to sign. */
export async function recoveryFor(account: string) {
  const setup = await recoveryOf(account);
  const waiting = [];
  for (const r of requests.values()) {
    if (r.account === account && r.status === "pending") waiting.push(view(r, await digestOf(r)));
  }
  return { setup, requests: waiting.sort((a, b) => b.createdAt - a.createdAt) };
}

const verify = (pub: Uint8Array, digest: Uint8Array, sig: Uint8Array) =>
  Keypair.fromPublicKey(StrKey.encodeEd25519PublicKey(Buffer.from(pub))).verify(
    Buffer.from(digest),
    Buffer.from(sig),
  );

/** From a guardian's device: its signature. Sends once the threshold is met. */
export async function signRequest(id: string, body: unknown) {
  const r = requests.get(id);
  if (r?.status !== "pending") throw new RelayError("no such request waiting");
  const b = (body ?? {}) as { publicKey?: unknown; signature?: unknown };
  if (typeof b.publicKey !== "string" || typeof b.signature !== "string") {
    throw new RelayError("publicKey and signature are required");
  }
  if (!r.setup.guardians.includes(b.publicKey)) throw new RelayError("not a trusted contact");
  const signature = fromHex(b.signature);
  if (!verify(fromHex(b.publicKey), await digestOf(r), signature)) {
    throw new RelayError("the signature does not match this request");
  }
  r.signatures.set(b.publicKey, signature);
  if (r.signatures.size < r.setup.threshold) {
    return { ok: true, sent: false, signed: r.signatures.size, threshold: r.setup.threshold };
  }

  const signed = await entryWithSignatures(
    r.entry,
    r.validUntil,
    PASSPHRASE,
    { account: r.account, ruleId: r.setup.ruleId, verifier: dep.verifier_ed25519 },
    [...r.signatures].map(([pub, sig]) => ({ publicKey: fromHex(pub), signature: sig })),
  );
  const res = await submit(r.call.contract, r.call.fn, r.call.args, [signed]);
  if (res.ok) {
    r.status = "sent";
    r.hash = res.hash;
    return { ok: true, sent: true, hash: res.hash };
  }
  r.status = "failed";
  r.reason = res.refused.detail;
  return jsonable(res);
}
