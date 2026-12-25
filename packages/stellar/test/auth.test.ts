import { describe, expect, test } from "bun:test";
import { Address, hash, Keypair, scValToNative, xdr } from "@stellar/stellar-sdk";
import {
  authDigest,
  authPayload,
  contextCount,
  scAddr,
  scBytes,
  scU32,
  scVec,
  struct,
  TESTNET,
} from "../src";

// Any valid contract address will do; the digest only binds it.
const account = TESTNET.card_policy;
/** The entries of an scvMap. SDK 17 types ScVal as a union, so narrow by the field. */
const entriesOf = (v: xdr.ScVal): xdr.ScMapEntry[] =>
  (v as unknown as { map?: xdr.ScMapEntry[] }).map ?? [];
const symOf = (v: xdr.ScVal) => (v as unknown as { sym?: { toString(): string } }).sym?.toString();

const key = (kp: Keypair) => ({
  publicKey: new Uint8Array(kp.rawPublicKey()),
  sign: (d: Uint8Array) => new Uint8Array(kp.sign(Buffer.from(d))),
});

describe("smart account signing", () => {
  const payload = new Uint8Array(32).fill(7);

  test("the digest is sha256 of the AuthDigestPreimage, fields sorted", () => {
    // Built by hand in the order the contract's struct sorts: account, context_rule_ids,
    // signature_payload. A builder that kept insertion order would hash a different preimage.
    const manual = xdr.ScVal.scvMap([
      new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol("account"), val: scAddr(account) }),
      new xdr.ScMapEntry({
        key: xdr.ScVal.scvSymbol("context_rule_ids"),
        val: scVec([scU32(2)]),
      }),
      new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol("signature_payload"), val: scBytes(payload) }),
    ]);
    const expected = new Uint8Array(hash(Buffer.from(manual.toXdr())));
    expect(authDigest(account, payload, 2)).toEqual(expected);
    expect(authDigest(account, payload, 3)).not.toEqual(expected);
  });

  test("each key signs the digest, and the signature verifies under that key", async () => {
    const a = Keypair.random();
    const b = Keypair.random();
    const scv = await authPayload(payload, {
      account,
      ruleId: 1,
      keys: [key(a), key(b)],
      verifier: TESTNET.verifier_ed25519,
    });
    const digest = Buffer.from(authDigest(account, payload, 1));
    // Native form: { context_rule_ids: [1], signers: Map<signer vec, signature> }.
    const native = scValToNative(scv) as { context_rule_ids: number[]; signers: unknown };
    expect(native.context_rule_ids).toEqual([1]);
    const entries = entriesOf(entriesOf(scv).find((e) => symOf(e.key) === "signers")?.val ?? scv);
    expect(entries.length).toBe(2);
    for (const entry of entries) {
      const [, , pub] = scValToNative(entry.key) as [string, string, Buffer];
      const sig = scValToNative(entry.val) as Buffer;
      const kp = [a, b].find((k) => Buffer.from(k.rawPublicKey()).equals(pub));
      expect(kp?.verify(digest, sig)).toBe(true);
    }
  });

  test("struct sorts its fields", () => {
    const s = struct({ z: scU32(1), a: scU32(2) });
    expect(entriesOf(s).map((e) => symOf(e.key))).toEqual(["a", "z"]);
  });
});

describe("one rule id per auth context", () => {
  const inv = (subs: xdr.SorobanAuthorizedInvocation[] = []) =>
    new xdr.SorobanAuthorizedInvocation({
      function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(
        new xdr.InvokeContractArgs({
          contractAddress: Address.fromString(account).toScAddress(),
          functionName: "f",
          args: [],
        }),
      ),
      subInvocations: subs,
    });
  const entry = (root: xdr.SorobanAuthorizedInvocation) =>
    new xdr.SorobanAuthorizationEntry({
      credentials: xdr.SorobanCredentials.sorobanCredentialsSourceAccount(),
      rootInvocation: root,
    });

  test("a payment is one context, a swap is the router call and the transfer beneath it", () => {
    expect(contextCount(entry(inv()))).toBe(1);
    expect(contextCount(entry(inv([inv()])))).toBe(2);
    expect(contextCount(entry(inv([inv([inv()]), inv()])))).toBe(4);
  });

  test("the digest binds how many contexts it covers", () => {
    const payload = new Uint8Array(32).fill(1);
    expect(authDigest(account, payload, 0, 2)).not.toEqual(authDigest(account, payload, 0, 1));
    expect(authDigest(account, payload, 0)).toEqual(authDigest(account, payload, 0, 1));
  });
});
