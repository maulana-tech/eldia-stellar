import { describe, expect, test } from "vitest";
import type { ActivityEntry } from "../api";
import { cardSpending, flowSummary } from "../spending";

const NOW = Date.parse("2026-12-24T12:00:00.000Z");
let n = 0;
const pay = (over: Partial<ActivityEntry>): ActivityEntry => ({
  id: String(n++),
  direction: "out",
  amount: "5000000",
  counterparty: "CAPI",
  counterpartyName: "Data API",
  txHash: "h",
  ledger: 1,
  at: "2026-12-24T09:00:00.000Z",
  card: { ruleId: 2, name: "Agent" },
  ...over,
});

describe("one card's spending", () => {
  test("a pocket card's rule id is told apart from the account's same id", () => {
    const s = cardSpending(
      [
        pay({ amount: "10000000", card: { ruleId: 1, name: "Main", account: "CMAIN" } }),
        pay({ amount: "3000000", card: { ruleId: 1, name: "Alex", account: "CPOCKET" } }),
      ],
      1,
      NOW,
      "CPOCKET",
    );
    expect(s.total).toBe(3_000_000n);
  });

  // Several cards on one account and several payees per card: a sum that took the first card or the
  // first payee only would still pass a test with one of each.
  const entries = [
    pay({}),
    pay({ amount: "5000000" }),
    pay({ counterparty: "CSHOP", counterpartyName: "Grocery", amount: "20000000" }),
    pay({ card: { ruleId: 3, name: "Mom" }, amount: "90000000" }),
    pay({ card: null, amount: "70000000" }),
    pay({ direction: "in", amount: "40000000" }),
    pay({ at: "2026-12-21T23:59:00.000Z", amount: "1000000" }),
    pay({ at: "2026-12-01T10:00:00.000Z", amount: "3000000" }),
  ];
  const s = cardSpending(entries, 2, NOW);

  test("counts only this card's payments out, every one of them", () => {
    expect(s.total).toBe(5_000_000n * 2n + 20_000_000n + 1_000_000n + 3_000_000n);
  });
  test("per payee, largest first, with a count", () => {
    expect(s.byPayee.map((p) => [p.address, p.total, p.count])).toEqual([
      ["CSHOP", 20_000_000n, 1],
      ["CAPI", 14_000_000n, 4],
    ]);
  });
  test("seven days, oldest first, quiet days as zero, older payments left out of the chart", () => {
    expect(s.byDay.map((d) => d.day)).toEqual([
      "2026-12-18",
      "2026-12-19",
      "2026-12-20",
      "2026-12-21",
      "2026-12-22",
      "2026-12-23",
      "2026-12-24",
    ]);
    expect(s.byDay.find((d) => d.day === "2026-12-21")?.total).toBe(1_000_000n);
    expect(s.byDay.find((d) => d.day === "2026-12-24")?.total).toBe(30_000_000n);
    expect(s.byDay.find((d) => d.day === "2026-12-22")?.total).toBe(0n);
  });
});

describe("money in and out", () => {
  test("today, the week, and out, from every payer and card", () => {
    const s = flowSummary(
      [
        pay({ direction: "in", amount: "10000000", counterparty: "CA" }),
        pay({ direction: "in", amount: "20000000", counterparty: "CB" }),
        pay({ direction: "in", amount: "5000000", at: "2026-12-20T10:00:00.000Z" }),
        pay({ direction: "in", amount: "99000000", at: "2026-12-01T10:00:00.000Z" }),
        pay({ amount: "3000000" }),
        pay({ amount: "4000000", card: { ruleId: 9, name: null } }),
        // EURC is not added into dollar totals.
        pay({ direction: "in", amount: "77000000", asset: "EURC", counterparty: "CE" }),
        pay({ amount: "66000000", asset: "EURC", card: null }),
        // Into a card's own balance and back: the owner's money moving, not money in or out.
        pay({ amount: "50000000", internal: true, card: null }),
        pay({ direction: "in", amount: "20000000", internal: true }),
      ],
      NOW,
    );
    expect(s).toEqual({
      inToday: 30_000_000n,
      inWeek: 35_000_000n,
      outWeek: 7_000_000n,
      paymentsIn: 3,
    });
  });
});
