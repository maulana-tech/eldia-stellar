import { expect, test } from "bun:test";
import { createSign, generateKeyPairSync } from "node:crypto";
import { scValToNative, xdr } from "@stellar/stellar-sdk";
import { challengeFor, derToRaw, spkiToRaw, webauthnSignature } from "../src/passkey";

const N = BigInt("0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551");
const big = (b: Uint8Array) => BigInt(`0x${Buffer.from(b).toString("hex")}`);

/** A real P-256 key and real DER signatures, the same shape a browser hands back. */
const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const der = (msg: string) => {
  const s = createSign("SHA256");
  s.update(msg);
  return new Uint8Array(s.sign(privateKey));
};

test("every DER signature comes out 64 bytes with s in the low half", () => {
  // Enough signatures that both halves of the order turn up as input.
  let flipped = 0;
  for (let i = 0; i < 64; i++) {
    const d = der(`m${i}`);
    const raw = derToRaw(d);
    expect(raw.length).toBe(64);
    const s = big(raw.slice(32));
    expect(s <= N / 2n).toBe(true);
    // r is untouched.
    const rLen = d[3] ?? 0;
    expect(big(raw.slice(0, 32))).toBe(big(d.slice(4, 4 + rLen)));
    const sIn = big(d.slice(4 + rLen + 2));
    if (sIn !== s) {
      flipped++;
      expect(sIn + s).toBe(N);
    }
  }
  expect(flipped).toBeGreaterThan(0);
});

test("the SPKI key reduces to the 65-byte point the verifier wants", () => {
  const spki = new Uint8Array(publicKey.export({ type: "spki", format: "der" }));
  const raw = spkiToRaw(spki);
  expect(raw.length).toBe(65);
  expect(raw[0]).toBe(4);
  const jwk = publicKey.export({ format: "jwk" });
  expect(Buffer.from(raw.slice(1, 33)).toString("base64url")).toBe(jwk.x as string);
  expect(Buffer.from(raw.slice(33)).toString("base64url")).toBe(jwk.y as string);
});

test("the signature bytes decode as WebAuthnSigData with sorted fields", () => {
  const bytes = webauthnSignature({
    authenticatorData: new Uint8Array(37).fill(5),
    clientDataJSON: new TextEncoder().encode('{"type":"webauthn.get"}'),
    signature: der("x"),
  });
  const v = xdr.ScVal.fromXDR(Buffer.from(bytes));
  // SDK 17 XDR is property-shaped: `v.map` is the entries, `key.sym` the symbol.
  const entries = (v as unknown as { map: { key: { sym: { toString(): string } } }[] }).map;
  const keys = entries.map((e) => e.key.sym.toString());
  expect(keys).toEqual(["authenticator_data", "client_data", "signature"]);
  const native = scValToNative(v) as Record<string, Buffer>;
  expect(native.signature?.length).toBe(64);
});

test("the challenge is base64url of the digest, 43 characters, no padding", () => {
  expect(challengeFor(new Uint8Array(32).fill(255))).toBe(`${"_".repeat(42)}8`);
});

test("a malformed signature is refused rather than misread", () => {
  expect(() => derToRaw(new Uint8Array([1, 2, 3]))).toThrow();
  expect(() => derToRaw(new Uint8Array([0x30, 10, 2, 1]))).toThrow();
});
