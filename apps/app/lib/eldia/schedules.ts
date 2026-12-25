import type { CardRules } from "@eldia/stellar";
import type { ScheduleRun } from "./api";
import { refusalText } from "./cards";

/** What a standing order can repeat on, the same periods a card's budget has. */
export const EVERY = ["Day", "Week", "Month"] as const;
export type Every = (typeof EVERY)[number];
export const EVERY_SECS: Record<Every, number> = {
  Day: 86_400,
  Week: 604_800,
  // A card's month is 30 days, as everywhere else in the app.
  Month: 2_592_000,
};

export const everyLabel = (secs: number) =>
  secs === 86_400
    ? "every day"
    : secs === 604_800
      ? "every week"
      : secs === 2_592_000
        ? "every 30 days"
        : `every ${Math.round(secs / 3600)} hours`;

/**
 * The card a standing order is paid with: that recipient alone, the amount as both the most it
 * pays at once and the most in a period, refilling every period, no shops, no approvers, no
 * expiry. The API checks a card says exactly this before it keeps the key.
 */
export function standingOrderRules(
  cardKey: Uint8Array,
  to: string,
  amount: bigint,
  periodSecs: number,
): CardRules {
  return {
    cardKey,
    approvers: [],
    perTxLimit: amount,
    periodLimit: amount,
    periodSecs: BigInt(periodSecs),
    approvalAbove: 0n,
    merchants: [to],
    categories: [],
  };
}

/** One attempt, in words. A refusal reads as the card screen would say it. */
export function runText(run: ScheduleRun): string {
  if (run.ok) return "Paid";
  switch (run.code) {
    case "Frozen":
      return "Not paid: the card is frozen. It pays once you unfreeze it.";
    case "CardRemoved":
      return "Ended: the card was removed.";
    case "NoKey":
      return "Ended.";
    case "Unreadable":
      return "Not tried: the network could not be read. It tries again in a minute.";
    case "PeriodLimitExceeded":
      return "Already paid this period.";
    case null:
      return "Not paid.";
    default:
      return run.code.startsWith("#") || /^[A-Z][A-Za-z]+$/.test(run.code)
        ? `Not paid: ${refusalText({ source: "contract", code: run.code, detail: run.code })} It tries again in an hour.`
        : "Not sent: the network did not answer. It tries again in a minute.";
  }
}
