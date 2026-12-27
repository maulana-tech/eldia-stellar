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

/**
 * A standing order: the owner asks Eldia to pay `amount` from a card to `to` once every
 * `periodSecs`, or stops one. The card's own rule says the same thing on chain (that one recipient,
 * that amount, that period), so this signature is consent, not the limit: the limit is the rule.
 */
export type StandingOrder =
  | {
      action: "start";
      /** The main account. */
      address: string;
      /** Where the card's rule lives: the main account or one of its pockets. */
      account: string;
      rule: number;
      /** The card key's public half, hex. */
      cardKey: string;
      to: string;
      /** Base units. */
      amount: bigint;
      periodSecs: number;
      /**
       * Unix ms of the first payment, when it is not at once. Signed, so the server cannot move
       * it; an order without one signs as it always did.
       */
      startsAt?: number;
      at: number;
    }
  | { action: "stop"; address: string; id: string; at: number };

export const standingOrderDigest = (o: StandingOrder): Uint8Array =>
  new Uint8Array(
    hash(
      Buffer.from(
        o.action === "start"
          ? o.startsAt === undefined
            ? `eldia:standing-order:v1:start:${o.address}:${o.account}:${o.rule}:${o.cardKey}:${o.to}:${o.amount}:${o.periodSecs}:${o.at}`
            : `eldia:standing-order:v2:start:${o.address}:${o.account}:${o.rule}:${o.cardKey}:${o.to}:${o.amount}:${o.periodSecs}:${o.startsAt}:${o.at}`
          : `eldia:standing-order:v1:stop:${o.address}:${o.id}:${o.at}`,
        "utf8",
      ),
    ),
  );

/**
 * Paying a bank's QR code through Gaian, from this account. One signature covers every Gaian step
 * for this account for the proof window (the verification link, reading a QR, a quote, the order,
 * the payment), so a passkey is asked once, not five times. It names the account and the time, and
 * nothing else: what each step does is held to Gaian's own answers, and the wallet that pays still
 * signs the payment itself.
 */
export const gaianDigest = (address: string, at: number): Uint8Array =>
  new Uint8Array(hash(Buffer.from(`eldia:gaian:v1:${address}:${at}`, "utf8")));
