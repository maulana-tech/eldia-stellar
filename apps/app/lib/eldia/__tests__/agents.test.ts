import { MERCHANTS } from "@eldia/stellar";
import { describe, expect, test } from "vitest";
import { agentReport, isAgentCard } from "../agents";
import type { ActivityEntry, IssuedCard, Merchant } from "../api";

const merchants = [...MERCHANTS] as Merchant[];
const api = merchants.find((m) => m.category === "software")?.address ?? "";
const pharmacy = merchants.find((m) => m.category === "health")?.address ?? "";
const NOW = Date.parse("2026-12-24T12:00:00.000Z");

const card = (ruleId: number, over: Partial<IssuedCard>): IssuedCard =>
  ({
    ruleId,
    name: `Card ${ruleId}`,
    frozen: false,
    validUntilLedger: null,
    cardKey: "",
    approvers: [],
    limits: { perTx: "0", period: "100000000", periodSecs: 86_400, approvalAbove: "0" },
    merchants: [],
    categories: [],
    spent: "0",
    available: "100000000",
    resetsAt: null,
    ...over,
  }) as IssuedCard;

let n = 0;
const pay = (ruleId: number, to: string, amount: string, at = "2026-12-24T09:00:00.000Z") =>
  ({
    id: String(n++),
    direction: "out",
    amount,
    counterparty: to,
    counterpartyName: to === api ? "Data API" : "Other",
    txHash: "h",
    ledger: 1,
    at,
    card: { ruleId, name: null },
  }) as ActivityEntry;

describe("which cards are agents", () => {
  test("software only, by category or by merchant list", () => {
    expect(isAgentCard(card(1, { categories: ["software"] }), merchants)).toBe(true);
    expect(isAgentCard(card(2, { merchants: [api] }), merchants)).toBe(true);
    expect(isAgentCard(card(3, { categories: ["software", "food"] }), merchants)).toBe(false);
    expect(isAgentCard(card(4, { merchants: [api, pharmacy] }), merchants)).toBe(false);
    // Any address at all is a person's card, not an agent's.
    expect(isAgentCard(card(5, {}), merchants)).toBe(false);
  });
});

describe("the agents report", () => {
  // Two agents and a person's card, two services, two days: a report that kept one agent or one
  // service would still pass with one of each.
  const cards = [
    card(1, { merchants: [api], available: "40000000" }),
    card(2, { categories: ["software"] }),
    card(3, { categories: ["health"] }),
  ];
  const entries = [
    pay(1, api, "5000000"),
    pay(1, api, "5000000", "2026-12-23T09:00:00.000Z"),
    pay(2, api, "2000000"),
    pay(2, "COTHER", "1000000"),
    pay(3, pharmacy, "90000000"),
  ];
  const r = agentReport(cards, merchants, entries, NOW);

  test("each agent, and only agents", () => {
    expect(r.agents.map((a) => [a.ruleId, a.today, a.week, a.left])).toEqual([
      [1, 5_000_000n, 10_000_000n, 40_000_000n],
      [2, 3_000_000n, 3_000_000n, 100_000_000n],
    ]);
    expect(r.today).toBe(8_000_000n);
    expect(r.week).toBe(13_000_000n);
  });

  test("per service per day, across agents, largest first", () => {
    expect(r.services.map((s) => [s.address, s.total])).toEqual([
      [api, 12_000_000n],
      ["COTHER", 1_000_000n],
    ]);
    const apiDays = r.services[0]?.byDay.map((d) => d.total) ?? [];
    expect(apiDays.slice(-2)).toEqual([5_000_000n, 7_000_000n]);
    expect(r.days).toHaveLength(7);
  });
});
