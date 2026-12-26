import {
  authDigest,
  contextCount,
  credentialAddress,
  entryWithSignatures,
  fromHex,
  payloadOf,
  toHex,
} from "@eldia/stellar";
import { Keypair, StrKey, scValToNative, xdr } from "@stellar/stellar-sdk";
import { RelayError, server, submit } from "./chain";
import { dep, PASSPHRASE } from "./env";
import { kept } from "./kept";
import { approvalText, notify } from "./notices";
import { rulesOf } from "./reads";
import { type Call, checkCall, jsonable, parseCall } from "./relay";

/**
 * Payments waiting for the owner.
 *
 * A card with `approval_above` set refuses a larger payment unless one of its approvers also
 * signed. The card holder and the owner are on different devices, so the payment is assembled in
 * two halves: the holder's device prepares the call and signs the digest with the card key, this
 * server keeps that half, and the owner's device signs the same digest with its own key. Only then
 * are the two signatures put into one auth entry and sent, and the card policy checks both on chain.
 *
 * The server holds signatures, never keys, and cannot finish a payment by itself: without the
 * owner's signature the entry is refused exactly as it was the first time. Each request is kept in
 * SQLite (`kept.ts`) as it changes, so a restart keeps the ones waiting; the expiry still ends them.
 */

type Pending = {
  id: string;
  account: string;
  ruleId: number;
  call: Call;
  entry: xdr.SorobanAuthorizationEntry;
  validUntil: number;
  cardSignature: { publicKey: Uint8Array; signature: Uint8Array };
  to: string;
  amount: bigint;
  createdAt: number;
  status: "pending" | "sent" | "declined" | "failed";
  hash?: string;
  reason?: string;
};

const pending = new Map<string, Pending>();
const MAX_PENDING = 200;

/** A request as JSON: entry and call as XDR, signatures as hex, the amount as a decimal string. */
type Stored = Omit<Pending, "call" | "entry" | "cardSignature" | "amount"> & {
  call: { contract: string; fn: string; args: string[] };
  entry: string;
  cardSignature: { publicKey: string; signature: string };
  amount: string;
};

const store = (p: Pending) =>
  kept.put("approval", p.id, {
    ...p,
    call: { ...p.call, args: p.call.args.map((a) => a.toXDR("base64")) },
    entry: p.entry.toXDR("base64"),
    cardSignature: {
      publicKey: toHex(p.cardSignature.publicKey),
      signature: toHex(p.cardSignature.signature),
    },
    amount: p.amount.toString(),
  } satisfies Stored);

/** Requests older than two days are past any expiry they could have: they are not read back. */
const STALE_MS = 2 * 24 * 3600 * 1000;
for (const s of kept.all<Stored>("approval")) {
  if (Date.now() - s.createdAt > STALE_MS) {
    kept.drop("approval", s.id);
    continue;
  }
  pending.set(s.id, {
    ...s,
    call: { ...s.call, args: s.call.args.map((a) => xdr.ScVal.fromXDR(a, "base64")) },
    entry: xdr.SorobanAuthorizationEntry.fromXDR(s.entry, "base64"),
    cardSignature: {
      publicKey: fromHex(s.cardSignature.publicKey),
      signature: fromHex(s.cardSignature.signature),
    },
    amount: BigInt(s.amount),
  });
}

/** About a day of ledgers: how long an approval request stays signable. */
const APPROVAL_LEDGERS = 17_280;

const verify = (pub: Uint8Array, digest: Uint8Array, sig: Uint8Array) =>
  Keypair.fromPublicKey(StrKey.encodeEd25519PublicKey(Buffer.from(pub))).verify(
    Buffer.from(digest),
    Buffer.from(sig),
  );

async function digestOf(p: Pick<Pending, "entry" | "validUntil" | "account" | "ruleId">) {
  const payload = await payloadOf(p.entry, p.validUntil, PASSPHRASE, p.account);
  return authDigest(p.account, payload, p.ruleId, contextCount(p.entry));
}

/**
 * Step one, from the holder's device: the call and a fresh entry to sign.
 * Returns the entry and expiry the holder must sign over, so both halves sign the same thing.
 */
