// The agent itself, in the browser: it holds one card key and asks the API's paid endpoint, which
// answers 402 with a price. It signs the payment with the card key alone and asks again; the
// relayer settles it, and the card's rules are checked by the network. This is the same x402 v2
// exchange as `apps/stellar-demo`'s command-line agent, from the same code in `@eldia/stellar`.

import {
  decode,
  type Ed25519,
  encode,
  fromHex,
  keyFromSeed,
  NETWORK_ID,
  type PaidService,
  type PaymentRequired,
  payWithCard,
  type Settled,
  TESTNET,
} from "@eldia/stellar";
import { heldCards, issuedSeed, parseCardLink } from "../device";
import { ELDIA_API_URL } from "./api";

/** Where a paid API is served: `PAID_SERVICES` in `@eldia/stellar`, on the API. */
export const paidUrl = (s: PaidService) => `${ELDIA_API_URL}${s.path}`;

/** What one request came to. */
export type AgentAnswer =
  | { kind: "paid"; summary: string; amount: bigint; tx: string; payTo: string }
  /** Refused by the network (a card rule's name) or by the API (its reason). */
  | { kind: "refused"; code: string; amount: bigint | null }
  | { kind: "failed"; reason: string };

/** Where a request stands while it runs: shown as it moves. */
export type AgentStep = "asking" | "priced" | "signing" | "settling";

export const cardKey = (seedHex: string): Ed25519 => keyFromSeed(fromHex(seedHex));

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");

/**
 * The card's key in this browser: issued here, or opened here from its link. A seed that does not
 * make the card's own key (`cardKey`, read from the chain) is not this card's and is not used.
 */
export function seedFor(account: string, card: { ruleId: number; cardKey: string }): string | null {
  const mine = (s: string | null | undefined) =>
    s && /^[0-9a-f]{64}$/.test(s) && hex(cardKey(s).publicKey) === card.cardKey.toLowerCase()
      ? s
      : null;
  return (
    mine(issuedSeed(account, card.ruleId)) ??
    mine(heldCards().find((h) => h.account === account && h.ruleId === card.ruleId)?.seed)
  );
}

/**
 * A pasted card link (or just its `#…` part), when it is this card's: the same account, the same
 * rule, and a seed that makes the card's key. Anything else is refused with the reason.
 */
export function seedFromLink(
  text: string,
  account: string,
  card: { ruleId: number; cardKey: string },
): { seed: string } | { error: string } {
  const at = text.indexOf("#");
  const held = parseCardLink(at >= 0 ? text.slice(at) : text.trim());
  if (!held) return { error: "That isn't a card link. Copy it whole, from https to the end." };
  if (held.account !== account || held.ruleId !== card.ruleId) {
    return { error: "That link is for a different card." };
  }
  if (hex(cardKey(held.seed).publicKey) !== card.cardKey.toLowerCase()) {
    return { error: "That link no longer opens this card. Share it again from the card's page." };
  }
  return { seed: held.seed };
}

/** One paid request: ask, be told the price, pay with the card, ask again with the payment. */
export async function askPaid(
  card: { account: string; ruleId: number; key: Ed25519 },
  service: PaidService,
  onStep: (s: AgentStep, price?: bigint) => void = () => {},
): Promise<AgentAnswer> {
  const url = paidUrl(service);
  onStep("asking");
  const first = await fetch(url).catch(() => null);
  if (!first) return { kind: "failed", reason: "The paid API did not answer." };
  const asked = decode<PaymentRequired>(first.headers.get("PAYMENT-REQUIRED"));
  if (first.status !== 402 || !asked) {
    return { kind: "failed", reason: `The paid API answered ${first.status}, not 402.` };
  }
  const need = asked.accepts.find(
    (a) => a.scheme === "exact" && a.network === NETWORK_ID && a.asset === TESTNET.usdc_sac,
  );
  if (!need)
    return { kind: "failed", reason: "The paid API asks for a payment this card cannot make." };
  const amount = BigInt(need.amount);
  onStep("priced", amount);

  onStep("signing", amount);
  const pay = await payWithCard(ELDIA_API_URL, card, need, asked.resource);
  if (!pay.ok) return { kind: "refused", code: pay.error, amount };

  onStep("settling", amount);
  const answer = await fetch(url, { headers: { "PAYMENT-SIGNATURE": encode(pay.payment) } }).catch(
    () => null,
  );
  if (!answer) return { kind: "failed", reason: "The paid API did not answer." };
  if (answer.status === 402) {
    const why = decode<PaymentRequired>(answer.headers.get("PAYMENT-REQUIRED"))?.error;
    return { kind: "refused", code: why ?? "refused", amount };
  }
  const settled = decode<Settled>(answer.headers.get("PAYMENT-RESPONSE"));
  const body = (await answer.json().catch(() => null)) as { summary?: string } | null;
  if (!answer.ok || !settled?.success || !body?.summary) {
    return { kind: "failed", reason: `The paid API answered ${answer.status}.` };
  }
  return {
    kind: "paid",
    summary: body.summary,
    amount,
    tx: settled.transaction,
    payTo: need.payTo,
  };
}
