import { CARD_ERRORS, MERCHANTS } from "@eldia/stellar";
import { raised } from "../../../components/cards/TopUp";
import { CATEGORY_LABEL } from "../../../hooks/useMerchants";
import { cardLink, parseCardLink } from "../../device";
import { otherHoldings } from "../amount";
import { type CardChange, CONTRACTS, type IssuedCard } from "../api";
import { issuedRuleId, merchantPayCall, paymentCall, refusalText, settlesIn } from "../cards";
import { changeLine, PERIODS, ruleLines, spentShare } from "../rules";
import { draftProblem, EXPIRY_CHOICES, TEMPLATES, toUnits } from "../templates";

const card = (over: Partial<IssuedCard> = {}): IssuedCard => ({
  ruleId: 1,
  name: "Ibu",
  frozen: false,
  validUntilLedger: null,
  cardKey: "00",
  approvers: [],
  limits: { perTx: "0", period: "500000000", periodSecs: 604_800, approvalAbove: "0" },
  merchants: [],
  categories: ["health", "food"],
  spent: "125000000",
  available: "375000000",
  resetsAt: null,
  number: "•••• •••• •••• 0109",
  ...over,
});
const names = {
  merchant: (a: string) => `m:${a.slice(0, 2)}`,
  category: (c: string) => c.toUpperCase(),
};

describe("rule wording", () => {
  test("a limit, and where", () => {
    expect(ruleLines(card(), names)).toEqual(["Up to 50.00 USDC a week", "Only at HEALTH, FOOD"]);
  });
  test("every optional rule says itself, and nothing chosen means anywhere", () => {
    const lines = ruleLines(
      card({
        categories: [],
        limits: { perTx: "10000000", period: "50000000", periodSecs: 0, approvalAbove: "20000000" },
      }),
      names,
    );
    expect(lines).toEqual([
      "Up to 5.00 USDC in total",
      "At most 1.00 USDC a payment",
      "Payments over 2.00 USDC need your approval",
      "Pays anywhere",
    ]);
  });
  test("the bar", () => {
    expect(spentShare(card())).toBe(0.25);
    expect(spentShare(card({ spent: "900000000" }))).toBe(1);
  });
});

describe("refusals", () => {
  // The errors a card payment can actually be refused with. Each needs words a cardholder reads,
  // not the policy's enum name. Setup errors (NotInstalled, InvalidParams...) only reach the owner.
  const PAYMENT_ERRORS = [
    "Frozen",
    "NotAllowed",
    "InvalidAmount",
    "CardSignerMissing",
    "PerTxLimitExceeded",
    "PeriodLimitExceeded",
    "ApprovalRequired",
    "DestinationNotAllowed",
  ];
  test("every payment error is a real CardError, and each has its own sentence", () => {
    const known = Object.values(CARD_ERRORS);
    const texts = new Set<string>();
    for (const code of PAYMENT_ERRORS) {
      expect(known).toContain(code);
      const t = refusalText({ source: "card_policy", code, detail: code });
      expect(t).not.toMatch(/refused it/);
      texts.add(t);
    }
    expect(texts.size).toBe(PAYMENT_ERRORS.length);
  });
  test("anything else still says what the network said", () => {
    expect(refusalText({ source: "host", code: "x", detail: "Error(Budget, #1)" })).toContain(
      "Error(Budget",
    );
  });
  test("the rule id comes back as a string and is read as a number", () => {
    expect(issuedRuleId({ id: "3" })).toBe(3);
    expect(issuedRuleId({ id: "0" })).toBeNull(); // rule 0 is the owner, never a card
    expect(issuedRuleId(null)).toBeNull();
  });
});

describe("card links", () => {
  const held = {
    account: "CCW4CNCRINTSNHWI7AI6NH525Q3GNCHJEGJPBZ2KUCBSZDGHSNJV5HY6",
    ruleId: 4,
    seed: "ab".repeat(32),
    name: "Ibu & Bapak",
  };
  test("round trip, the key only ever in the fragment", () => {
    const link = cardLink("https://eldia.app", held);
    const url = new URL(link);
    expect(url.pathname).toBe("/hold");
    expect(url.search).toBe("");
    expect(url.hash).toContain(held.seed);
    expect(parseCardLink(url.hash)).toEqual(held);
  });
  test("a malformed fragment is not a card", () => {
    expect(parseCardLink("#nope")).toBeNull();
    expect(parseCardLink(`#${held.account}.4.abc.Ibu`)).toBeNull();
  });
});

