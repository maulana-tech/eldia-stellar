import { Address, authorizeEntry, hash, xdr } from "@stellar/stellar-sdk";
import { Buffer } from "buffer";
import { externalSigner, scAddr, scBytes, scU32, scVec, sortedMap, struct } from "./scval";

/**
 * Signing for a card account.
 *
 * The account is an OpenZeppelin smart account, so its signers do not sign the host's signature
 * payload directly. They sign
 *   sha256(xdr(AuthDigestPreimage { account, signature_payload, context_rule_ids }))
 * and the auth entry's signature is an `AuthPayload` naming the rule to check against.
 *
 * Testnet simulation hands back ADDRESS_V2 credentials (CAP-71), whose payload binds the address.
 * `authorizeEntry` builds the right preimage for whichever type arrives and hands us its hash.
 */

/** An ed25519 key, wherever it lives: a stellar-sdk Keypair in a script, a seed in a browser. */
export type Ed25519 = { publicKey: Uint8Array; sign: (digest: Uint8Array) => Uint8Array };

/**
 * Any key the account accepts: an ed25519 key (verifier_ed25519) or a passkey (verifier_webauthn,
 * whose `sign` opens the browser's prompt and so is async). `verifier` names which; unset means
 * the signing's default verifier.
 */
export type SigningKey = {
  publicKey: Uint8Array;
  sign: (digest: Uint8Array) => Uint8Array | Promise<Uint8Array>;
  verifier?: string;
};

/** What a person or agent signs with, for one call on one account. */
export type AccountSigning = {
  account: string;
  ruleId: number;
  keys: SigningKey[];
  verifier: string;
};

/**
 * How many auth contexts an entry asks the account to approve: the call itself and every call
 * beneath it that also needs the account. OZ wants one rule id per context, so a card payment
 * (one USDC transfer) carries one, and a swap through a router (the router call, then the USDC
 * transfer it makes from the account) carries two.
 */
export function contextCount(entry: xdr.SorobanAuthorizationEntry): number {
  const count = (inv: xdr.SorobanAuthorizedInvocation): number =>
    1 + inv.subInvocations.reduce((n, sub) => n + count(sub), 0);
  return count(entry.rootInvocation);
}

/** `ruleId` for each of `contexts` contexts. */
const ruleIdsVal = (ruleId: number, contexts: number) =>
  scVec(Array.from({ length: contexts }, () => scU32(ruleId)));

export function authDigest(
  account: string,
  payload: Uint8Array,
  ruleId: number,
  contexts = 1,
): Uint8Array {
  const preimage = struct({
    account: scAddr(account),
    signature_payload: scBytes(payload),
    context_rule_ids: ruleIdsVal(ruleId, contexts),
  });
  return new Uint8Array(hash(Buffer.from(preimage.toXdr())));
}

export async function authPayload(
  payload: Uint8Array,
  s: AccountSigning,
  contexts = 1,
): Promise<xdr.ScVal> {
  const digest = authDigest(s.account, payload, s.ruleId, contexts);
  // One at a time: a passkey prompt cannot be stacked on another.
  const pairs: [xdr.ScVal, xdr.ScVal][] = [];
  for (const k of s.keys) {
    pairs.push([
      externalSigner(k.verifier ?? s.verifier, k.publicKey),
      scBytes(await k.sign(digest)),
    ]);
  }
  const signers = sortedMap(pairs);
  return struct({ signers, context_rule_ids: ruleIdsVal(s.ruleId, contexts) });
}

/** Whose authorisation an entry asks for, or null for the transaction source's own. */
export function credentialAddress(entry: xdr.SorobanAuthorizationEntry): string | null {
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
 * Signs every entry that asks for `s.account` and leaves the rest untouched. Returns the entries
 * and how many were signed, because zero means the call never needed this account at all and
 * sending it would prove nothing.
 */
export async function signEntries(
  entries: xdr.SorobanAuthorizationEntry[],
  s: AccountSigning,
  validUntilLedger: number,
  passphrase: string,
): Promise<{ entries: xdr.SorobanAuthorizationEntry[]; signed: number }> {
  let signed = 0;
  const out = await Promise.all(
    entries.map((e) => {
      if (credentialAddress(e) !== s.account) return e;
      signed++;
      return authorizeEntry(
        e,
        async (_preimage, payload) => ({
          signatureScVal: await authPayload(new Uint8Array(payload), s, contextCount(e)),
        }),
        validUntilLedger,
        passphrase,
        s.account,
      );
    }),
  );
  return { entries: out, signed };
}

/**
 * The host's signature payload for one entry, without signing it. Two devices that each hold one
 * key compute the same payload from the same entry and expiry, sign its digest separately, and
 * the signatures are combined afterwards with `entryWithSignatures`. This is how a payment that
 * needs the owner's approval carries both the card's signature and the owner's.
 */
export async function payloadOf(
  entry: xdr.SorobanAuthorizationEntry,
  validUntilLedger: number,
  passphrase: string,
  address: string,
): Promise<Uint8Array> {
  let captured: Uint8Array | null = null;
  await authorizeEntry(
    entry,
    (_preimage, payload) => {
      captured = new Uint8Array(payload);
      // A placeholder: this signed copy is discarded, only the payload is kept.
      return Promise.resolve({ signatureScVal: xdr.ScVal.scvVoid() });
    },
    validUntilLedger,
    passphrase,
    address,
  );
  if (!captured) throw new Error("no payload");
  return captured;
}

export type DetachedSignature = { publicKey: Uint8Array; signature: Uint8Array; verifier?: string };

/** The entry, signed with signatures made elsewhere over `authDigest` of its payload. */
export function entryWithSignatures(
  entry: xdr.SorobanAuthorizationEntry,
  validUntilLedger: number,
  passphrase: string,
  s: { account: string; ruleId: number; verifier: string },
  signatures: DetachedSignature[],
): Promise<xdr.SorobanAuthorizationEntry> {
  const signers = sortedMap(
    signatures.map((x) => [
      externalSigner(x.verifier ?? s.verifier, x.publicKey),
      scBytes(x.signature),
    ]),
  );
  const value = struct({ signers, context_rule_ids: ruleIdsVal(s.ruleId, contextCount(entry)) });
  return authorizeEntry(
    entry,
    async () => ({ signatureScVal: value }),
    validUntilLedger,
    passphrase,
    s.account,
  );
}
