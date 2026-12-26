import { createHmac, randomUUID } from "node:crypto";
import { Horizon, TransactionBuilder } from "@stellar/stellar-sdk";
import { RelayError } from "./chain";
import { dep, env, PASSPHRASE } from "./env";
import {
  checkPayment,
  countryName,
  type Expected,
  gaianSentence,
  localAmount,
  type Market,
  nextStatus,
  type OrderAnswer,
  orderStatus,
  type QuoteAnswer,
  readiness,
  readMarkets,
  readOrder,
  readPayment,
  readQuote,
  STELLAR_CHAIN_ID,
} from "./gaianRules";
import { kept } from "./kept";
import { walletState } from "./walletFunds";

/**
 * Paying a bank's QR code through Gaian (https://developer.gaian.network), from an Eldia account.
 *
 * Gaian pays the recipient in local money and takes USDC on Stellar for it, from a `G...` wallet,
 * with a text memo. An Eldia account is a contract and cannot send a memo, so the money goes
 * through the person's own Stellar wallet: the app moves the USDC from the account to the wallet,
 * Gaian builds the payment from the wallet, we check that payment is exactly the order, and the
 * wallet signs it. This server signs nothing and holds no key here; Gaian's API key only lets it
 * ask for prices and orders.
 *
 * Every route that acts for an account needs the owner's proof (`gaianDigest`). What is kept, in
 * SQLite through `kept.ts`: the account's Gaian user id, each price (so the order is built from
 * what the person was shown, never from what a browser sends back), and each order. Personal data
 * (name, birth date, documents) never reaches us: the identity check is Gaian's own hosted page.
 *
 * Off without `GAIAN_API_KEY` and `GAIAN_API_SECRET`; the app then says so.
 */

const SANDBOX = "https://sandbox.gaian.network";
const TIMEOUT_MS = 15_000;
const horizon = new Horizon.Server(env.horizonUrl);
const USDC = `USDC:${dep.usdc_issuer}`;

const config = () => {
  const key = process.env.GAIAN_API_KEY ?? "";
  const secret = process.env.GAIAN_API_SECRET ?? "";
  if (!key || !secret) return null;
  return { url: (process.env.GAIAN_API_URL || SANDBOX).replace(/\/+$/, ""), key, secret };
};
export const gaianOn = () => config() !== null;

export class GaianError extends RelayError {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
  }
}

/** Gaian's signed JSON body: top-level keys sorted, compact; an empty object is no body at all. */
export function canonicalBody(body: Record<string, unknown> | undefined): string {
  if (!body || Object.keys(body).length === 0) return "";
  return JSON.stringify(
    Object.fromEntries(
      Object.keys(body)
        .sort()
        .map((k) => [k, body[k]]),
    ),
  );
}

