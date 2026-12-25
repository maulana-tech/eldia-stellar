import { formatUsdc } from "@eldia/stellar";
import type { ActivityEntry } from "./eldia/api";

const cell = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);

/**
 * The activity as CSV, for an accountant or a spreadsheet. Amounts are signed decimals with all
 * seven places, beside their asset (USDC or EURC), so a column sum per asset is exact; the hash is there so every row can be checked on
 * the explorer.
 */
export function activityCsv(items: readonly ActivityEntry[]): string {
  const head = [
    "time",
    "direction",
    "amount",
    "asset",
    "counterparty",
    "counterparty_name",
    "card",
    "tx",
  ];
  const rows = items.map((e) => [
    e.at,
    e.direction,
    `${e.direction === "out" ? "-" : ""}${formatUsdc(BigInt(e.amount), 7)}`,
    e.asset ?? "USDC",
    e.counterparty,
    e.counterpartyName ?? "",
    e.card ? (e.card.name ?? `card ${e.card.ruleId}`) : "",
    e.txHash,
  ]);
  return `${[head, ...rows].map((r) => r.map(cell).join(",")).join("\n")}\n`;
}
