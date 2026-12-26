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
import { Address, Keypair, StrKey, xdr } from "@stellar/stellar-sdk";
import { isCardAccount, prepare, RelayError, read, submit } from "./chain";
import { dep, PASSPHRASE } from "./env";
import { kept } from "./kept";
import { pocketsOf } from "./pockets";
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
 * policy refuses exactly as it would on its own. Each request is kept in SQLite (`kept.ts`) as it
 * changes, so a restart keeps the signatures already given; the on-chain delay is never affected.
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

/** One account's half of a request: the call on it, and the contacts' signatures for it. */
type Part = {
  account: string;
  setup: RecoverySetup;
  call: Call;
  entry: xdr.SorobanAuthorizationEntry;
  validUntil: number;
  signatures: Map<string, Uint8Array>;
  status: "pending" | "sent" | "failed";
  hash?: string;
  reason?: string;
};

/**
 * The main account's part, and one per pocket that has the same contacts. A pocket is its own
 * account with its own owner rule, so it is moved by its own call; the contacts agree to all of
 * them at once, and the pockets follow the account.
 */
type Request = Part & {
  id: string;
  step: "start" | "finish";
  newOwner: Key;
  createdAt: number;
  pockets: Part[];
};

const requests = new Map<string, Request>();
const MAX_REQUESTS = 200;

/** A part as JSON: entry and call as XDR, signatures as hex keyed by the contact's key. */
type StoredPart = Omit<Part, "call" | "entry" | "signatures"> & {
  call: { contract: string; fn: string; args: string[] };
  entry: string;
  signatures: Record<string, string>;
};
type Stored = StoredPart &
  Pick<Request, "id" | "step" | "newOwner" | "createdAt"> & { pockets: StoredPart[] };

const partOut = (p: Part): StoredPart => ({
  ...p,
  call: { ...p.call, args: p.call.args.map((a) => a.toXDR("base64")) },
  entry: p.entry.toXDR("base64"),
  signatures: Object.fromEntries([...p.signatures].map(([k, v]) => [k, toHex(v)])),
});
const partIn = (p: StoredPart): Part => ({
  ...p,
  call: { ...p.call, args: p.call.args.map((a) => xdr.ScVal.fromXDR(a, "base64")) },
  entry: xdr.SorobanAuthorizationEntry.fromXDR(p.entry, "base64"),
  signatures: new Map(Object.entries(p.signatures).map(([k, v]) => [k, fromHex(v)])),
});

const store = (r: Request) =>
  kept.put("recovery", r.id, {
    ...partOut(r),
    id: r.id,
    step: r.step,
    newOwner: r.newOwner,
    createdAt: r.createdAt,
    pockets: r.pockets.map(partOut),
  } satisfies Stored);

/** Older than two days is past the day contacts have to sign: not read back. */
const STALE_MS = 2 * 24 * 3600 * 1000;
for (const s of kept.all<Stored>("recovery")) {
  if (Date.now() - s.createdAt > STALE_MS) {
    kept.drop("recovery", s.id);
    continue;
  }
  requests.set(s.id, {
    ...partIn(s),
    id: s.id,
    step: s.step,
    newOwner: s.newOwner,
    createdAt: s.createdAt,
    pockets: s.pockets.map(partIn),
  });
}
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

async function digestOf(r: Pick<Part, "entry" | "validUntil" | "account" | "setup">) {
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
  const pockets = await pocketParts(account, step, newOwner, setup);
  if (requests.size >= MAX_REQUESTS) throw new RelayError("too many requests are waiting");

  // One waiting request per account and step: asking again replaces the last one.
  for (const [id, r] of requests) {
    if (r.account === account && r.step === step && r.status === "pending") {
      requests.delete(id);
      kept.drop("recovery", id);
    }
  }
  const id = crypto.randomUUID();
  const request: Request = {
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
    pockets,
  };
  requests.set(id, request);
  store(request);
  return { ok: true, id, pockets: pockets.length };
}

const sameContacts = (a: RecoverySetup, b: RecoverySetup) =>
  a.threshold === b.threshold &&
  a.guardians.length === b.guardians.length &&
  a.guardians.every((g) => b.guardians.includes(g));

/** Same contacts, and nothing started yet (to start) or started for this key (to finish). */
function movable(ps: RecoverySetup, setup: RecoverySetup, step: "start" | "finish", key: Key) {
  if (!sameContacts(ps, setup)) return false;
  const p = ps.pending;
  if (step === "start") return p === null;
  return p?.newOwner.publicKey === key.publicKey && p.newOwner.verifier === key.verifier;
}

/**
 * The account's pockets that this request can move too: those whose recovery rule names the same
 * contacts and threshold, and, to finish, whose own recovery waits for the same new key.
 */
