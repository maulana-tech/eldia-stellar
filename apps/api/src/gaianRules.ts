import { type Asset, type Memo, type Transaction, TransactionBuilder } from "@stellar/stellar-sdk";

type AnyOp = Transaction["operations"][number];

/**
 * Paying a bank's QR code through Gaian: the rules, with no network in them, so every way of
 * getting one wrong is a unit test (`test/gaian.test.ts`).
 *
 * Gaian builds the payment, not us. So what it answers is read into what we will hold it to, and
 * its transaction is checked against the order before the wallet is asked to sign it, and again on
 * what comes back signed: one payment, from the paying wallet, of exactly the quoted USDC, to
 * Gaian's deposit address, with the order's memo, unable to land after the order expires.
 *
 * Ported from the same checks in claus-app, which were written against Gaian's v2 docs and its
 * sandbox (`docs/stellar/GAIAN.md` says what was checked live and what was not).
 */

/** Stellar's chain id at Gaian. */
export const STELLAR_CHAIN_ID = 148;

// ---- amounts ---------------------------------------------------------------------------------

/** A decimal with at most seven places, as Stellar base units; null if it is not one. */
export function decimalUnits(text: string | undefined): bigint | null {
  const m = /^(\d+)(?:\.(\d{1,7}))?$/.exec((text ?? "").trim());
  if (!m) return null;
  return BigInt(m[1] ?? "0") * 10_000_000n + BigInt((m[2] ?? "").padEnd(7, "0"));
}

/**
 * The order's amount in base units. Gaian sends it twice, as a decimal and as base units; the two
 * must agree at seven places, or it is not an order a transaction can be held to.
 */
export function settlementUnits(amount: string, baseUnits: string): bigint | null {
  const fromDecimal = decimalUnits(amount);
  if (fromDecimal === null || !/^\d+$/.test(baseUnits.trim())) return null;
  const base = BigInt(baseUnits.trim());
  return base === fromDecimal && base > 0n ? base : null;
}

