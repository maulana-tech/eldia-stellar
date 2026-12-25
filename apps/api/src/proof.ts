// The owner's proof for `GET /account/:address/card`. See `proof.ts` in `@eldia/stellar`.

import { type CardView, cardViewDigest, fromHex, PROOF_WINDOW_MS, scBytes } from "@eldia/stellar";
import { Buffer } from "buffer";
import { read } from "./chain";
import { rulesOf } from "./reads";

export type ProofResult = { ok: true } | { ok: false; status: 401 | 403; error: string };

/**
 * Whether the request carries a signature, by a signer on the account's owner rule, over exactly
 * this view, made within the window. The signature is checked by the signer's own verifier.
 */
export function ownerProof(
  req: Request,
  view: Omit<CardView, "at">,
  now = Date.now(),
): Promise<ProofResult> {
  return ownerSigned(req, view.address, (at) => cardViewDigest({ ...view, at }), now, "see a card");
}

/**
 * The same check for any digest the owner signs: `digestAt` builds it from the time the request
 * says it was signed, so a signature over another request or another time does not hold.
 */
export async function ownerSigned(
  req: Request,
  address: string,
  digestAt: (at: number) => Uint8Array,
  now = Date.now(),
  what = "do this",
): Promise<ProofResult> {
  const at = Number(req.headers.get("x-eldia-at"));
  const key = req.headers.get("x-eldia-key") ?? "";
  const sig = req.headers.get("x-eldia-signature") ?? "";
  if (!Number.isSafeInteger(at) || !/^[0-9a-f]+$/.test(key) || !/^[0-9a-f]+$/.test(sig)) {
    return { ok: false, status: 401, error: `the owner's signature is required to ${what}` };
  }
  if (Math.abs(now - at) > PROOF_WINDOW_MS) {
    return { ok: false, status: 401, error: "that signature is too old, sign again" };
  }
  const owner = (await rulesOf(address)).find((r) => r.id === 0);
  const signer = owner?.signers.find(
    (s) => s[0] === "External" && Buffer.from(s[2]).toString("hex") === key,
  );
  if (!signer) return { ok: false, status: 403, error: "that key does not own this account" };
  const valid = await read(signer[1], "verify", [
    scBytes(digestAt(at)),
    scBytes(fromHex(key)),
    scBytes(fromHex(sig)),
  ]).catch(() => false);
  if (valid !== true) return { ok: false, status: 403, error: "the signature does not match" };
  return { ok: true };
}
