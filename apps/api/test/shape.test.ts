import { describe, expect, test } from "bun:test";
import {
  activity,
  cardChange,
  cardPolicyOf,
  cardView,
  isCardRule,
  type NativeCard,
  type NativeRule,
} from "../src/shape";

const TOKEN = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
const POLICY = "CAUCTYBOXI7CUA23KH7RPIEXLTJW65URTWNHAH6L7O7ZA4CNDUKVKNWR";
const ME = "CCW4CNCRINTSNHWI7AI6NH525Q3GNCHJEGJPBZ2KUCBSZDGHSNJV5HY6";
const SHOP = "CCLYAHXFUHH2FQGZDZKHZDRX7G2DZ2R2C7G6L2BXLZR2GJS76OHIZMOW";

const key = new Uint8Array(32).fill(1);
const rule: NativeRule = {
  id: 2,
  name: "Mom",
  context_type: ["CallContract", TOKEN],
  signers: [["External", "CV", key]],
  policies: [POLICY],
};
const card = (spent: bigint, windowStart: number, periodSecs = 100): NativeCard => ({
  params: {
    token: TOKEN,
    card_signer: ["External", "CV", key],
    approvers: [],
    per_tx_limit: 0n,
    period_limit: 50n,
    period_secs: BigInt(periodSecs),
    approval_above: 0n,
    merchants: [],
    categories: ["food"],
  },
  spent,
  window_start: BigInt(windowStart),
  frozen: false,
});

describe("cardView", () => {
  test("amounts are decimal strings, the key is hex", () => {
    const v = cardView(rule, card(20n, 1000), 30n, 1050);
    expect(v.spent).toBe("20");
    expect(v.available).toBe("30");
    expect(v.limits.period).toBe("50");
    expect(v.cardKey).toBe("01".repeat(32));
    expect(v.resetsAt).toBe(1100);
  });
  test("a window that has ended shows nothing spent in the new one", () => {
    const v = cardView(rule, card(20n, 1000), 50n, 1100);
    expect(v.spent).toBe("0");
    expect(v.resetsAt).toBeNull();
  });
  test("a budget that never refills has no reset", () => {
    expect(cardView(rule, card(20n, 1000, 0), 30n, 99_999).resetsAt).toBeNull();
  });
});

describe("isCardRule", () => {
  test("token scope and the policy, both", () => {
    expect(isCardRule(rule, TOKEN, [POLICY])).toBe(true);
    expect(isCardRule({ ...rule, policies: [] }, TOKEN, [POLICY])).toBe(false);
    // Default with the card policy is a card that may pay through merchant_pay; without it, the owner.
    expect(isCardRule({ ...rule, context_type: ["Default"] }, TOKEN, [POLICY])).toBe(true);
    expect(isCardRule({ ...rule, context_type: ["Default"], policies: [] }, TOKEN, [POLICY])).toBe(
      false,
    );
    // A card issued under the previous policy is still a card.
    expect(cardPolicyOf(rule, TOKEN, ["COTHER", POLICY])).toBe(POLICY);
    expect(isCardRule({ ...rule, context_type: ["CallContract", SHOP] }, TOKEN, [POLICY])).toBe(
      false,
    );
  });
});

describe("activity", () => {
  const t = (id: string, ledger: number, from: string, to: string, tx: string) => ({
    id,
    txHash: tx,
    ledger,
    at: "2026-12-23T00:00:00Z",
    from,
    to,
    amount: 5n,
  });
  test("newest first, direction from this account's side, card joined on the tx", () => {
    const items = activity(
      ME,
      [t("a", 10, SHOP, ME, "tx1"), t("b", 12, ME, SHOP, "tx2"), t("c", 11, ME, SHOP, "tx3")],
      [{ txHash: "tx2", ruleId: 2 }],
      new Map([[2, "Mom"]]),
      new Map([[SHOP, "Green Cross Pharmacy"]]),
    );
    expect(items.map((i) => i.id)).toEqual(["b", "c", "a"]);
    expect(items[0]).toMatchObject({
      direction: "out",
      card: { ruleId: 2, name: "Mom" },
      counterpartyName: "Green Cross Pharmacy",
    });
    expect(items[1]?.card).toBeNull(); // paid by the owner, not a card
    expect(items[2]).toMatchObject({ direction: "in", card: null, amount: "5" });
  });
  test("a payment through merchant_pay names the merchant, not merchant_pay", () => {
    const VIA = "CDD4O5C42BR4WA3EO6OQHHOTVQZT45PSLF2GPMEE2EFJ4D7YMKT27A4X";
    const items = activity(
      ME,
      [t("a", 10, ME, VIA, "tx1"), t("b", 11, ME, VIA, "tx2")],
      [{ txHash: "tx1", ruleId: 2 }],
      new Map([[2, "Bali"]]),
      new Map([[SHOP, "Harbor Coffee"]]),
      [{ txHash: "tx1", merchant: SHOP }],
    );
    expect(items[1]).toMatchObject({ counterparty: SHOP, counterpartyName: "Harbor Coffee" });
    // Not routed: left as it is, so the join cannot borrow another transaction's merchant.
    expect(items[0]?.counterparty).toBe(VIA);
  });

  test("a transfer that does not touch this account is left out", () => {
    expect(activity(ME, [t("x", 1, SHOP, SHOP, "tx")], [], new Map(), new Map())).toEqual([]);
  });
});

describe("card changes", () => {
  const meta = { id: "e", txHash: "tx", ledger: 5, at: "2026-12-24T00:00:00Z" };
  test("each policy event becomes one change, freeze and unfreeze told apart", () => {
    expect(cardChange("card_frozen", 2, { frozen: true }, meta)?.kind).toBe("frozen");
    expect(cardChange("card_frozen", 2, { frozen: false }, meta)?.kind).toBe("unfrozen");
    expect(cardChange("card_issued", 2, {}, meta)).toMatchObject({ kind: "issued", ruleId: 2 });
    expect(cardChange("card_removed", 2, {}, meta)?.kind).toBe("removed");
    expect(cardChange("card_spent", 2, {}, meta)).toBeNull();
  });
  test("a limits change carries the new amounts as strings", () => {
    const c = cardChange(
      "card_limits_set",
      3,
      { per_tx_limit: 0n, period_limit: 50_000_000n, period_secs: 604_800n, approval_above: 0n },
      meta,
    );
    expect(c?.limits).toEqual({
      perTx: "0",
      period: "50000000",
      periodSecs: 604_800,
      approvalAbove: "0",
    });
  });
});
