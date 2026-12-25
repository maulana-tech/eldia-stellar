import { Buffer } from "buffer";
import { scBytes, struct } from "./scval";

/**
 * Passkeys (WebAuthn, P-256) as an account signer, the parts that are pure data.
 *
 * The browser calls live in the app; everything here can be tested without one. What
 * `verifier_webauthn` expects as the signature bytes is the XDR of
 *   WebAuthnSigData { authenticator_data, client_data, signature }
 * where `client_data` is the browser's clientDataJSON verbatim (its challenge must be the
 * base64url of the 32-byte auth digest) and `signature` is r||s, 64 bytes, with s in the lower
 * half of the curve order. Browsers return DER and do not normalise s, and the host refuses a
 * high s, so about half of all assertions would fail without `derToRaw`.
 */

/** The order of the P-256 group. */
const N = BigInt("0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551");

const toBig = (b: Uint8Array) => BigInt(`0x${Buffer.from(b).toString("hex") || "0"}`);
function to32(n: bigint): Uint8Array {
  const hex = n.toString(16).padStart(64, "0");
  if (hex.length > 64) throw new Error("integer longer than 32 bytes");
  return new Uint8Array(Buffer.from(hex, "hex"));
}

/** Reads one DER TLV of `tag` at `at`, returning its value and where the next one starts. */
function tlv(der: Uint8Array, at: number, tag: number): { value: Uint8Array; next: number } {
  if (der[at] !== tag) throw new Error("not a DER signature");
  let len = der[at + 1] ?? 0;
  let start = at + 2;
  if (len & 0x80) {
    const n = len & 0x7f;
    len = 0;
    for (let k = 0; k < n; k++) len = (len << 8) | (der[start + k] ?? 0);
    start += n;
  }
  if (start + len > der.length) throw new Error("truncated DER signature");
  return { value: der.slice(start, start + len), next: start + len };
}

/** A DER ECDSA signature (SEQUENCE { INTEGER r, INTEGER s }) as 64 raw bytes, s made low. */
export function derToRaw(der: Uint8Array): Uint8Array {
  const seq = tlv(der, 0, 0x30).value;
  const r = tlv(seq, 0, 0x02);
  const sv = tlv(seq, r.next, 0x02).value;
  let s = toBig(sv);
  if (s > N / 2n) s = N - s;
  const raw = new Uint8Array(64);
  raw.set(to32(toBig(r.value)), 0);
  raw.set(to32(s), 32);
  return raw;
}

/** The 65-byte uncompressed point from a P-256 SubjectPublicKeyInfo (what `getPublicKey()` gives). */
export function spkiToRaw(spki: Uint8Array): Uint8Array {
  const raw = spki.slice(spki.length - 65);
  if (raw.length !== 65 || raw[0] !== 0x04) throw new Error("not an uncompressed P-256 key");
  return raw;
}

/** The signature bytes `verifier_webauthn` decodes, from one WebAuthn assertion. */
export function webauthnSignature(a: {
  authenticatorData: Uint8Array;
  clientDataJSON: Uint8Array;
  signature: Uint8Array; // DER, as the browser returns it
}): Uint8Array {
  const v = struct({
    authenticator_data: scBytes(a.authenticatorData),
    client_data: scBytes(a.clientDataJSON),
    signature: scBytes(derToRaw(a.signature)),
  });
  return new Uint8Array(v.toXDR());
}

/**
 * The WebAuthn challenge for an auth digest, as the verifier recomputes it: unpadded base64url.
 * Built from base64 by hand because the `buffer` polyfill browsers get has no "base64url".
 */
export const challengeFor = (digest: Uint8Array) =>
  Buffer.from(digest)
    .toString("base64")
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
