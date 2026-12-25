import { MERCHANTS } from "@eldia/stellar";
import { describe, expect, test } from "vitest";
import { agentDaily, agentReport, isAgentCard } from "../agents";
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

describe("what agents spent per day", () => {
  // Two agents with the same rule id, one in the main account and one in a pocket: a series
  // matched on the rule id alone would count each card's payments twice.
  const MAIN = "CMAIN";
  const POCKET = "CPOCKET";
  const cards = [
    card(1, {
      account: MAIN,
      merchants: [api],
      limits: { perTx: "0", period: "20000000", periodSecs: 86_400, approvalAbove: "0" },
    }),
    card(1, {
      account: POCKET,
      name: "Pocket agent",
      categories: ["software"],
      limits: { perTx: "0", period: "50000000", periodSecs: 86_400, approvalAbove: "0" },
    }),
    card(2, { account: MAIN, categories: ["health"] }),
  ];
  const at = (account: string, ruleId: number, amount: string, when: string) => ({
    ...pay(ruleId, api, amount, when),
    card: { ruleId, name: null, account },
  });
  const entries = [
    at(MAIN, 1, "5000000", "2026-12-24T09:00:00.000Z"),
    at(MAIN, 1, "1000000", "2026-12-22T09:00:00.000Z"),
    at(POCKET, 1, "3000000", "2026-12-24T10:00:00.000Z"),
    // Outside the seven days, and a person's card: neither is on the chart.
    at(POCKET, 1, "9000000", "2026-12-10T09:00:00.000Z"),
    at(MAIN, 2, "7000000", "2026-12-24T09:00:00.000Z"),
  ];

  test("one series per agent card, its account and rule together", () => {
    const d = agentDaily(cards, merchants, entries, NOW, 7);
    expect(d.days).toHaveLength(7);
    expect(d.days[6]).toBe("2026-12-24");
    expect(d.series.map((s) => [s.key, s.total])).toEqual([
      ["CMAIN.1", 6_000_000n],
      ["CPOCKET.1", 3_000_000n],
    ]);
    expect(d.totals[6]).toBe(8_000_000n);
    expect(d.totals[4]).toBe(1_000_000n);
    expect(d.peak).toBe(8_000_000n);
    expect(d.dailyLimit).toBe(70_000_000n);
  });

  test("a longer span reaches the older payment", () => {
    const d = agentDaily(cards, merchants, entries, NOW, 30);
    expect(d.days).toHaveLength(30);
    expect(d.series[1].total).toBe(12_000_000n);
  });
});
