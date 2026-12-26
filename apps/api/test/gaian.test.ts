import { describe, expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import {
  Account,
  Asset,
  Keypair,
  Memo,
  Networks,
  Operation,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import { canonicalBody, gaianSignature } from "../src/gaian";
import {
  checkPayment,
  decimalUnits,
  type Expected,
  localAmount,
  nextStatus,
  readiness,
  readMarkets,
  readOrder,
  readPayment,
  readQuote,
  settlementUnits,
} from "../src/gaianRules";

const PASS = Networks.TESTNET;
const ISSUER = Keypair.random().publicKey();
const USDC = new Asset("USDC", ISSUER);
const payer = Keypair.random();
const deposit = Keypair.random().publicKey();
const now = Math.floor(Date.now() / 1000);

/** A transaction as Gaian would build it, with any part swapped out. */
function tx(o: {
  source?: string;
  memo?: Memo;
  maxTime?: number;
  to?: string;
  asset?: Asset;
  amount?: string;
  extra?: boolean;
  opSource?: string;
}) {
  const b = new TransactionBuilder(new Account(o.source ?? payer.publicKey(), "1"), {
    fee: "100",
    networkPassphrase: PASS,
    timebounds: { minTime: 0, maxTime: o.maxTime ?? now + 300 },
  })
    .addOperation(
      Operation.payment({
        destination: o.to ?? deposit,
        asset: o.asset ?? USDC,
        amount: o.amount ?? "1.2500000",
        ...(o.opSource ? { source: o.opSource } : {}),
      }),
    )
    .addMemo(o.memo ?? Memo.text("ORDER-1"));
  if (o.extra)
    b.addOperation(Operation.payment({ destination: deposit, asset: Asset.native(), amount: "1" }));
  return b.build().toXDR();
}

const want: Expected = {
  payer: payer.publicKey(),
  depositAddress: deposit,
  memo: "ORDER-1",
  usdc: `USDC:${ISSUER}`,
  units: 12_500_000n,
  expiresAt: now + 600,
};
const check = (xdr: string) => checkPayment(readPayment(xdr, PASS), want, now);

describe("Gaian's payment, checked before the wallet signs it", () => {
  test("exactly the order passes", () => {
    expect(check(tx({}))).toEqual({ ok: true });
  });
  test.each([
    ["from another wallet", { source: Keypair.random().publicKey() }, "not from your wallet"],
    [
      "with an operation for another account",
      { opSource: Keypair.random().publicKey() },
      "another account",
    ],
    ["with a second operation", { extra: true }, "does more than pay"],
    ["without the memo", { memo: Memo.none() }, "memo"],
    ["with another memo", { memo: Memo.text("ORDER-2") }, "memo"],
    ["landing after the order expires", { maxTime: now + 900 }, "after the order expires"],
    ["already expired", { maxTime: now - 1 }, "expired"],
    ["to another address", { to: Keypair.random().publicKey() }, "somewhere other"],
    ["in another USDC", { asset: new Asset("USDC", Keypair.random().publicKey()) }, "not in USDC"],
    ["for another amount", { amount: "1.2500001" }, "not the amount"],
  ])("a payment %s is refused", (_label, change, why) => {
    const r = check(tx(change));
    expect(r.ok).toBe(false);
    expect(r.ok ? "" : r.reason).toContain(why);
  });
  test("no time limit is refused", () => {
    const b = new TransactionBuilder(new Account(payer.publicKey(), "1"), {
      fee: "100",
      networkPassphrase: PASS,
    })
      .addOperation(Operation.payment({ destination: deposit, asset: USDC, amount: "1.25" }))
      .addMemo(Memo.text("ORDER-1"))
      .setTimeout(0)
      .build();
    expect(check(b.toXDR()).ok).toBe(false);
  });
  test("something that is not a transaction is refused", () => {
    expect(check("not xdr").ok).toBe(false);
  });
});

describe("Gaian's answers", () => {
  const quote = {
    quoteId: "q1",
    fiatAmount: 50000,
    fiatCurrency: "VND",
    settlementAmount: "1.25",
    settlementCurrency: "USDC",
    chainId: 148,
    exchangeRate: "25805",
    protocolFeeUsd: "0.10",
    minimumFeeUsd: "0",
    tenantFeeUsd: "0.05",
    expiresAt: new Date(Date.now() + 120_000).toISOString(),
    qrInfo: { country: "VN", beneficiaryName: "TRAN MINH QUANG", bankName: "Techcombank" },
  };
  test("a quote reads into base units and a total fee", () => {
    const q = readQuote(quote);
    expect(q.ok && q.units).toBe(12_500_000n);
    expect(q.ok && q.feeUsd).toBe("0.15");
  });
  test("a quote on another chain or in another currency is refused", () => {
    expect(readQuote({ ...quote, chainId: 1 }).ok).toBe(false);
    expect(readQuote({ ...quote, settlementCurrency: "USDT" }).ok).toBe(false);
  });
  const order = {
    orderId: "o1",
    status: 1,
    chainId: 148,
    depositAddress: deposit,
    encodedTransaction: tx({}),
    expiresAt: new Date(Date.now() + 600_000).toISOString(),
    memo: "ORDER-1",
    settlementAmount: "1.25",
    settlementCurrency: "USDC",
    tokenAddress: `USDC:${ISSUER}`,
    settlementAmountBaseUnits: "12500000",
  };
  const w = { usdc: `USDC:${ISSUER}`, quotedUnits: 12_500_000n };
  test("an order for the quoted amount in our USDC reads", () => {
    expect(readOrder(order, w).ok).toBe(true);
  });
  test.each([
    ["in another USDC", { tokenAddress: "USDC:GOTHER" }],
    [
      "for another amount than the price",
      { settlementAmount: "1.3", settlementAmountBaseUnits: "13000000" },
    ],
    ["whose two amounts disagree", { settlementAmountBaseUnits: "12500001" }],
    ["without a memo", { memo: "" }],
    ["with a deposit address that is not one", { depositAddress: "CABC" }],
  ])("an order %s is refused", (_l, change) => {
    expect(readOrder({ ...order, ...change }, w).ok).toBe(false);
  });
});

describe("amounts, identity and status", () => {
  test("decimals become base units, and only decimals", () => {
    expect(decimalUnits("1.25")).toBe(12_500_000n);
    expect(decimalUnits("1.12345678")).toBe(null);
    expect(settlementUnits("1.25", "12500000")).toBe(12_500_000n);
    expect(settlementUnits("1.25", "12500001")).toBe(null);
  });
  test("a local amount is digits with at most two places", () => {
    expect(localAmount("50 000")).toBe(50000);
    expect(localAmount("12.50")).toBe(12.5);
    expect(localAmount("1.234")).toBe(null);
    expect(localAmount("0")).toBe(null);
  });
  test("markets keep the status and nothing personal", () => {
    const m = readMarkets({
      markets: { ID: { status: "APPROVED", firstName: "X" }, xx: { status: "APPROVED" } },
    });
    expect(m).toEqual({ ID: { status: "APPROVED" } });
    expect(readiness("ID", m.ID).ready).toBe(true);
    expect(readiness("VN", { status: "NOT_STARTED" }).words).toContain("Vietnam");
  });
  test("a finished order stays finished", () => {
    expect(nextStatus(10, 4)).toBe(10);
    expect(nextStatus(22, 1)).toBe(22);
    expect(nextStatus(1, 4)).toBe(4);
  });
});

describe("signing a request to Gaian", () => {
  test("the body is the sorted, compact JSON, and an empty object is no body", () => {
    expect(canonicalBody({ b: 1, a: "x" })).toBe('{"a":"x","b":1}');
    expect(canonicalBody({})).toBe("");
  });
  test("the signature is base64url with the padding kept", () => {
    const parts = {
      key: "k",
      method: "GET",
      path: "/api/v2/x",
      query: "a=1",
      body: "",
      at: "1700000000",
    };
    const raw = createHmac("sha256", "s").update("kGET/api/v2/xa=11700000000").digest("base64");
    expect(gaianSignature("s", parts)).toBe(raw.replace(/\+/g, "-").replace(/\//g, "_"));
    expect(raw.endsWith("=")).toBe(true);
  });
});