/** base64url(HMAC_SHA256(secret, key + METHOD + path + query + body + seconds)), `=` kept. */
export function gaianSignature(
  secret: string,
  parts: { key: string; method: string; path: string; query: string; body: string; at: string },
): string {
  return createHmac("sha256", secret)
    .update(parts.key + parts.method + parts.path + parts.query + parts.body + parts.at)
    .digest("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

async function gaian<T>(
  method: "GET" | "POST",
  path: string,
  o: { query?: Record<string, string>; body?: Record<string, unknown> } = {},
): Promise<T> {
  const c = config();
  if (!c) throw new GaianError("Paying a QR code is not set up on this server.", "OFF");
  const query = new URLSearchParams(o.query ?? {}).toString();
  const body = canonicalBody(o.body);
  const at = Math.floor(Date.now() / 1000).toString();
  let res: Response;
  try {
    res = await fetch(`${c.url}${path}${query ? `?${query}` : ""}`, {
      method,
      headers: {
        "content-type": "application/json",
        "x-gaian-key": c.key,
        "x-gaian-timestamp": at,
        "x-gaian-signature": gaianSignature(c.secret, {
          key: c.key,
          method,
          path,
          query,
          body,
          at,
        }),
        // Required by the sandbox, whatever the docs say.
        "x-request-id": randomUUID(),
      },
      body: body || undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new GaianError("Gaian did not answer. Try again in a moment.", "NETWORK_ERROR");
  }
  const text = await res.text();
  let json: {
    success?: boolean;
    data?: unknown;
    message?: string;
    error?: { code?: string; message?: string };
  } = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {}
  if (res.ok && json.success !== false) return json.data as T;
  if (res.status >= 500)
    throw new GaianError("Gaian is having trouble right now. Try again shortly.", "SERVER_ERROR");
  const code = json.error?.code ?? `HTTP_${res.status}`;
  throw new GaianError(gaianSentence(code, json.error?.message ?? json.message ?? ""), code);
}

// ---- what is kept ----------------------------------------------------------------------------

type KeptQuote = {
  quoteId: string;
  account: string;
  wallet: string;
  country: string;
  fiatAmount: string;
  fiatCurrency: string;
  units: string;
  feeUsd: string;
  beneficiaryName: string | null;
  bankName: string | null;
  expiresAt: number;
  usedAt: number | null;
};
type KeptOrder = Omit<KeptQuote, "usedAt" | "expiresAt"> & {
  orderId: string;
  depositAddress: string;
  memo: string;
  expiresAt: number;
  createdAt: number;
  status: number;
  hash: string | null;
  reason: string | null;
};

const users = new Map(kept.all<[string, string]>("gaian-user"));
const quotes = new Map(kept.all<KeptQuote>("gaian-quote").map((q) => [q.quoteId, q]));
const orders = new Map(kept.all<KeptOrder>("gaian-order").map((o) => [o.orderId, o]));
const keepQuote = (q: KeptQuote) => kept.put("gaian-quote", q.quoteId, q);
const keepOrder = (o: KeptOrder) => kept.put("gaian-order", o.orderId, o);

// One Gaian user per account, made once even if two requests ask at the same moment.
const making = new Map<string, Promise<string>>();
function userFor(account: string): Promise<string> {
  const known = users.get(account);
  if (known) return Promise.resolve(known);
  const inFlight = making.get(account);
  if (inFlight) return inFlight;
  const p = (async () => {
    const made = await gaian<{ userId?: string }>("POST", "/api/v2/users");
    if (!made?.userId) throw new GaianError("Gaian did not return a user.", "BAD_ANSWER");
    users.set(account, made.userId);
    kept.put("gaian-user", account, [account, made.userId]);
    return made.userId;
  })().finally(() => making.delete(account));
  making.set(account, p);
  return p;
}

async function marketsOf(userId: string): Promise<Record<string, Market>> {
  return readMarkets(await gaian("GET", `/api/v2/users/${encodeURIComponent(userId)}/markets`));
}

// ---- public: what Gaian can do now ----------------------------------------------------------

type RateAnswer = {
  rates?: {
    country: string;
    fiatCurrency: string;
    settlementCurrency: string;
    exchangeRate: string;
  }[];
};

/** Whether QR payments are on, and Gaian's indicative rate per country. Only a price binds. */
export async function gaianStatus() {
  const c = config();
  if (!c)
    return { available: false as const, reason: "Paying a QR code is not set up on this server." };
  try {
    const r = await gaian<RateAnswer>("GET", "/api/v2/exchange-rate");
    const rates = (r?.rates ?? [])
      .filter((x) => x.settlementCurrency === "USDC" && /^[A-Z]{2}$/.test(x.country))
      .map((x) => ({
        country: x.country,
        name: countryName(x.country),
        currency: x.fiatCurrency,
        perUsdc: x.exchangeRate,
      }));
    return { available: true as const, sandbox: c.url === SANDBOX, rates };
  } catch (e) {
    return { available: false as const, reason: (e as Error).message };
  }
}

// ---- for one account (the owner's proof is checked by the route) -----------------------------

/** The account's identity check with Gaian, per country. Nothing is made until it is asked for. */
export async function verification(account: string) {
  const id = users.get(account);
  if (!id) return { linked: false as const, markets: [] };
  const markets = await marketsOf(id);
  return {
    linked: true as const,
    markets: Object.entries(markets)
      .map(([country, m]) => ({
        country,
        name: countryName(country),
        status: m.status,
        ...readiness(country, m),
      }))
      .sort((a, b) => Number(b.ready) - Number(a.ready) || a.name.localeCompare(b.name)),
  };
}

/** A fresh link to Gaian's own identity page. A session: made per click, never kept or logged. */
export async function verificationLink(account: string): Promise<{ url: string }> {
  const id = await userFor(account);
  const r = await gaian<{ url?: string }>(
    "POST",
    `/api/v2/users/${encodeURIComponent(id)}/kyc-url`,
  );
  if (!r?.url?.startsWith("https://"))
    throw new GaianError("Gaian did not return a link.", "BAD_ANSWER");
  return { url: r.url };
}

type ParseAnswer = {
  isValid?: boolean;
  country?: string;
  beneficiaryName?: string;
  bankName?: string;
  amount?: number | null;
  currency?: string;
};

function qrText(qr: unknown): string {
  const t = typeof qr === "string" ? qr.trim() : "";
  if (t.length < 10 || t.length > 1024)
    throw new GaianError(
      "That does not look like a payment QR. Scan it, or paste its text.",
      "QR_INVALID",
    );
  return t;
}

async function parse(account: string, qrString: string) {
  const userId = await userFor(account);
  const p = await gaian<ParseAnswer>("POST", "/api/v2/parseQr", { body: { qrString, userId } });
  if (!p?.isValid || !p.country || !/^[A-Z]{2}$/.test(p.country))
    throw new GaianError(
      "Gaian could not read that QR. Scan it again, or paste all of its text.",
      "QR_INVALID",
    );
  const market = (await marketsOf(userId))[p.country];
  return { userId, p: p as ParseAnswer & { country: string }, ...readiness(p.country, market) };
}

/** Who a QR pays, before any money is mentioned. */
export async function readQr(account: string, qr: unknown) {
  const { p, ready, words } = await parse(account, qrText(qr));
  return {
    country: p.country,
    countryName: countryName(p.country),
    beneficiaryName: p.beneficiaryName?.slice(0, 120) || null,
    bankName: p.bankName?.slice(0, 120) || null,
    amount: typeof p.amount === "number" && p.amount > 0 ? String(p.amount) : null,
    currency: p.currency ?? null,
    ready,
    words,
  };
}

const quoteView = (q: KeptQuote, walletUsdc: string | null) => ({
  quoteId: q.quoteId,
  country: q.country,
  countryName: countryName(q.country),
  beneficiaryName: q.beneficiaryName,
  bankName: q.bankName,
  fiatAmount: q.fiatAmount,
  fiatCurrency: q.fiatCurrency,
  units: q.units,
  feeUsd: q.feeUsd,
  expiresAt: q.expiresAt,
  wallet: q.wallet,
  /** What the wallet holds now, so the app can say what to move first. Null without a trustline. */
  walletUsdc,
});

/** Gaian's binding price for paying this QR this much, from this wallet. Kept for the order. */
export async function quote(
  account: string,
  body: { qr?: unknown; amount?: unknown; wallet?: unknown },
) {
  const qrString = qrText(body.qr);
  const amount = localAmount(typeof body.amount === "string" ? body.amount : "");
  if (amount === null)
    throw new GaianError("Enter what the recipient should get, like 50000 or 12.50.", "BAD_AMOUNT");
  const wallet = typeof body.wallet === "string" ? body.wallet : "";
  if (!/^G[A-Z2-7]{55}$/.test(wallet))
    throw new GaianError("Connect the wallet that pays first.", "NO_WALLET");
  const { userId, p, ready, words } = await parse(account, qrString);
  if (!ready) throw new GaianError(words, "USER_NOT_ELIGIBLE");
  const answer = await gaian<Partial<QuoteAnswer>>("POST", "/api/v2/quote", {
    body: {
      qrString,
      amount,
      country: p.country,
      chainId: STELLAR_CHAIN_ID,
      settlementCurrency: "USDC",
      userId,
      fromAddress: wallet,
    },
  });
  const q = readQuote(answer);
  if (!q.ok) throw new GaianError(q.reason, "BAD_ANSWER");
  const saved: KeptQuote = {
    quoteId: q.quoteId,
    account,
    wallet,
    country: q.country || p.country,
    fiatAmount: q.fiatAmount,
    fiatCurrency: q.fiatCurrency,
    units: q.units.toString(),
    feeUsd: q.feeUsd,
    beneficiaryName: q.beneficiaryName ?? p.beneficiaryName ?? null,
    bankName: q.bankName ?? p.bankName ?? null,
    expiresAt: q.expiresAt,
    usedAt: null,
  };
  quotes.set(saved.quoteId, saved);
  keepQuote(saved);
  return quoteView(saved, (await walletState(wallet)).usdc);
}

const expectedFor = (o: KeptOrder): Expected => ({
  payer: o.wallet,
  depositAddress: o.depositAddress,
  memo: o.memo,
  usdc: USDC,
  units: BigInt(o.units),
  expiresAt: Math.floor(o.expiresAt / 1000),
});

/**
 * The order for a price this account was shown: Gaian's unsigned payment, checked to be exactly
 * that before it goes back for the wallet to sign. The wallet must already hold the USDC: checked
 * before the price is spent, since a price is used once.
 */
export async function placeOrder(account: string, body: { quoteId?: unknown }) {
  const q = quotes.get(typeof body.quoteId === "string" ? body.quoteId : "");
  if (!q || q.account !== account || q.usedAt)
    throw new GaianError(
      "That price was already used, or is not this account's. Ask for a new one.",
      "CONFLICT",
    );
  if (q.expiresAt < Date.now())
    throw new GaianError(
      "That price expired: Gaian holds one for two minutes. Ask for a new one.",
      "CONFLICT",
    );
  const held = (await walletState(q.wallet)).usdc;
  if (held === null)
    throw new GaianError("Your wallet cannot hold USDC yet. Add USDC to it first.", "NO_TRUSTLINE");
  if (BigInt(held) < BigInt(q.units))
    throw new GaianError(
      "Your wallet does not hold enough USDC for this yet. Move it from your account first.",
      "SHORT",
    );
  q.usedAt = Date.now();
  keepQuote(q);
  const answer = await gaian<Partial<OrderAnswer>>("POST", "/api/v2/orders", {
    body: { quoteId: q.quoteId, sourceAsset: "USDC" },
  });
  const o = readOrder(answer, { usdc: USDC, quotedUnits: BigInt(q.units) });
  if (!o.ok) throw new GaianError(o.reason, "BAD_ANSWER");
  const order: KeptOrder = {
    ...q,
    orderId: o.orderId,
    depositAddress: o.depositAddress,
    memo: o.memo,
    expiresAt: o.expiresAt,
    createdAt: Date.now(),
    status: o.status,
    hash: null,
    reason: null,
  };
  const check = checkPayment(
    readPayment(o.xdr, PASSPHRASE),
    expectedFor(order),
    Math.floor(Date.now() / 1000),
  );
  if (!check.ok) throw new GaianError(check.reason, "BAD_TRANSACTION");
  orders.set(order.orderId, order);
  keepOrder(order);
  return { orderId: order.orderId, xdr: o.xdr };
}

type VerifyAnswer = { status?: number; reasonCode?: string; message?: string };

/**
 * What the wallet signed: checked again (it need not be what we handed out), sent to the network,
 * and given to Gaian to match. Verification answers 200 even when it fails, so its status decides.
 */
export async function pay(
  account: string,
  body: { orderId?: unknown; xdr?: unknown },
  gapMs = 1500,
) {
  const o = orders.get(typeof body.orderId === "string" ? body.orderId : "");
  if (!o || o.account !== account) throw new GaianError("No such order.", "NOT_FOUND");
  if (o.hash) throw new GaianError("That order was already paid. Its status is below.", "CONFLICT");
  const signed = typeof body.xdr === "string" ? body.xdr : "";
  const check = checkPayment(
    readPayment(signed, PASSPHRASE),
    expectedFor(o),
    Math.floor(Date.now() / 1000),
  );
  if (!check.ok) throw new GaianError(check.reason, "BAD_TRANSACTION");
  o.hash = await submit(signed);
  keepOrder(o);
  await verify(o, gapMs);
  keepOrder(o);
  await refresh(o);
  return orderView(o);
}

async function submit(signed: string): Promise<string> {
  try {
    return (await horizon.submitTransaction(TransactionBuilder.fromXDR(signed, PASSPHRASE))).hash;
  } catch (e) {
    const codes = (e as { response?: { data?: { extras?: { result_codes?: unknown } } } }).response
      ?.data?.extras?.result_codes;
    throw new GaianError(
      `The network did not take the payment${codes ? ` (${JSON.stringify(codes)})` : ""}.`,
      "SUBMIT",
    );
  }
}

/** Asks Gaian to match the payment: status 0 means try the same hash again, 2 that it failed. */
async function verify(o: KeptOrder, gapMs: number) {
  for (let i = 0; i < 4; i++) {
    const v = await gaian<VerifyAnswer>(
      "POST",
      `/api/v2/orders/${encodeURIComponent(o.orderId)}/verify`,
      { body: { transactionHash: o.hash } },
    ).catch(() => null);
    if (v?.status === 2) {
      o.status = nextStatus(o.status, 20);
      o.reason = (v.reasonCode || v.message || "").slice(0, 120) || null;
      return;
    }
    if (v && v.status !== 0) return;
    if (i < 3) await Bun.sleep(gapMs);
  }
}

async function refresh(o: KeptOrder) {
  if (orderStatus(o.status).terminal) return;
  const s = await gaian<{ status?: number }>(
    "GET",
    `/api/v2/orders/${encodeURIComponent(o.orderId)}`,
  ).catch(() => null);
  if (typeof s?.status === "number" && s.status !== o.status) {
    o.status = nextStatus(o.status, s.status);
    keepOrder(o);
  }
}

const orderView = (o: KeptOrder) => {
  const s = orderStatus(o.status);
  return {
    orderId: o.orderId,
    createdAt: o.createdAt,
    country: o.country,
    countryName: countryName(o.country),
    beneficiaryName: o.beneficiaryName,
    bankName: o.bankName,
    fiatAmount: o.fiatAmount,
    fiatCurrency: o.fiatCurrency,
    units: o.units,
    status: o.status,
    terminal: s.terminal,
    paid: o.status === 10,
    sentence:
      o.status === 20 && o.reason
        ? `${s.sentence} Gaian said: ${o.reason}.`
        : !o.hash && !s.terminal
          ? "Placed, not paid. Nothing left your wallet."
          : s.sentence,
    hash: o.hash,
  };
};

/** This account's orders, newest first, the open ones read again from Gaian. */
export async function ordersOf(account: string) {
  const mine = [...orders.values()]
    .filter((o) => o.account === account)
    .sort((a, b) => b.createdAt - a.createdAt);
  await Promise.all(mine.filter((o) => o.hash).map(refresh));
  return mine.slice(0, 30).map(orderView);
}
