import { formatUsdc } from "@eldia/stellar";
import type { CardChange, IssuedCard } from "./api";

/**
 * A card's rules as sentences. Pure, so the wording is tested rather than eyeballed.
 *
 * Every line comes from the policy's own parameters as `apps/api` read them, so what the screen
 * says a card can do is what the network will enforce.
 */

export const PERIODS: { label: string; secs: number }[] = [
  { label: "a day", secs: 86_400 },
  { label: "a week", secs: 604_800 },
  { label: "a month", secs: 2_592_000 },
];

export function periodLabel(secs: number): string {
  if (secs === 0) return "in total";
  return PERIODS.find((p) => p.secs === secs)?.label ?? `every ${Math.round(secs / 3600)} hours`;
}

/**
 * When a card's budget is whole again, as the policy reports it: "Refills 26 Dec, 14:00". Undefined
 * when it never refills, or when nothing has been spent in the current window. A subscription's
 * next charge is allowed from this moment, and not before.
 */
export function refillsLabel(resetsAt: number | null): string | undefined {
  if (resetsAt === null) return undefined;
  const at = new Date(resetsAt * 1000).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
  return `Refills ${at}`;
}

const usdc = (units: string) => `${formatUsdc(BigInt(units))} USDC`;

export function ruleLines(
  card: IssuedCard,
  names: { merchant: (address: string) => string; category: (c: string) => string },
): string[] {
  const lines = [`Up to ${usdc(card.limits.period)} ${periodLabel(card.limits.periodSecs)}`];
  if (BigInt(card.limits.perTx) > 0n) lines.push(`At most ${usdc(card.limits.perTx)} a payment`);
  if (BigInt(card.limits.approvalAbove) > 0n) {
    lines.push(`Payments over ${usdc(card.limits.approvalAbove)} need your approval`);
  }
  const places = [...card.categories.map(names.category), ...card.merchants.map(names.merchant)];
  lines.push(places.length === 0 ? "Pays anywhere" : `Only at ${places.join(", ")}`);
  return lines;
}

/** Spent as a share of the period limit, 0 to 1, for the bar. */
export function spentShare(card: IssuedCard): number {
  const limit = BigInt(card.limits.period);
  if (limit <= 0n) return 0;
  const spent = BigInt(card.spent);
  return Math.min(1, Number((spent * 1000n) / limit) / 1000);
}

/** One line for a change the owner made to a card, in the card's history. */
export function changeLine(c: CardChange): string {
  switch (c.kind) {
    case "issued":
      return "Issued";
    case "frozen":
      return "Frozen";
    case "unfrozen":
      return "Unfrozen";
    case "removed":
      return "Removed";
    case "limits": {
      const l = c.limits;
      if (!l) return "Limits changed";
      const parts = [
        `Limit set to ${formatUsdc(BigInt(l.period))} USDC ${periodLabel(l.periodSecs)}`,
      ];
      if (BigInt(l.perTx) > 0n) parts.push(`at most ${formatUsdc(BigInt(l.perTx))} at once`);
      if (BigInt(l.approvalAbove) > 0n)
        parts.push(`approval above ${formatUsdc(BigInt(l.approvalAbove))}`);
      return parts.join(", ");
    }
  }
}