async function pocketParts(
  account: string,
  step: "start" | "finish",
  newOwner: Key,
  setup: RecoverySetup,
): Promise<Part[]> {
  const parts: Part[] = [];
  for (const pocket of await pocketsOf(account)) {
    const ps = await recoveryOf(pocket);
    if (!ps || !movable(ps, setup, step, newOwner)) continue;
    const call: Call = {
      contract: pocket,
      fn: step === "start" ? "start_recovery" : "recover",
      args: [externalSigner(newOwner.verifier, fromHex(newOwner.publicKey))],
    };
    const prepared = await prepare(call.contract, call.fn, call.args);
    if (!prepared.ok) continue;
    const entry = prepared.entries.find((e) => credentialAddress(e) === pocket);
    if (!entry) continue;
    parts.push({
      account: pocket,
      setup: ps,
      call,
      entry,
      validUntil: prepared.latestLedger + SIGN_LEDGERS,
      signatures: new Map(),
      status: "pending",
    });
  }
  return parts;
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
  /** The pockets that move with the account, each with what is signed for it. */
  pockets: r.pockets.map((p) => ({
    account: p.account,
    status: p.status,
    hash: p.hash ?? null,
    digest: null as string | null,
  })),
});

/** The view with every digest filled in, for a request still waiting. */
async function fullView(r: Request) {
  const v = view(r, await digestOf(r));
  for (const [i, p] of r.pockets.entries()) {
    const slot = v.pockets[i];
    if (slot && p.status === "pending") slot.digest = toHex(await digestOf(p));
  }
  return v;
}

export async function request(id: string) {
  const r = requests.get(id);
  if (!r) return null;
  return r.status === "pending" ? await fullView(r) : view(r, null);
}

/** The account's recovery setup and its waiting requests, each with the digest to sign. */
export async function recoveryFor(account: string) {
  const setup = await recoveryOf(account);
  const waiting = [];
  for (const r of requests.values()) {
    if (r.account === account && r.status === "pending") waiting.push(await fullView(r));
  }
  // Which pockets the contacts' rule reaches, so the owner can extend it to the rest.
  const pockets = await Promise.all(
    (await pocketsOf(account)).map(async (address) => {
      const ps = await recoveryOf(address);
      return {
        address,
        covered: Boolean(ps && setup && sameContacts(ps, setup)),
        pending: Boolean(ps?.pending),
        ruleId: ps?.ruleId ?? null,
      };
    }),
  );
  return { setup, requests: waiting.sort((a, b) => b.createdAt - a.createdAt), pockets };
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
  const b = (body ?? {}) as { publicKey?: unknown; signature?: unknown; pockets?: unknown };
  if (typeof b.publicKey !== "string" || typeof b.signature !== "string") {
    throw new RelayError("publicKey and signature are required");
  }
  if (!r.setup.guardians.includes(b.publicKey)) throw new RelayError("not a trusted contact");
  const pub = fromHex(b.publicKey);
  const signature = fromHex(b.signature);
  if (!verify(pub, await digestOf(r), signature)) {
    throw new RelayError("the signature does not match this request");
  }
  const forPockets = await pocketSignatures(r, pub, b.pockets);
  r.signatures.set(b.publicKey, signature);
  for (const [part, sig] of forPockets) part.signatures.set(b.publicKey, sig);
  store(r);
  if (r.signatures.size < r.setup.threshold) {
    return { ok: true, sent: false, signed: r.signatures.size, threshold: r.setup.threshold };
  }

  const res = await send(r);
  store(r);
  if (!res.ok) return jsonable(res);
  // The account moved; its pockets follow, each refused or sent on its own.
  const pockets = [];
  for (const part of r.pockets) {
    if (part.signatures.size < part.setup.threshold) continue;
    const pr = await send(part);
    pockets.push({ account: part.account, sent: pr.ok, hash: pr.ok ? pr.hash : null });
  }
  store(r);
  return { ok: true, sent: true, hash: res.hash, pockets };
}

/** Each pocket's signature, checked against that pocket's digest before any is kept. */
async function pocketSignatures(r: Request, pub: Uint8Array, given: unknown) {
  const list = Array.isArray(given) ? (given as { account?: unknown; signature?: unknown }[]) : [];
  const out: [Part, Uint8Array][] = [];
  for (const g of list) {
    const part = r.pockets.find((p) => p.account === g.account && p.status === "pending");
    if (!part || typeof g.signature !== "string") continue;
    const sig = fromHex(g.signature);
    if (!verify(pub, await digestOf(part), sig)) {
      throw new RelayError("a pocket's signature does not match this request");
    }
    out.push([part, sig]);
  }
  return out;
}

/** One part, its signatures in one entry, sent. */
async function send(p: Part) {
  const signed = await entryWithSignatures(
    p.entry,
    p.validUntil,
    PASSPHRASE,
    { account: p.account, ruleId: p.setup.ruleId, verifier: dep.verifier_ed25519 },
    [...p.signatures].map(([pub, sig]) => ({ publicKey: fromHex(pub), signature: sig })),
  );
  const res = await submit(p.call.contract, p.call.fn, p.call.args, [signed]);
  if (res.ok) {
    p.status = "sent";
    p.hash = res.hash;
  } else {
    p.status = "failed";
    p.reason = res.refused.detail;
  }
  return res;
}
