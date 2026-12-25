import type { ActivityEntry } from "./api";

export type PayeeTotal = { address: string; name: string | null; total: bigint; count: number };
export type DayTotal = { day: string; total: bigint };

const DAY_MS = 86_400_000;
/** A UTC calendar day, so the same payment lands on the same day for every viewer. */
const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/**
 * What one card paid, read from the account's activity: per payee, largest first, and per day for
 * the last seven days, oldest first, with the empty days kept so a quiet day reads as zero rather
 * than vanishing from the chart. Only payments the card policy attributed to this card count.
 */
export function cardSpending(
  entries: readonly ActivityEntry[],
  ruleId: number,
  now: number,
  /** The account the card is in, when it is a pocket's: rule ids repeat across accounts. */
  account?: string,
): { byPayee: PayeeTotal[]; byDay: DayTotal[]; total: bigint } {
  const mine = entries.filter(
    (e) =>
      e.direction === "out" &&
      e.card?.ruleId === ruleId &&
      (account === undefined || e.card.account === undefined || e.card.account === account),
  );
  const payees = new Map<string, PayeeTotal>();
  const days = new Map<string, bigint>();
  for (let i = 6; i >= 0; i--) days.set(dayOf(now - i * DAY_MS), 0n);
  let total = 0n;
  for (const e of mine) {
    const amount = BigInt(e.amount);
    total += amount;
    const p = payees.get(e.counterparty) ?? {
      address: e.counterparty,
      name: e.counterpartyName,
      total: 0n,
      count: 0,
    };
    p.total += amount;
    p.count += 1;
    payees.set(e.counterparty, p);
    const day = dayOf(Date.parse(e.at));
    if (days.has(day)) days.set(day, (days.get(day) ?? 0n) + amount);
  }
  return {
    byPayee: [...payees.values()].sort((a, b) =>
      a.total === b.total ? 0 : a.total > b.total ? -1 : 1,
    ),
    byDay: [...days.entries()].map(([day, t]) => ({ day, total: t })),
    total,
  };
}

/**
 * Money in and out over the activity window, and what came in today (UTC), for the figures over a
 * shop's screen and a report. Every entry counts, so several cards and several payers all add up.
 */
export function flowSummary(
  entries: readonly ActivityEntry[],
  now: number,
): { inToday: bigint; inWeek: bigint; outWeek: bigint; paymentsIn: number } {
  const today = dayOf(now);
  const weekAgo = now - 7 * DAY_MS;
  let inToday = 0n;
  let inWeek = 0n;
  let outWeek = 0n;
  let paymentsIn = 0;
  for (const e of entries) {
    const at = Date.parse(e.at);
    // USDC only: a euro amount added to dollars is a wrong figure, not a total.
    // A move into or out of a pocket is neither money in nor money out.
    if (at < weekAgo || (e.asset ?? "USDC") !== "USDC" || e.internal) continue;
    const amount = BigInt(e.amount);
    if (e.direction === "in") {
      inWeek += amount;
      paymentsIn += 1;
      if (dayOf(at) === today) inToday += amount;
    } else outWeek += amount;
  }
  return { inToday, inWeek, outWeek, paymentsIn };
}
