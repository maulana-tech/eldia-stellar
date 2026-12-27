import { describe, expect, test } from "bun:test";
import { newKey, toHex } from "@eldia/stellar";
import {
  type Deps,
  openStore,
  orderMismatch,
  parseOrder,
  runOnce,
  type Schedule,
  seal,
  tick,
  unseal,
} from "../src/schedules";
import type { CardView } from "../src/shape";

const TO = "GBZXN7PIRZGNMHGA7MUUUF4GWPY5AYPV6LY4UV2GL6VJGIQRXFDNMADI";
const A = "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM";
const B = "CBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBNKE";
const AMOUNT = 25_000_000n;
const WEEK = 604_800;
const key = newKey();
const cardKey = toHex(key.publicKey);

const card = (over: Partial<CardView> = {}): CardView =>
  ({
    ruleId: 1,
    name: "Rent",
    frozen: false,
    validUntilLedger: null,
    cardKey,
    approvers: [],
    limits: {
      perTx: AMOUNT.toString(),
      period: AMOUNT.toString(),
      periodSecs: WEEK,
      approvalAbove: "0",
    },
    merchants: [TO],
    categories: [],
    spent: "0",
    available: AMOUNT.toString(),
    resetsAt: 1_000_000 + WEEK,
    policy: "CPOLICY",
    ...over,
  }) as CardView;

const order = { cardKey, to: TO, amount: AMOUNT, periodSecs: WEEK };

describe("the card's rule must be the order", () => {
  test("a card that says exactly the order carries it", () => {
    expect(orderMismatch(card(), order)).toBeNull();
  });
  test("anything looser is turned away", () => {
    const cases: [Partial<CardView>, string][] = [
      [{ merchants: [TO, B] }, "recipient"],
      [{ merchants: [] }, "recipient"],
      [{ categories: ["food"] }, "recipient"],
      [{ approvers: ["ab"] }, "approval"],
      [{ limits: { ...card().limits, perTx: "0" } }, "limits"],
      [{ limits: { ...card().limits, period: (AMOUNT * 2n).toString() } }, "limits"],
      [{ limits: { ...card().limits, periodSecs: 86_400 } }, "period"],
      [{ cardKey: "00".repeat(32) }, "key"],
      [{ validUntilLedger: 123 }, "expires"],
    ];
    for (const [over, word] of cases) expect(orderMismatch(card(over), order)).toContain(word);
    expect(orderMismatch(undefined, order)).toContain("no such card");
  });
});

describe("the request body", () => {
  const body = { ruleId: 2, seed: toHex(key.seed), to: TO, amount: "25000000", periodSecs: WEEK };
  test("names the card key the seed makes", () => {
    const p = parseOrder(body, A);
    expect(typeof p).not.toBe("string");
    if (typeof p === "string") return;
    expect(p.account).toBe(A);
    expect(p.order.cardKey).toBe(cardKey);
    expect(p.order.amount).toBe(AMOUNT);
  });
  test("refuses what is not one", () => {
    expect(parseOrder({ ...body, ruleId: 0 }, A)).toContain("ruleId");
    expect(parseOrder({ ...body, amount: "0" }, A)).toContain("amount");
    expect(parseOrder({ ...body, amount: "1.5" }, A)).toContain("amount");
    expect(parseOrder({ ...body, to: "nobody" }, A)).toContain("to");
    expect(parseOrder({ ...body, seed: "ab" }, A)).toContain("seed");
  });
  test("a first day ahead is kept; none means now; a year out or a word is refused", () => {
    const now = 1_800_000_000_000;
    const ahead = parseOrder({ ...body, startsAt: now + 3 * 86_400_000 }, A, now);
    if (typeof ahead === "string") throw new Error(ahead);
    expect(ahead.order.startsAt).toBe(now + 3 * 86_400_000);
    const plain = parseOrder(body, A, now);
    if (typeof plain === "string") throw new Error(plain);
    expect("startsAt" in plain.order).toBe(false);
    expect(parseOrder({ ...body, startsAt: now + 400 * 86_400_000 }, A, now)).toContain("year");
    expect(parseOrder({ ...body, startsAt: "tomorrow" }, A, now)).toContain("startsAt");
  });
});

