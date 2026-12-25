// The owner's proof for a read only the owner may make: the full card number and its CVV.
//
// The owner signs a digest naming exactly what is asked and when, with the same key that owns the
// account (a passkey or this device's ed25519 key), and the API asks that key's own verifier
// contract whether the signature holds. So a passkey is checked by the code that checks it on
// every payment, and nothing on the server has to parse an assertion.

import { hash } from "@stellar/stellar-sdk";
import { Buffer } from "buffer";

/** How long a proof is good for, either side of the server's clock. */
export const PROOF_WINDOW_MS = 5 * 60_000;

export type CardView = {
  /** The main account. */
  address: string;
  /** A card's rule id, or null for the account's own card. */
  rule: number | null;
  /** The pocket the card lives in, if any. */
  pocket: string | null;
  /** Unix ms, when it was signed. */
  at: number;
};

export const cardViewDigest = (v: CardView): Uint8Array =>
  new Uint8Array(
    hash(
      Buffer.from(
        `eldia:card-view:v1:${v.address}:${v.rule ?? "own"}:${v.pocket ?? ""}:${v.at}`,
        "utf8",
      ),
    ),
  );
