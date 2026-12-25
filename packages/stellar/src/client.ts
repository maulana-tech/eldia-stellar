import { Keypair, xdr } from "@stellar/stellar-sdk";
import { Buffer } from "buffer";
import {
  type AccountSigning,
  authDigest,
  contextCount,
  credentialAddress,
  type Ed25519,
  payloadOf,
  type SigningKey,
  signEntries,
} from "./auth";
import type { Refusal } from "./errors";

/**
 * A signed call through the API's relayer, from wherever the key is: the app in a browser, a
 * script, an agent. The key never leaves the caller. The API sees the call and the signed auth
 * entries, which authorise exactly this invocation and nothing else.
 *
 *   1. /tx/prepare simulates in recording mode and returns the entries the account must sign.
 *   2. The caller signs them here.
 *   3. /tx/submit simulates again in enforcing mode, which runs the card policy, and sends.
 */

export type Call = { contract: string; fn: string; args: xdr.ScVal[] };

export type RelayResult =
  | { ok: true; hash: string; value: unknown; ledger: number }
  | { ok: false; refused: Refusal; hash?: string }
  | { ok: false; error: string };

/** How many ledgers a signature stays valid for: about eight minutes at five seconds a ledger. */
const SIGNATURE_LEDGERS = 100;

async function post(
  api: string,
  path: string,
  body: unknown,
): Promise<{ status: number; body: unknown }> {
  const res = await fetch(`${api.replace(/\/+$/, "")}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}

export async function relayCall(
  api: string,
  call: Call,
  signing: AccountSigning,
  passphrase: string,
): Promise<RelayResult> {
  const wire = {
    contract: call.contract,
    fn: call.fn,
    args: call.args.map((a) => a.toXDR("base64")),
  };
  try {
    const prep = await post(api, "/tx/prepare", wire);
    const p = prep.body as
      | { ok: true; entries: string[]; latestLedger: number }
      | { ok: false; refused: Refusal }
      | { error: string }
      | null;
    if (!p) return { ok: false, error: `prepare: HTTP ${prep.status}` };
    if ("error" in p) return { ok: false, error: p.error };
    if (!p.ok) return { ok: false, refused: p.refused };

    const entries = p.entries.map((e) => xdr.SorobanAuthorizationEntry.fromXDR(e, "base64"));
    const { entries: signed, signed: count } = await signEntries(
      entries,
      signing,
      p.latestLedger + SIGNATURE_LEDGERS,
      passphrase,
    );
    if (count === 0) return { ok: false, error: "this call does not need the account's signature" };

    const sub = await post(api, "/tx/submit", {
      ...wire,
      auth: signed.map((e) => e.toXDR("base64")),
    });
    const s = sub.body as RelayResult | { error: string } | null;
    if (!s) return { ok: false, error: `submit: HTTP ${sub.status}` };
    if ("error" in s && typeof s.error === "string") return { ok: false, error: s.error };
    return s as RelayResult;
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/** About a day of ledgers: how long a payment waiting for approval stays signable. */
const APPROVAL_LEDGERS = 17_000;

/**
 * A payment that needs a second signature: prepared and signed by the card here, then left with
 * the API for the owner to co-sign. Returns the request's id to watch.
 */
export async function requestApproval(
  api: string,
  call: Call,
  signing: { account: string; ruleId: number; key: Ed25519 },
  passphrase: string,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const wire = {
    contract: call.contract,
    fn: call.fn,
    args: call.args.map((a) => a.toXDR("base64")),
  };
  try {
    const prep = await post(api, "/tx/prepare", wire);
    const p = prep.body as {
      ok?: boolean;
      entries?: string[];
      latestLedger?: number;
      error?: string;
    } | null;
    if (!p?.ok || !p.entries || p.latestLedger === undefined) {
      return { ok: false, error: p?.error ?? `prepare: HTTP ${prep.status}` };
    }
    const entry = p.entries
      .map((e) => xdr.SorobanAuthorizationEntry.fromXDR(e, "base64"))
      .find((e) => credentialAddress(e) === signing.account);
    if (!entry) return { ok: false, error: "this call does not need the account's signature" };
    const validUntil = p.latestLedger + APPROVAL_LEDGERS;
    const payload = await payloadOf(entry, validUntil, passphrase, signing.account);
    const digest = authDigest(signing.account, payload, signing.ruleId, contextCount(entry));
    const res = await post(api, "/approvals", {
      ...wire,
      entry: entry.toXDR("base64"),
      validUntil,
      ruleId: signing.ruleId,
      cardKey: toHex(signing.key.publicKey),
      signature: toHex(signing.key.sign(digest)),
    });
    const r = res.body as { id?: string; error?: string } | null;
    return r?.id ? { ok: true, id: r.id } : { ok: false, error: r?.error ?? `HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/** The owner's half: a signature over the digest the API reported for the request. */
export async function approveRequest(
  api: string,
  id: string,
  digestHex: string,
  owner: SigningKey,
): Promise<RelayResult> {
  try {
    const signature = await owner.sign(fromHex(digestHex));
    const res = await post(api, `/approvals/${id}/approve`, {
      publicKey: toHex(owner.publicKey),
      signature: toHex(signature),
      ...(owner.verifier ? { verifier: owner.verifier } : {}),
    });
    const r = res.body as RelayResult | { error: string } | null;
    if (!r) return { ok: false, error: `HTTP ${res.status}` };
    if ("error" in r && typeof r.error === "string") return { ok: false, error: r.error };
    return r as RelayResult;
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/** An ed25519 key from its 32-byte seed. */
export function keyFromSeed(seed: Uint8Array): Ed25519 & { seed: Uint8Array } {
  const kp = Keypair.fromRawEd25519Seed(Buffer.from(seed));
  return {
    seed,
    publicKey: new Uint8Array(kp.rawPublicKey()),
    sign: (digest) => new Uint8Array(kp.sign(Buffer.from(digest))),
  };
}

/** A new random key. `crypto.getRandomValues` exists in browsers and in Bun. */
export function newKey(): Ed25519 & { seed: Uint8Array } {
  return keyFromSeed(crypto.getRandomValues(new Uint8Array(32)));
}

export const toHex = (b: Uint8Array) => Buffer.from(b).toString("hex");
export const fromHex = (h: string) => new Uint8Array(Buffer.from(h, "hex"));