describe("new card form", () => {
  test("every template can be issued as it comes, except the blank one", () => {
    for (const t of TEMPLATES) {
      expect(draftProblem(t.draft) === null, t.id).toBe(t.id !== "custom");
    }
  });
  test("every template's period and expiry is a button on the form, so none opens blank", () => {
    const periods = [0, ...PERIODS.map((p) => p.secs)];
    for (const t of TEMPLATES) {
      expect(periods, t.id).toContain(t.draft.periodSecs);
      expect(EXPIRY_CHOICES as readonly number[], t.id).toContain(t.draft.expiresInDays);
      for (const c of t.draft.categories) expect(CATEGORY_LABEL, t.id).toHaveProperty(c);
    }
  });
  test("the agent template points at a registered merchant", () => {
    const agent = TEMPLATES.find((t) => t.id === "agent");
    expect(agent?.draft.merchants.every((m) => MERCHANTS.some((x) => x.address === m))).toBe(true);
    expect(agent?.draft.merchants.length).toBe(1);
  });
  test("amounts are exact and refuse what they cannot hold", () => {
    expect(toUnits("1.5")).toBe(15_000_000n);
    expect(toUnits("0.00000001")).toBe(0n);
    expect(toUnits("abc")).toBe(0n);
  });
  test("one payment over the whole limit is caught before signing", () => {
    const family = TEMPLATES.find((t) => t.id === "family");
    if (!family) throw new Error("no family template");
    const d = { ...family.draft, limit: "10", perTx: "20" };
    expect(draftProblem(d)).toMatch(/whole limit/);
  });
});

describe("paying a shop in its own currency", () => {
  const xlmShop = MERCHANTS.find((m) => m.settles === "xlm");
  const usdcShop = MERCHANTS.find((m) => m.settles === "usdc");

  test("the registry list has both kinds", () => {
    expect(xlmShop).toBeDefined();
    expect(usdcShop).toBeDefined();
  });

  test("a USDC shop is a plain transfer, with no price to read", async () => {
    const c = await paymentCall(CONTRACTS.card_policy, usdcShop?.address ?? "", 5n);
    expect(c).toMatchObject({ contract: CONTRACTS.usdc_sac, fn: "transfer" });
  });

  test("an XLM shop goes through merchant_pay with the payer first", () => {
    const c = merchantPayCall(CONTRACTS.card_policy, xlmShop?.address ?? "", 5n, 9n, 1_000);
    expect(c.contract).toBe(CONTRACTS.merchant_pay);
    expect(c.fn).toBe("pay");
    expect(c.args).toHaveLength(5);
    expect(settlesIn(xlmShop?.address ?? "")).toBe("xlm");
    expect(settlesIn("CSOMEONE")).toBe("usdc");
  });
});

describe("a card's changes", () => {
  const c = (over: Partial<CardChange>): CardChange => ({
    id: "e",
    ruleId: 1,
    kind: "issued",
    txHash: "tx",
    ledger: 1,
    at: "2026-12-24T00:00:00Z",
    ...over,
  });
  test("each kind reads as a short line", () => {
    expect(changeLine(c({ kind: "frozen" }))).toBe("Frozen");
    expect(changeLine(c({ kind: "unfrozen" }))).toBe("Unfrozen");
    expect(changeLine(c({ kind: "issued" }))).toBe("Issued");
  });
  test("a limits change says the new amounts", () => {
    const line = changeLine(
      c({
        kind: "limits",
        limits: { perTx: "20000000", period: "50000000", periodSecs: 0, approvalAbove: "0" },
      }),
    );
    expect(line).toBe("Limit set to 5.00 USDC in total, at most 2.00 at once");
  });
});

describe("adding to a card's limit", () => {
  test("only the limit moves, by whole USDC", () => {
    const c = card({
      limits: {
        perTx: "20000000",
        period: "50000000",
        periodSecs: 604_800,
        approvalAbove: "30000000",
      },
    });
    expect(raised(c, 25n)).toEqual({
      perTx: 20_000_000n,
      period: 300_000_000n,
      periodSecs: 604_800,
      approvalAbove: 30_000_000n,
    });
  });
});

describe("what else the account holds", () => {
  test("XLM, EURC, both, or nothing at all", () => {
    expect(otherHoldings({ xlm: { units: "44300000" } })).toBe("And 4.43 XLM");
    expect(otherHoldings({ eurc: { units: "20000000" } })).toBe("And 2.00 EURC");
    expect(otherHoldings({ xlm: { units: "10000000" }, eurc: { units: "20000000" } })).toBe(
      "And 1.00 XLM and 2.00 EURC",
    );
    expect(otherHoldings({ xlm: { units: "0" }, eurc: { units: "0" } })).toBeNull();
    expect(otherHoldings(null)).toBeNull();
  });
});

describe("what a card can spend", () => {
  test("a pocket card is held to its own balance, a main-account card to its limit", async () => {
    const { spendable } = await import("../api");
    const pocket = { balance: { units: "30000000", usdc: "3.00" } };
    expect(spendable({ available: "480000000", pocket })).toBe(30_000_000n);
    expect(spendable({ available: "10000000", pocket })).toBe(10_000_000n);
    expect(spendable({ available: "480000000", pocket: null })).toBe(480_000_000n);
  });
});

test("a card says when its budget refills, and says nothing when it never does", async () => {
  const { refillsLabel } = await import("../rules");
  expect(refillsLabel(null)).toBeUndefined();
  // 2026-12-26 14:00 in the browser's own zone: built from local parts so the test holds anywhere.
  const at = new Date(2026, 11, 26, 14, 0).getTime() / 1000;
  expect(refillsLabel(at)).toBe("Refills 26 Dec, 14:00");
});
