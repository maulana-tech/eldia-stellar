import { Address, hash, StrKey, xdr } from "@stellar/stellar-sdk";
import { Buffer } from "buffer";

/**
 * The address a contract will have when `deployer` creates it with `salt`. Deterministic, which is
 * what lets one owner key always find its own account again: the API deploys with
 * `salt = sha256(owner public key)`, so a returning device can be told its address without
 * anything being stored anywhere.
 */
export function contractAddressFor(deployer: string, salt: Uint8Array, passphrase: string): string {
  const preimage = xdr.HashIdPreimage.envelopeTypeContractId(
    new xdr.HashIdPreimageContractId({
      networkId: hash(Buffer.from(passphrase)),
      contractIdPreimage: xdr.ContractIdPreimage.contractIdPreimageFromAddress(
        new xdr.ContractIdPreimageFromAddress({
          address: Address.fromString(deployer).toScAddress(),
          salt: Buffer.from(salt),
        }),
      ),
    }),
  );
  return StrKey.encodeContract(hash(Buffer.from(preimage.toXdr())));
}

/** The salt an owner's account is deployed with. */
export const accountSalt = (ownerPublicKey: Uint8Array): Uint8Array =>
  new Uint8Array(hash(Buffer.from(ownerPublicKey)));

/**
 * The salt an account owned by a Stellar wallet is deployed with: `sha256("eldia-wallet" || key)`.
 * Not `accountSalt`, so a wallet's account and an account whose browser key happened to be the
 * same ed25519 key are two accounts with two verifiers, never one address asked to be both.
 */
export const walletSalt = (walletPublicKey: Uint8Array): Uint8Array =>
  new Uint8Array(hash(Buffer.concat([Buffer.from("eldia-wallet"), Buffer.from(walletPublicKey)])));

/** A wallet's `G...` address as the raw ed25519 key the account's owner rule holds. */
export const walletKey = (address: string): Uint8Array =>
  new Uint8Array(StrKey.decodeEd25519PublicKey(address));

/**
 * What a wallet is asked to sign for `digest`: its 64 lowercase hex characters, as a message.
 * The wallet signs `sha256("Stellar Signed Message:\n" || that)` (SEP-53), which is what
 * `verifier_sep53` rebuilds on chain.
 */
export const walletMessage = (digest: Uint8Array): string => Buffer.from(digest).toString("hex");
