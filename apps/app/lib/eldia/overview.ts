import type { ActivityEntry, IssuedCard } from "./api";
import { spendable } from "./api";

/**
 * What the desktop Overview says about each card, worked out from the same account read and
 * transfer events the rest of the app uses. Pure, so it is tested rather than looked at.
 */

export type CardStatus = "active" | "frozen" | "used up";

/** Frozen first (the owner's choice), then nothing left to spend, otherwise active. */
export function cardStatus(card: Pick<IssuedCard, "frozen" | "available" | "pocket">): CardStatus {
  if (card.frozen) return "frozen";
  return spendable(card) === 0n ? "used up" : "active";
}

/** Whether a transfer event is a payment by this card: its rule id, in its own account. */
export function paidBy(card: Pick<IssuedCard, "ruleId" | "account">, e: ActivityEntry): boolean {
  if (e.direction !== "out" || !e.card || e.card.ruleId !== card.ruleId) return false;
  // Two cards can share a rule id when one is in a pocket. An entry or card without an account
  // comes from an older API, which only knew the main account.
  return (e.card.account ?? null) === (card.account ?? null) || !e.card.account || !card.account;
}

/** The card's latest payments, newest first. */
export function latestPayments(
  card: Pick<IssuedCard, "ruleId" | "account">,
  entries: readonly ActivityEntry[],
  n = 3,
): ActivityEntry[] {
  return entries
    .filter((e) => paidBy(card, e))
    .sort((a, b) => b.ledger - a.ledger)
    .slice(0, n);
}

export type Payee = { address: string; name: string | null; total: bigint; count: number };

/** Who the cards paid, most money first. Moves between the owner's own accounts are left out. */
export function topPayees(entries: readonly ActivityEntry[], n = 5): Payee[] {
  const by = new Map<string, Payee>();
  for (const e of entries) {
    if (e.direction !== "out" || !e.card || e.internal) continue;
    const row = by.get(e.counterparty) ?? {
      address: e.counterparty,
      name: e.counterpartyName,
      total: 0n,
      count: 0,
    };
    row.total += BigInt(e.amount);
    row.count += 1;
    by.set(e.counterparty, row);
  }
  return [...by.values()]
    .sort((a, b) => (a.total === b.total ? b.count - a.count : a.total > b.total ? -1 : 1))
    .slice(0, n);
}

/** The card a search names: an exact name first, then the first that contains the text. */
export function findCard<T extends Pick<IssuedCard, "name">>(
  cards: readonly T[],
  query: string,
): T | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  return (
    cards.find((c) => c.name.toLowerCase() === q) ??
    cards.find((c) => c.name.toLowerCase().includes(q)) ??
    null
  );
}
