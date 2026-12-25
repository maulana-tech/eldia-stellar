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