export async function startApproval(body: unknown) {
  const call = parseCall(body);
  // A USDC payment, or one to a shop paid in XLM through merchant_pay. Both put the payer, the
  // payee and the USDC amount in the first three arguments.
  const payment =
    (call.contract === dep.usdc_sac && call.fn === "transfer") ||
    (call.contract === dep.merchant_pay && call.fn === "pay");
  if (!payment) throw new RelayError("only a payment can wait for approval");
  await checkCall(call);
  const b = (body ?? {}) as {
    entry?: unknown;
    validUntil?: unknown;
    ruleId?: unknown;
    cardKey?: unknown;
    signature?: unknown;
  };
  if (
    typeof b.entry !== "string" ||
    typeof b.validUntil !== "number" ||
    typeof b.ruleId !== "number"
  ) {
    throw new RelayError("entry, validUntil and ruleId are required");
  }
  if (typeof b.cardKey !== "string" || typeof b.signature !== "string") {
    throw new RelayError("the card's signature is required");
  }
  const entry = xdr.SorobanAuthorizationEntry.fromXDR(b.entry, "base64");
  const account = String(scValToNative(call.args[0] as xdr.ScVal));
  if (credentialAddress(entry) !== account) throw new RelayError("the entry is not the account's");

  const latest = (await server.getLatestLedger()).sequence;
  if (b.validUntil <= latest || b.validUntil > latest + APPROVAL_LEDGERS + 100) {
    throw new RelayError("the signature's expiry is out of range");
  }
  const cardSignature = { publicKey: fromHex(b.cardKey), signature: fromHex(b.signature) };
  const p = { entry, validUntil: b.validUntil, account, ruleId: b.ruleId };
  // A request whose card signature does not verify would only ever be refused; say so now.
  if (!verify(cardSignature.publicKey, await digestOf(p), cardSignature.signature)) {
    throw new RelayError("the card's signature does not match the payment");
  }
  if (pending.size >= MAX_PENDING) throw new RelayError("too many requests are waiting");

  const id = crypto.randomUUID();
  const request: Pending = {
    id,
    ...p,
    call,
    cardSignature,
    to: String(scValToNative(call.args[1] as xdr.ScVal)),
    amount: scValToNative(call.args[2] as xdr.ScVal) as bigint,
    createdAt: Date.now(),
    status: "pending",
  };
  pending.set(id, request);
  store(request);
  const card = (await rulesOf(account)).find((x) => x.id === b.ruleId)?.name ?? "A card";
  const to = String(scValToNative(call.args[1] as xdr.ScVal));
  notify({
    account,
    ruleId: b.ruleId,
    kind: "approval",
    txHash: null,
    ...approvalText(card, scValToNative(call.args[2] as xdr.ScVal) as bigint, to),
  });
  return { id };
}

const view = (p: Pending) => ({
  id: p.id,
  account: p.account,
  ruleId: p.ruleId,
  to: p.to,
  amount: p.amount.toString(),
  createdAt: p.createdAt,
  status: p.status,
  hash: p.hash ?? null,
  reason: p.reason ?? null,
  /** What the owner's key signs: hex. */
  digest: null as string | null,
});

export const approval = (id: string) => {
  const p = pending.get(id);
  return p ? view(p) : null;
};

/** Waiting requests for one account, each with the digest the owner signs. */
export async function approvalsFor(account: string) {
  const out = [];
  for (const p of pending.values()) {
    if (p.account !== account || p.status !== "pending") continue;
    out.push({ ...view(p), digest: toHex(await digestOf(p)) });
  }
  return out.sort((a, b) => b.createdAt - a.createdAt);
}

/** Step two, from the owner's device: its signature over the same digest. Sends the payment. */
export async function approve(id: string, body: unknown) {
  const p = pending.get(id);
  if (p?.status !== "pending") throw new RelayError("no such request waiting");
  const b = (body ?? {}) as { publicKey?: unknown; signature?: unknown; verifier?: unknown };
  if (typeof b.publicKey !== "string" || typeof b.signature !== "string") {
    throw new RelayError("publicKey and signature are required");
  }
  const verifier = b.verifier ?? dep.verifier_ed25519;
  if (verifier !== dep.verifier_ed25519 && verifier !== dep.verifier_webauthn) {
    throw new RelayError("unknown verifier");
  }
  const passkey = verifier === dep.verifier_webauthn;
  const owner = { publicKey: fromHex(b.publicKey), signature: fromHex(b.signature), verifier };
  // An ed25519 signature is checked here, so a wrong one never costs a simulation. A passkey's
  // assertion is checked by verifier_webauthn in the enforcing simulation below, before anything
  // is sent: that is the one place its encoding is defined.
  if (!passkey && !verify(owner.publicKey, await digestOf(p), owner.signature)) {
    throw new RelayError("the signature does not match this payment");
  }
  const signed = await entryWithSignatures(
    p.entry,
    p.validUntil,
    PASSPHRASE,
    { account: p.account, ruleId: p.ruleId, verifier: dep.verifier_ed25519 },
    [p.cardSignature, owner],
  );
  const r = await submit(p.call.contract, p.call.fn, p.call.args, [signed]);
  if (r.ok) {
    p.status = "sent";
    p.hash = r.hash;
  } else if (!passkey) {
    p.status = "failed";
    p.reason = r.refused.detail;
  }
  store(p);
  // A refused passkey assertion leaves the request waiting: the owner can try again, and the
  // payment itself was never sent.
  return jsonable(r.ok ? { ok: true, hash: r.hash } : r);
}

export function decline(id: string) {
  const p = pending.get(id);
  if (p?.status !== "pending") throw new RelayError("no such request waiting");
  p.status = "declined";
  store(p);
  return { ok: true };
}