describe("sealing the card key", () => {
  test("opens to the same seed, and a changed byte does not open", async () => {
    const sealed = await seal(key.seed);
    expect(toHex(await unseal(sealed))).toBe(toHex(key.seed));
    const [iv, ct] = sealed.split(".");
    const flipped = `${iv}.${ct?.slice(0, -2)}${ct?.endsWith("00") ? "01" : "00"}`;
    await expect(unseal(flipped)).rejects.toBeDefined();
  });
});

describe("paying an order", () => {
  const NOW = 1_000_000_000;
  const schedule = (account: string, over: Partial<Schedule> = {}): Schedule => ({
    id: `${account}-1`,
    address: account,
    account,
    ruleId: 1,
    name: "Rent",
    to: TO,
    amount: AMOUNT,
    periodSecs: WEEK,
    nextAt: NOW,
    status: "active",
    createdAt: NOW,
    ...over,
  });
  const setup = async (
    cards: Record<string, CardView | undefined>,
    pay: Deps["pay"],
  ): Promise<{ d: Deps; paid: string[] }> => {
    const store = openStore(":memory:");
    const paid: string[] = [];
    const d: Deps = {
      store,
      now: () => NOW,
      read: async (account) => cards[account],
      pay: async (s, seed) => {
        paid.push(`${s.account}:${toHex(seed) === toHex(key.seed)}`);
        return pay(s, seed);
      },
    };
    for (const account of Object.keys(cards)) {
      store.insert(schedule(account), await seal(key.seed));
    }
    return { d, paid };
  };
  const sent = async () => ({ ok: true as const, hash: "tx", value: null, ledger: 1 });

  test("two accounts with the same rule id: each order is paid once, with its own key", async () => {
    const { d, paid } = await setup({ [A]: card(), [B]: card() }, sent);
    const runs = await tick(d);
    expect(runs.map((r) => [r.scheduleId, r.ok])).toEqual([
      [`${A}-1`, true],
      [`${B}-1`, true],
    ]);
    expect(paid.sort()).toEqual([`${A}:true`, `${B}:true`]);
    // The next attempt is the card's refill, read back, not now plus a week by our clock.
    expect(d.store.get(`${A}-1`)?.schedule.nextAt).toBe((1_000_000 + WEEK) * 1000 + 15_000);
    // Nothing is due any more.
    expect(await tick(d)).toEqual([]);
  });

  test("a removed card ends the order and wipes its key", async () => {
    const { d, paid } = await setup({ [A]: undefined }, sent);
    const r = await runOnce(schedule(A), d.store.get(`${A}-1`)?.sealed ?? null, d);
    expect(r.code).toBe("CardRemoved");
    expect(paid).toEqual([]);
    expect(d.store.get(`${A}-1`)).toMatchObject({ schedule: { status: "ended" }, sealed: null });
  });

  test("a frozen card is not asked to pay, and is tried again later", async () => {
    const { d, paid } = await setup({ [A]: card({ frozen: true }) }, sent);
    const r = await runOnce(schedule(A), d.store.get(`${A}-1`)?.sealed ?? null, d);
    expect(r.code).toBe("Frozen");
    expect(paid).toEqual([]);
    expect(d.store.get(`${A}-1`)?.schedule.nextAt).toBe(NOW + 15 * 60_000);
  });

  test("already paid this period waits for the refill; other refusals wait an hour", async () => {
    const refused = (code: string) => async () => ({
      ok: false as const,
      refused: { source: "card_policy" as const, code, detail: "" },
    });
    const one = await setup({ [A]: card() }, refused("PeriodLimitExceeded"));
    await tick(one.d);
    expect(one.d.store.get(`${A}-1`)?.schedule.nextAt).toBe((1_000_000 + WEEK) * 1000 + 15_000);
    const two = await setup({ [A]: card() }, refused("InsufficientBalance"));
    const [run] = await tick(two.d);
    expect(run).toMatchObject({ ok: false, code: "InsufficientBalance" });
    expect(two.d.store.get(`${A}-1`)?.schedule.nextAt).toBe(NOW + 60 * 60_000);
    expect(two.d.store.runs(`${A}-1`)).toHaveLength(1);
  });
});
