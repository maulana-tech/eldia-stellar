import { describe, expect, test } from "vitest";
import type { ActivityEntry } from "../eldia/api";
import { activityCsv } from "../report";

const entry = (over: Partial<ActivityEntry>): ActivityEntry => ({
  id: "1",
  direction: "out",
  amount: "25000000",
  counterparty: "CSHOP",
  counterpartyName: 'Corner, "Big" Grocery',
  txHash: "abc",
  ledger: 1,
  at: "2026-12-24T10:00:00.000Z",
  card: { ruleId: 2, name: "Mom" },
  ...over,
});

describe("activity CSV", () => {
  test("signs what went out, keeps seven places, and quotes a name with a comma or quote", () => {
    const csv = activityCsv([entry({}), entry({ direction: "in", amount: "1", card: null })]);
    const [head, out, inn] = csv.trim().split("\n");
    expect(head).toBe("time,direction,amount,asset,counterparty,counterparty_name,card,tx");
    expect(out).toBe(
      '2026-12-24T10:00:00.000Z,out,-2.5000000,USDC,CSHOP,"Corner, ""Big"" Grocery",Mom,abc',
    );
    expect(inn?.split(",")[2]).toBe("0.0000001");
  });
  test("each row names its asset, so dollars and euros are summed apart", () => {
    const csv = activityCsv([entry({ asset: "EURC", card: null }), entry({})]);
    const [, eur, usd] = csv.trim().split("\n");
    expect(eur?.split(",")[3]).toBe("EURC");
    expect(usd?.split(",")[3]).toBe("USDC");
  });
  test("a card with no name is named by its rule", () => {
    expect(activityCsv([entry({ card: { ruleId: 4, name: null } })])).toContain(",card 4,");
  });
});