/** The local amount a person types for the recipient: digits, at most two places. */
export function localAmount(text: string): number | null {
  const t = text.trim().replace(/[\s,]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const n = Number(t);
  return n > 0 ? n : null;
}

// ---- words -----------------------------------------------------------------------------------

/** What each country Gaian reports is called. A code not here is shown as the code. */
const COUNTRIES: Record<string, string> = {
  AR: "Argentina",
  BO: "Bolivia",
  BR: "Brazil",
  CO: "Colombia",
  ID: "Indonesia",
  KH: "Cambodia",
  PE: "Peru",
  PH: "Philippines",
  TH: "Thailand",
  VN: "Vietnam",
};
export const countryName = (code: string) => COUNTRIES[code] ?? code;

/** Gaian's refusals, said so a person can act on them. Anything else keeps Gaian's own words. */
const SENTENCES: Record<string, string> = {
  USER_NOT_ELIGIBLE: "Your Gaian check does not cover this country yet. Finish it, then try again.",
  NATIONALITY_REQUIRED: "Gaian needs your identity check first.",
  ERR_NATIONALITY_REQUIRED: "Gaian needs your identity check first.",
  ERR_KYC_REQUIRED: "Gaian needs you to finish the identity check for this country first.",
  ERR_COUNTRY_BLOCKED: "Gaian does not serve your country or nationality.",
  DESTINATION_NOT_AVAILABLE: "Gaian cannot pay this recipient.",
  ERR_UNSUPPORTED_COUNTRY: "Gaian does not pay out to this country.",
  CONFLICT: "That price has expired or was already used. Ask for a new one.",
  ERR_AMOUNT_BELOW_MIN: "That is below the smallest amount Gaian sends here.",
  ERR_AMOUNT_ABOVE_MAX: "That is above the largest amount Gaian sends here.",
  ERR_DAILY_LIMIT_EXCEEDED: "That would pass your daily limit with Gaian. Try less, or tomorrow.",
  ERR_SPEND_LIMIT_EXCEEDED: "That would pass your weekly limit with Gaian. Try less, or next week.",
  ERR_TENANT_NON_KYB_LIMIT_EXCEEDED: "Eldia has reached Gaian's spending cap for now.",
  ERR_USER_RATE_LIMIT_EXCEEDED: "Too many payments in a short time. Wait a minute and try again.",
  RATE_LIMITED: "Too many requests to Gaian. Wait a moment and try again.",
  QR_INVALID: "That QR code could not be read. Scan it again.",
  QR_UNSUPPORTED_TEMPLATE: "Gaian does not support this kind of QR code.",
  QR_COUNTRY_MISMATCH: "That QR code belongs to a different country.",
  PROVIDER_UNAVAILABLE: "Gaian cannot pay out to this country right now. Try again shortly.",
  RATE_UNAVAILABLE: "Gaian has no exchange rate right now. Try again shortly.",
  ERR_PAYMENT_UNAVAILABLE: "Gaian cannot settle this right now. Try later.",
  AUTH_FAILED: "Gaian refused Eldia's key. The operator needs to check it.",
  UNAUTHORIZED: "Gaian refused Eldia's key. The operator needs to check it.",
};
export const gaianSentence = (code: string, message: string) =>
  SENTENCES[code] ?? (message || "Gaian refused that.");

// ---- identity: Gaian's markets ---------------------------------------------------------------

export type MarketStatus = "APPROVED" | "PENDING" | "NOT_STARTED" | "REJECTED";
export type Market = { status: MarketStatus; action?: string; rejectReason?: string };
const STATUSES = new Set<string>(["APPROVED", "PENDING", "NOT_STARTED", "REJECTED"]);

/** Gaian's `/users/{id}/markets`, kept to the fields a screen uses. Personal data never is. */
export function readMarkets(raw: unknown): Record<string, Market> {
  const out: Record<string, Market> = {};
  const markets = (raw as { markets?: Record<string, unknown> } | null)?.markets ?? raw;
  for (const [code, value] of Object.entries((markets ?? {}) as Record<string, unknown>)) {
    if (!/^[A-Z]{2}$/.test(code)) continue;
    const v = (value ?? {}) as Record<string, unknown>;
    if (typeof v.status !== "string" || !STATUSES.has(v.status)) continue;
    out[code] = {
      status: v.status as MarketStatus,
      ...(typeof v.action === "string" && v.action ? { action: v.action.slice(0, 40) } : {}),
      ...(typeof v.rejectReason === "string" && v.rejectReason
        ? { rejectReason: v.rejectReason.slice(0, 200) }
        : {}),
    };
  }
  return out;
}

/** Whether this account may pay a QR from `country` yet, and if not, the sentence that says why. */
export function readiness(
  country: string,
  m: Market | undefined,
): { ready: boolean; words: string } {
  const name = countryName(country);
  if (m?.status === "APPROVED") return { ready: true, words: "" };
  if (!m) return { ready: false, words: `Gaian does not pay out to ${name} for you yet.` };
  if (m.status === "PENDING")
    return { ready: false, words: `Gaian is still checking your identity for ${name}.` };
  if (m.status === "REJECTED")
    return {
      ready: false,
      words: `Gaian turned down your identity check for ${name}${m.rejectReason ? `: ${m.rejectReason}` : "."}`,
    };
  if (m.action === "contact_support")
    return { ready: false, words: `Gaian has not opened ${name} for you. Contact Gaian support.` };
  return { ready: false, words: `Check your identity with Gaian for ${name} first.` };
}

// ---- quote and order -------------------------------------------------------------------------

export type QuoteAnswer = {
  quoteId: string;
  fiatAmount: number;
  fiatCurrency: string;
  settlementAmount: string;
  settlementCurrency: string;
  chainId: number;
  exchangeRate: string;
  protocolFeeUsd: string;
  minimumFeeUsd: string;
  tenantFeeUsd: string;
  expiresAt: string;
  qrInfo: { country: string; beneficiaryName: string; bankName?: string };
};

export type Quote = {
  quoteId: string;
  country: string;
  fiatAmount: string;
  fiatCurrency: string;
  units: bigint;
  exchangeRate: string;
  feeUsd: string;
  beneficiaryName: string | null;
  bankName: string | null;
  expiresAt: number;
};

const bad = (reason: string) => ({ ok: false as const, reason });

/** A quote is held to USDC on Stellar, an amount, an expiry and what the recipient gets. */
export function readQuote(
  q: Partial<QuoteAnswer> | null,
): ({ ok: true } & Quote) | { ok: false; reason: string } {
  if (!q?.quoteId) return bad("Gaian did not return a price.");
  if (q.chainId !== STELLAR_CHAIN_ID || q.settlementCurrency !== "USDC")
    return bad("Gaian quoted something other than USDC on Stellar.");
  const units = decimalUnits(q.settlementAmount);
  if (units === null || units <= 0n) return bad("Gaian's price has no amount we can read.");
  const expiresAt = Date.parse(q.expiresAt ?? "");
  if (Number.isNaN(expiresAt)) return bad("Gaian's price has no expiry we can read.");
  if (typeof q.fiatAmount !== "number" || !q.fiatCurrency)
    return bad("Gaian's price does not say what the recipient gets.");
  const fees = [q.protocolFeeUsd, q.minimumFeeUsd, q.tenantFeeUsd]
    .map((f) => Number(f ?? 0))
    .filter((f) => Number.isFinite(f));
  return {
    ok: true,
    quoteId: q.quoteId,
    country: q.qrInfo?.country ?? "",
    fiatAmount: String(q.fiatAmount),
    fiatCurrency: q.fiatCurrency,
    units,
    exchangeRate: String(q.exchangeRate ?? ""),
    feeUsd: fees.reduce((a, b) => a + b, 0).toFixed(2),
    beneficiaryName: q.qrInfo?.beneficiaryName?.slice(0, 120) || null,
    bankName: q.qrInfo?.bankName?.slice(0, 120) || null,
    expiresAt,
  };
}

export type OrderAnswer = {
  orderId: string;
  status: number;
  chainId: number;
  depositAddress: string;
  encodedTransaction: string;
  expiresAt: string;
  memo?: string;
  settlementAmount: string;
  settlementCurrency: string;
  tokenAddress: string;
  settlementAmountBaseUnits: string;
};

export type Order = {
  orderId: string;
  status: number;
  depositAddress: string;
  xdr: string;
  memo: string;
  units: bigint;
  expiresAt: number;
};

/** The order, held to the price it was placed from and to our own USDC. */
export function readOrder(
  o: Partial<OrderAnswer> | null,
  want: { usdc: string; quotedUnits: bigint },
): ({ ok: true } & Order) | { ok: false; reason: string } {
  if (!o?.orderId || !o.encodedTransaction) return bad("Gaian did not return an order to sign.");
  if (o.chainId !== STELLAR_CHAIN_ID || o.settlementCurrency !== "USDC")
    return bad("Gaian's order is not USDC on Stellar.");
  if (o.tokenAddress !== want.usdc)
    return bad("Gaian's order is in a different USDC from Eldia's. Nothing was signed.");
  const units = settlementUnits(o.settlementAmount ?? "", o.settlementAmountBaseUnits ?? "");
  if (units === null) return bad("Gaian's order states its amount two ways that do not agree.");
  if (units !== want.quotedUnits)
    return bad(
      "Gaian's order asks for a different amount from the price you saw. Nothing was signed.",
    );
  if (!o.depositAddress || !/^G[A-Z2-7]{55}$/.test(o.depositAddress))
    return bad("Gaian's order has no deposit address we can read.");
  if (!o.memo) return bad("Gaian's order has no memo, so the payment could not be matched.");
  const expiresAt = Date.parse(o.expiresAt ?? "");
  if (Number.isNaN(expiresAt)) return bad("Gaian's order has no expiry we can read.");
  return {
    ok: true,
    orderId: o.orderId,
    status: typeof o.status === "number" ? o.status : 0,
    depositAddress: o.depositAddress,
    xdr: o.encodedTransaction,
    memo: o.memo,
    units,
    expiresAt,
  };
}

// ---- the payment itself ----------------------------------------------------------------------

/** A Stellar transaction read into plain data. */
export type ReadPayment = {
  source: string;
  memo: { type: "text"; value: string } | { type: "none" } | { type: "other" };
  /** Unix seconds; null without an upper time bound. */
  maxTime: number | null;
  /** Set when an operation names a source other than the transaction's. */
  foreignOpSource: boolean;
  ops: (
    | { type: "payment"; destination: string; asset: string; units: bigint }
    | { type: string }
  )[];
};

const assetText = (a: Asset) => (a.isNative() ? "native" : `${a.getCode()}:${a.getIssuer()}`);

function memoOf(m: Memo): ReadPayment["memo"] {
  if (m.type === "none") return { type: "none" };
  if (m.type !== "text") return { type: "other" };
  const v = m.value;
  return {
    type: "text",
    value: typeof v === "string" ? v : Buffer.from(v as Uint8Array).toString("utf8"),
  };
}

/** Reads a transaction envelope. A fee-bump or an unreadable one is refused by its caller. */
export function readPayment(envelope: string, passphrase: string): ReadPayment | null {
  let tx: Transaction;
  try {
    const parsed = TransactionBuilder.fromXDR(envelope, passphrase);
    if (!("operations" in parsed) || "innerTransaction" in parsed) return null;
    tx = parsed as Transaction;
  } catch {
    return null;
  }
  const max = Number(tx.timeBounds?.maxTime ?? 0);
  return {
    source: tx.source,
    memo: memoOf(tx.memo),
    maxTime: max > 0 ? max : null,
    foreignOpSource: tx.operations.some((op) => op.source !== undefined && op.source !== tx.source),
    ops: tx.operations.map((op: AnyOp) =>
      op.type === "payment"
        ? {
            type: "payment",
            destination: op.destination,
            asset: assetText(op.asset),
            units: decimalUnits(op.amount) ?? -1n,
          }
        : { type: op.type },
    ),
  };
}

export type Expected = {
  /** The wallet paying. */
  payer: string;
  depositAddress: string;
  memo: string;
  /** Our USDC, CODE:ISSUER. */
  usdc: string;
  units: bigint;
  /** Unix seconds: the order's expiry. */
  expiresAt: number;
};

/** Whether `tx` is exactly the payment this order asks for. The whole guard. */
export function checkPayment(
  tx: ReadPayment | null,
  want: Expected,
  nowSeconds: number,
): { ok: true } | { ok: false; reason: string } {
  if (!tx) return bad("That is not a payment Eldia can read. Nothing was sent.");
  if (tx.source !== want.payer) return bad("That payment is not from your wallet. Start again.");
  if (tx.foreignOpSource)
    return bad("That transaction acts for another account. Nothing was sent.");
  if (tx.ops.length !== 1)
    return bad("That transaction does more than pay this order. Nothing was sent.");
  if (tx.memo.type !== "text" || tx.memo.value !== want.memo)
    return bad(
      "That payment does not carry this order's memo, so Gaian could not match it. Nothing was sent.",
    );
  if (tx.maxTime === null)
    return bad(
      "That payment has no time limit, so it could land after the order closed. Nothing was sent.",
    );
  if (tx.maxTime > want.expiresAt)
    return bad("That payment could land after the order expires. Nothing was sent.");
  if (tx.maxTime <= nowSeconds) return bad("This order has expired. Ask for a new price.");
  const op = tx.ops[0] as ReadPayment["ops"][number];
  if (op.type !== "payment" || !("destination" in op))
    return bad("That is not a plain USDC payment. Nothing was sent.");
  if (op.destination !== want.depositAddress)
    return bad("That payment goes somewhere other than Gaian's deposit address. Nothing was sent.");
  if (op.asset !== want.usdc) return bad("That payment is not in USDC. Nothing was sent.");
  if (op.units !== want.units)
    return bad("That payment is not the amount you were quoted. Nothing was sent.");
  return { ok: true };
}

// ---- status ----------------------------------------------------------------------------------

const ORDER: Record<number, { label: string; terminal: boolean; sentence: string }> = {
  0: { label: "pending", terminal: false, sentence: "Gaian has the order." },
  1: { label: "awaiting_deposit", terminal: false, sentence: "Waiting for your USDC to arrive." },
  2: { label: "payment_received", terminal: false, sentence: "Gaian received your USDC." },
  3: { label: "queued", terminal: false, sentence: "Queued for the payout." },
  4: { label: "processing", terminal: false, sentence: "Gaian is paying the recipient." },
  10: { label: "completed", terminal: true, sentence: "Paid. The recipient has the money." },
  20: { label: "failed", terminal: true, sentence: "Gaian could not pay the recipient." },
  21: { label: "cancelled", terminal: true, sentence: "The order was cancelled." },
  22: { label: "expired", terminal: true, sentence: "The order expired before it was paid." },
  99: {
    label: "unknown",
    terminal: false,
    sentence: "Gaian does not know this order's state yet.",
  },
};

export function orderStatus(code: number) {
  return (
    ORDER[code] ?? {
      label: "unrecognised",
      terminal: false,
      sentence: `Gaian reported a state Eldia does not know (${code}).`,
    }
  );
}

/** A finished order stays finished: a late or repeated status cannot reopen it. */
export const nextStatus = (current: number, reported: number) =>
  orderStatus(current).terminal ? current : reported;
