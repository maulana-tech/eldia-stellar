import { Buffer } from "node:buffer";
import { contractAddressFor, externalSigner } from "@eldia/stellar";
import { Address, hash, Operation } from "@stellar/stellar-sdk";
import { invokeAsRelayer, isCardAccount, relayerKey } from "./chain";
import { dep, PASSPHRASE } from "./env";
import { rulesOf } from "./reads";

/**
 * A pocket: a card's own balance, apart from the account's.
 *
 * It is a second card account, owned by the same key as the account it belongs to, and the card
 * lives there instead. The card can then spend only what was moved into the pocket, which is what
 * a donor or a family wants to see: this money is for this card. The owner moves money in and out
 * with ordinary transfers signed by the same key.
 *
 * The address is a function of the account and the pocket's number, so the API finds an account's
 * pockets without storing anything: `sha256("eldia-pocket" || account || n)`, deployed by the
 * relayer like every account. At most `MAX_POCKETS` per account.
 *
 * Recovery covers the main account only. A pocket keeps the key it was made with, so an owner who
 * recovers onto a new key moves a pocket's money back before, or makes new pockets after.
 */

export const MAX_POCKETS = 8;

export function pocketSalt(account: string, n: number): Uint8Array {
  return new Uint8Array(
    hash(Buffer.concat([Buffer.from("eldia-pocket"), Buffer.from(account), Buffer.from([n])])),
  );
}

export async function pocketAddress(account: string, n: number): Promise<string> {
  return contractAddressFor((await relayerKey()).publicKey(), pocketSalt(account, n), PASSPHRASE);
}

/** The pockets this account has, in order. A pocket once made is never removed, so this caches. */
const known = new Map<string, string[]>();

export async function pocketsOf(account: string): Promise<string[]> {
  const have = known.get(account) ?? [];
  const out = [...have];
  for (let n = have.length + 1; n <= MAX_POCKETS; n++) {
    const a = await pocketAddress(account, n);
    if (!(await isCardAccount(a))) break;
    out.push(a);
  }
  known.set(account, out);
  return out;
}

/** The account's owner signer, as rule 0 holds it: the verifier and the key bytes. */
async function ownerOf(account: string): Promise<{ verifier: string; key: Uint8Array }> {
  const rules = await rulesOf(account);
  const s = rules.find((r) => r.id === 0)?.signers.find((x) => x[0] === "External");
  if (!s?.[1] || !s[2]) throw new Error("the account has no owner key to give the pocket");
  return { verifier: s[1], key: s[2] };
}

/** Makes the account's next pocket, owned by the account's own key. */
export async function openPocket(account: string): Promise<{ address: string; hash: string }> {
  if (!(await isCardAccount(account))) throw new Error("not a card account");
  const have = await pocketsOf(account);
  if (have.length >= MAX_POCKETS) throw new Error(`an account has at most ${MAX_POCKETS} pockets`);
  const n = have.length + 1;
  const owner = await ownerOf(account);
  const address = await pocketAddress(account, n);
  const kp = await relayerKey();
  const { hash: txHash, value } = await invokeAsRelayer(
    Operation.createCustomContract({
      address: Address.fromString(kp.publicKey()),
      wasmHash: Buffer.from(dep.card_account_wasm, "hex"),
      salt: Buffer.from(pocketSalt(account, n)),
      constructorArgs: [externalSigner(owner.verifier, owner.key)],
    }),
  );
  if (String(value) !== address) throw new Error(`deployed ${String(value)}, expected ${address}`);
  known.set(account, [...have, address]);
  return { address, hash: txHash };
}
