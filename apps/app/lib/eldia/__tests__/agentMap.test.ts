import { MERCHANTS } from "@eldia/stellar";
import { expect, test } from "vitest";
import { agentId, agentMap } from "../agentMap";
import type { ActivityEntry, IssuedCard, Merchant, Notice } from "../api";

const merchants = [...MERCHANTS] as Merchant[];
const api = merchants.find((m) => m.category === "software")?.address ?? "";
const pharmacy = merchants.find((m) => m.category === "health")?.address ?? "";
const NOW = Date.parse("2026-12-24T12:00:00.000Z");
const MAIN = `C${"M".repeat(55)}`;
const POCKET = `C${"P".repeat(55)}`;

const card = (ruleId: number, over: Partial<IssuedCard> = {}): IssuedCard =>
  ({
    ruleId,
    name: `Card ${ruleId}`,
    frozen: false,
    validUntilLedger: null,
    cardKey: "",
    approvers: [],
    limits: { perTx: "0", period: "50000000", periodSecs: 86_400, approvalAbove: "0" },
    merchants: [api],
    categories: [],
    spent: "0",
    available: "50000000",
    resetsAt: null,
    number: `00000000000${ruleId}`,
    ...over,
  }) as IssuedCard;

let n = 0;
const pay = (ruleId: number, amount: string, at: string, account?: string) =>
  ({
    id: `e${n++}`,
    direction: "out",
    amount,
    counterparty: api,
    counterpartyName: "Data API",
    txHash: `h${n}`,
    ledger: n,
    at,
    card: { ruleId, name: null, ...(account ? { account } : {}) },
  }) as ActivityEntry;

const refusal = (ruleId: number, at: number): Notice => ({
  id: `n${n++}`,
  at,
  kind: "refused",
  ruleId,
  title: "Refused: over the daily limit",
  body: "",
  txHash: null,
});

test("two agent cards with the same rule id, one in a pocket, stay two cards", () => {
  const main = card(2, { name: "Research agent", account: MAIN });
  const pocketed = card(2, { name: "Scraper", account: POCKET });
  const person = card(3, { name: "Mother", merchants: [pharmacy], account: MAIN });
  const m = agentMap({
    account: MAIN,
    balance: 100n,
    pockets: [
      { address: POCKET, balance: 5n },
      { address: `C${"E".repeat(55)}`, balance: 0n },
    ],
    cards: [main, pocketed, person],
    merchants,
    entries: [
      pay(2, "10000000", "2026-12-24T09:00:00.000Z", MAIN),
      pay(2, "20000000", "2026-12-24T10:00:00.000Z", POCKET),
    ],
    notices: [refusal(2, NOW - 1000)],
    now: NOW,
  });

  expect(m.agents.map((a) => a.id)).toEqual([agentId(MAIN, 2), agentId(POCKET, 2)]);
  const [a, b] = m.agents;
  expect(a?.today).toBe(10_000_000n);
  expect(b?.today).toBe(20_000_000n);
  // The refusal names rule 2 and no account: it is the main account's card, not the pocket's.
  expect(a?.refused).toBe(1);
  expect(b?.refused).toBe(0);
  expect(a?.events.map((e) => e.kind)).toEqual(["refused", "paid"]);
  expect(b?.events.map((e) => e.kind)).toEqual(["paid"]);

  // The account, and only the pocket that holds an agent card.
  expect(m.sources.map((s) => s.kind)).toEqual(["account", "pocket"]);
  expect(m.sources[1]?.address).toBe(POCKET);

  // One service, paid by both cards this week.
  // The card's service, linked, then the relayer's other paid APIs, drawn but open to no card here.
  expect(m.services.map((s) => [s.name, s.open, s.price])).toEqual([
    ["Data API", true, 5_000_000n],
    ["Ledger API", false, 1_000_000n],
    ["Account API", false, 10_000_000n],
  ]);
  expect(m.services[0]?.paidThisWeek).toBe(30_000_000n);
});

test("a person's card is not on the map, and a frozen agent reads frozen", () => {
  const m = agentMap({
    account: MAIN,
    balance: null,
    pockets: [],
    cards: [card(1, { frozen: true }), card(4, { merchants: [pharmacy] })],
    merchants,
    entries: [],
    notices: [],
    now: NOW,
  });
  expect(m.agents).toHaveLength(1);
  expect(m.agents[0]?.status).toBe("frozen");
  expect(m.agents[0]?.home).toBe(MAIN);
  expect(m.agents[0]?.events).toEqual([]);
});

test("a payment older than a week is not counted as this week's", () => {
  const m = agentMap({
    account: MAIN,
    balance: 0n,
    pockets: [],
    cards: [card(1)],
    merchants,
    entries: [
      pay(1, "10000000", "2026-12-10T09:00:00.000Z"),
      pay(1, "5000000", "2026-12-24T09:00:00.000Z"),
    ],
    notices: [],
    now: NOW,
  });
  expect(m.services[0]?.paidThisWeek).toBe(5_000_000n);
});
