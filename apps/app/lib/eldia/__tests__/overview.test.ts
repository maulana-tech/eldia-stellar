import type { ActivityEntry } from "../api";
import { cardStatus, findCard, latestPayments, topPayees } from "../overview";

const entry = (over: Partial<ActivityEntry>): ActivityEntry => ({
  id: String(Math.random()),
  direction: "out",
  amount: "10000000",
  counterparty: "GSHOP",
  counterpartyName: "Green Cross Pharmacy",
  txHash: "h",
  ledger: 1,
  at: "2026-12-24T00:00:00Z",
  card: { ruleId: 1, name: "Mom" },
  ...over,
});

describe("a card's status", () => {
  test("frozen wins, then nothing left, otherwise active", () => {
    expect(cardStatus({ frozen: true, available: "10", pocket: null })).toBe("frozen");
    expect(cardStatus({ frozen: false, available: "0", pocket: null })).toBe("used up");
    expect(cardStatus({ frozen: false, available: "10", pocket: null })).toBe("active");
    // A pocket card with limit left but an empty pocket cannot pay.
    const empty = { balance: { units: "0", usdc: "0.00" } };
    expect(cardStatus({ frozen: false, available: "10", pocket: empty })).toBe("used up");
  });
});

describe("a card's latest payments", () => {
  test("only its own, newest first, and not the same rule id in a pocket", () => {
    const entries = [
      entry({ ledger: 5, card: { ruleId: 1, name: "Mom", account: "CMAIN" } }),
      entry({ ledger: 9, card: { ruleId: 1, name: "Alex", account: "CPOCKET" } }),
      entry({ ledger: 7, card: { ruleId: 1, name: "Mom", account: "CMAIN" } }),
      entry({ ledger: 8, card: { ruleId: 2, name: "Bali", account: "CMAIN" } }),
      entry({ ledger: 6, direction: "in", card: null }),
    ];
    const got = latestPayments({ ruleId: 1, account: "CMAIN" }, entries);
    expect(got.map((e) => e.ledger)).toEqual([7, 5]);
    expect(latestPayments({ ruleId: 1, account: "CPOCKET" }, entries).map((e) => e.ledger)).toEqual(
      [9],
    );
  });
});

describe("who the cards paid", () => {
  test("summed per payee, largest first, owner's own moves left out", () => {
    const rows = topPayees([
      entry({ counterparty: "GA", counterpartyName: "A", amount: "10" }),
      entry({ counterparty: "GB", counterpartyName: "B", amount: "30" }),
      entry({ counterparty: "GA", counterpartyName: "A", amount: "25" }),
      entry({ counterparty: "CPOCKET", amount: "999", internal: true }),
      entry({ counterparty: "GC", amount: "999", card: null }),
    ]);
    expect(rows.map((r) => [r.address, r.total, r.count])).toEqual([
      ["GA", 35n, 2],
      ["GB", 30n, 1],
    ]);
  });
});

describe("finding a card by name", () => {
  const cards = [{ name: "Mom" }, { name: "Mom flat" }, { name: "Bali trip" }];
  test("exact name first, then contains, ignoring case", () => {
    expect(findCard(cards, "mom")?.name).toBe("Mom");
    expect(findCard(cards, "BALI")?.name).toBe("Bali trip");
    expect(findCard(cards, "  flat ")?.name).toBe("Mom flat");
    expect(findCard(cards, "nope")).toBeNull();
    expect(findCard(cards, "  ")).toBeNull();
  });
});
