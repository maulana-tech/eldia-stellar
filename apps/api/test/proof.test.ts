import { describe, expect, mock, test } from "bun:test";
import { cardViewDigest, newKey, toHex } from "@eldia/stellar";
import { scValToNative, type xdr } from "@stellar/stellar-sdk";

const owner = newKey();
const A = "CCD476TDWVDL6XJSJIWLTQOZME5YI47GCUJNPYE46F4EKNNJNTA7HOK3";
const VERIFIER = "CAHJ7H7LO3JFKSQ2C2Y5C5A6GR2CAXGVGERGVDPYUMPUDI6IZTECX5PW";
const reads: unknown[][] = [];
// The owner rule holds `owner`; the verifier says yes only to owner's signature over the digest.
mock.module("../src/reads", () => ({
  rulesOf: async () => [{ id: 0, signers: [["External", VERIFIER, owner.publicKey]] }],
}));
mock.module("../src/chain", () => ({
  read: async (_c: string, _fn: string, args: xdr.ScVal[]) => {
    reads.push(args);
    const [digest, key, sig] = args.map((a) => new Uint8Array(scValToNative(a) as Buffer));
    return (
      toHex(key as Uint8Array) === toHex(owner.publicKey) &&
      toHex(sig as Uint8Array) === toHex(owner.sign(digest as Uint8Array))
    );
  },
}));
const { ownerProof } = await import("../src/proof");

const view = { address: A, rule: 2, pocket: null };
const request = (h: Record<string, string>) => new Request("http://x/card", { headers: h });
const signed = (key = owner, at = Date.now(), v = view) =>
  request({
    "x-eldia-at": String(at),
    "x-eldia-key": toHex(key.publicKey),
    "x-eldia-signature": toHex(key.sign(cardViewDigest({ ...v, at }))),
  });

describe("the owner's proof for a full card", () => {
  test("none, or a stale one, is a 401 and asks nothing of the chain", async () => {
    expect(await ownerProof(request({}), view)).toMatchObject({ ok: false, status: 401 });
    expect(await ownerProof(signed(owner, Date.now() - 6 * 60_000), view)).toMatchObject({
      ok: false,
      status: 401,
    });
    expect(reads).toHaveLength(0);
  });
  test("a key that is not on the owner rule is a 403", async () => {
    expect(await ownerProof(signed(newKey()), view)).toMatchObject({ ok: false, status: 403 });
  });
  test("a signature over another card does not show this one", async () => {
    const other = signed(owner, Date.now(), { ...view, rule: 1 });
    expect(await ownerProof(other, view)).toMatchObject({ ok: false, status: 403 });
  });
  test("the owner's signature over this card, now, is accepted by its verifier", async () => {
    expect(await ownerProof(signed(), view)).toEqual({ ok: true });
  });
});
