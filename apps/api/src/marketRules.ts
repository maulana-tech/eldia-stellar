// What the Soroswap pools' own events say, read into prices, volumes, candles and trades. Pure: the
// events come in, numbers go out, so every figure the Trade, Pools and Portfolio screens show is
// tested here without a network. `market.ts` fetches the events and the live reserves.
//
// Every amount is a BigInt of base units (seven decimals, like USDC), and so is every price: a
// price is how many base units of the quote one whole unit of the base costs. USD is USDC.

import {
  marketPool,
  POOL_FEE_BPS,
  POOL_IDS,
  POOLS,
  type PoolId,
  poolById,
  SWAP_ASSETS,
  type SwapAsset,
} from "@eldia/stellar";
import { scValToNative } from "@stellar/stellar-sdk";
import type { StoredEvent } from "./eventStore";

export const ONE = 10_000_000n;

type Base = { pool: PoolId; id: string; ledger: number; at: number; tx: string };
export type SwapEvent = Base & {
  kind: "swap";
  in0: bigint;
  in1: bigint;
  out0: bigint;
  out1: bigint;
  to: string;
};
export type ReservesEvent = Base & { kind: "sync"; r0: bigint; r1: bigint };
export type LiquidityEvent = Base & {
  kind: "deposit" | "withdraw";
  a0: bigint;
  a1: bigint;
  liquidity: bigint;
  r0: bigint;
  r1: bigint;
  to: string;
};
export type PoolEvent = SwapEvent | ReservesEvent | LiquidityEvent;

/** Each pool's assets in the pair's order, and which one it prices. */
export const POOL_ASSETS = Object.fromEntries(POOLS.map((p) => [p.id, p.assets])) as Record<
  PoolId,
  readonly [SwapAsset, SwapAsset]
>;
/** The asset a pool's price is of (XLM in USDC, EURC in XLM, AQUA in USDC). */
export const POOL_BASE = Object.fromEntries(POOLS.map((p) => [p.id, p.base])) as Record<
  PoolId,
  SwapAsset
>;
/** No pool read yet: every pool's reserves unknown. */
export const noReserves = (): Reserves =>
  Object.fromEntries(POOL_IDS.map((id) => [id, null])) as Reserves;

const big = (v: unknown) => (typeof v === "bigint" ? v : BigInt(String(v ?? 0)));

/** One pair event as stored, or null when it is not a `SoroswapPair` event we read. */
export function parsePoolEvent(pool: PoolId, e: StoredEvent): PoolEvent | null {
  let topics: unknown[];
  let v: Record<string, unknown>;
  try {
    topics = e.topic.map((t) => scValToNative(t));
    v = scValToNative(e.value) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (topics[0] !== "SoroswapPair" || typeof v !== "object" || v === null) return null;
  const base: Base = {
    pool,
    id: e.id,
    ledger: e.ledger,
    at: Date.parse(e.ledgerClosedAt),
    tx: e.txHash,
  };
  switch (topics[1]) {
    case "swap":
      return {
        ...base,
        kind: "swap",
        in0: big(v.amount_0_in),
        in1: big(v.amount_1_in),
        out0: big(v.amount_0_out),
        out1: big(v.amount_1_out),
        to: String(v.to),
      };
    case "sync":
      return { ...base, kind: "sync", r0: big(v.new_reserve_0), r1: big(v.new_reserve_1) };
    case "deposit":
    case "withdraw":
      return {
        ...base,
        kind: topics[1],
        a0: big(v.amount_0),
        a1: big(v.amount_1),
        liquidity: big(v.liquidity),
        r0: big(v.new_reserve_0),
        r1: big(v.new_reserve_1),
        to: String(v.to),
      };
    default:
      return null;
  }
}

/** Events in the order the chain made them: by ledger, then by the RPC's id within it. */
export const inOrder = <T extends { ledger: number; id: string }>(evs: T[]): T[] =>
  [...evs].sort((a, b) => a.ledger - b.ledger || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

export type Reserves = Record<PoolId, readonly [bigint, bigint] | null>;
/** USD per whole unit of each asset, in base units. */
export type Prices = Record<SwapAsset, bigint | null>;

/** The price of one whole `of` in `in`, from a pool's reserves. */
const priceIn = (reserveOf: bigint, reserveIn: bigint) =>
  reserveOf > 0n ? (reserveIn * ONE) / reserveOf : null;

/** A pool's own price: its base in its quote (XLM in USDC, EURC in XLM). */
export function poolPrice(pool: PoolId, r: readonly [bigint, bigint] | null): bigint | null {
  if (!r) return null;
  const { assets, base } = poolById(pool);
  return assets[0] === base ? priceIn(r[0], r[1]) : priceIn(r[1], r[0]);
}

/**
 * Dollar prices from every pool: USDC is one, an asset priced in USDC is its pool's price, and one
 * priced in another asset (EURC in XLM) is that times the other's, once the other is known.
 */
export function pricesOf(r: Reserves): Prices {
  const out = Object.fromEntries(SWAP_ASSETS.map((a) => [a, null])) as Prices;
  out.usdc = ONE;
  for (let pass = 0; pass < POOLS.length; pass++) {
    for (const p of POOLS) {
      if (out[p.base] !== null) continue;
      const q = out[p.quote];
      const inQuote = poolPrice(p.id, r[p.id]);
      if (q !== null && inQuote !== null) out[p.base] = (inQuote * q) / ONE;
    }
  }
  return out;
}

export const usd = (asset: SwapAsset, amount: bigint, p: Prices): bigint | null => {
  const price = p[asset];
  return price === null ? null : (amount * price) / ONE;
};

export type State = {
  at: number;
  ledger: number;
  /** The event that set it, so a swap can be valued at the state before its own transaction. */
  id: string;
  tx: string;
  reserves: Reserves;
  prices: Prices;
};

/** The pools' reserves after each event that set them, across both pools, oldest first. */
export function statesOf(events: PoolEvent[]): State[] {
  const r: Reserves = noReserves();
  const out: State[] = [];
  for (const e of inOrder(events)) {
    if (e.kind === "swap") continue;
    r[e.pool] = [e.r0, e.r1];
    const reserves = { ...r };
    out.push({
      at: e.at,
      ledger: e.ledger,
      id: e.id,
      tx: e.tx,
      reserves,
      prices: pricesOf(reserves),
    });
  }
  return out;
}

/** The last state at or before `at`, by binary search over `states` (oldest first). */
export function stateAt(states: State[], at: number): State | null {
  let lo = 0;
  let hi = states.length - 1;
  let found: State | null = null;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const s = states[mid] as State;
    if (s.at <= at) {
      found = s;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

const before = (a: { ledger: number; id: string }, b: { ledger: number; id: string }) =>
  a.ledger < b.ledger || (a.ledger === b.ledger && a.id < b.id);

/**
 * The state a swap traded against: the last one set before its own transaction. A pair writes its
 * new reserves (`sync`) in the same transaction as the swap, so the state at the swap's time is
 * already the price after it.
 */
export function stateBefore(states: State[], e: { ledger: number; id: string; tx: string }) {
  let lo = 0;
  let hi = states.length - 1;
  let i = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (before(states[mid] as State, e)) {
      i = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  while (i >= 0 && (states[i] as State).tx === e.tx) i--;
  return i >= 0 ? (states[i] as State) : null;
}

/** What went in to a swap: the asset and the amount. */
export function swapIn(e: SwapEvent): { asset: SwapAsset; amount: bigint } {
  const [a0, a1] = POOL_ASSETS[e.pool];
  return e.in0 > 0n ? { asset: a0, amount: e.in0 } : { asset: a1, amount: e.in1 };
}
export function swapOut(e: SwapEvent): { asset: SwapAsset; amount: bigint } {
  const [a0, a1] = POOL_ASSETS[e.pool];
  return e.out0 > 0n ? { asset: a0, amount: e.out0 } : { asset: a1, amount: e.out1 };
}

/**
 * A swap's size in dollars: its leg in the pool's quote (USDC, or XLM for XLM/EURC), in or out,
 * at the quote's price then. Not the other leg: in a thin pool one swap moves the price so far that
 * the base valued at the price before it can be worth hundreds of times what changed hands (a sale
 * of EURC into the XLM/EURC pool once read as thousands of dollars for a few thousand XLM).
 */
export function swapUsd(e: SwapEvent, states: State[]): bigint {
  const s = stateBefore(states, e);
  if (!s) return 0n;
  const { quote } = poolById(e.pool);
  const i = swapIn(e);
  const o = swapOut(e);
  const leg = i.asset === quote ? i : o;
  return usd(leg.asset, leg.amount, s.prices) ?? 0n;
}

export const DAY = 24 * 60 * 60_000;

export type PoolStats = {
  volume24hUsd: bigint;
  volume7dUsd: bigint;
  fees24hUsd: bigint;
  fees7dUsd: bigint;
  /** The week's fees in each of the pool's assets, in its order: what LPs earned, as the pool holds it. */
  lpFees7d: [bigint, bigint];
  /** Every swap read, however old: the store keeps them beyond the RPC's week. */
  swapsAll: number;
  /** The fees of the window read, a year at that pace, over what the pool holds; null when unknown. */
  aprBps: bigint | null;
  /** When the events read begin: a window shorter than seven days is annualised from that. */
  since: number | null;
  swaps7d: number;
  lastTrade: { at: number; tx: string; price: bigint | null; side: "buy" | "sell" } | null;
  /** The pool's own price, weighted by how long each held, over the last day. */
  twap24h: bigint | null;
  /** The same over the last 5 minutes, 30 minutes, hour and day. */
  twaps: Record<TwapWindow, bigint | null>;
};

export const TWAP_WINDOWS = {
  "5m": 5 * 60_000,
  "30m": 30 * 60_000,
  "1h": 60 * 60_000,
  "24h": DAY,
} as const;
export type TwapWindow = keyof typeof TWAP_WINDOWS;

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one pass over the week's swaps gathers every figure.
export function poolStats(
  pool: PoolId,
  events: PoolEvent[],
  states: State[],
  tvlUsd: bigint,
  now: number,
): PoolStats {
  const mine = inOrder(events.filter((e) => e.pool === pool));
  const swaps = mine.filter((e): e is SwapEvent => e.kind === "swap");
  let v24 = 0n;
  let v7 = 0n;
  let n7 = 0;
  const lp: [bigint, bigint] = [0n, 0n];
  for (const s of swaps) {
    const age = now - s.at;
    if (age > 7 * DAY) continue;
    const u = swapUsd(s, states);
    v7 += u;
    n7++;
    if (age <= DAY) v24 += u;
    // The fee is taken from what goes in, so it stays in the pool in that asset.
    if (s.in0 > 0n) lp[0] += (s.in0 * POOL_FEE_BPS) / 10_000n;
    if (s.in1 > 0n) lp[1] += (s.in1 * POOL_FEE_BPS) / 10_000n;
  }
  const fees7 = (v7 * POOL_FEE_BPS) / 10_000n;
  const since = mine[0]?.at ?? null;
  const window = since === null ? 0 : Math.min(7 * DAY, now - since);
  const aprBps =
    tvlUsd > 0n && window >= 60 * 60_000
      ? (fees7 * 10_000n * BigInt(365 * DAY)) / (tvlUsd * BigInt(window))
      : null;
  const last = swaps[swaps.length - 1];
  const base = POOL_BASE[pool];
  return {
    volume24hUsd: v24,
    volume7dUsd: v7,
    fees24hUsd: (v24 * POOL_FEE_BPS) / 10_000n,
    fees7dUsd: fees7,
    lpFees7d: lp,
    swapsAll: swaps.length,
    aprBps,
    since,
    swaps7d: n7,
    lastTrade: last
      ? {
          at: last.at,
          tx: last.tx,
          price: executionPrice(last),
          side: swapOut(last).asset === base ? "buy" : "sell",
        }
      : null,
    twap24h: twap(pool, states, now - DAY, now),
    twaps: Object.fromEntries(
      (Object.keys(TWAP_WINDOWS) as TwapWindow[]).map((w) => [
        w,
        twap(pool, states, now - TWAP_WINDOWS[w], now),
      ]),
    ) as Record<TwapWindow, bigint | null>,
  };
}

export type PoolActivity = {
  tx: string;
  at: number;
  /** A swap that took the pool's base asset out is a buy; one that put it in, a sell. */
  kind: "buy" | "sell" | "add" | "withdraw";
  /** What moved of each of the pool's assets, in its order: in or out, always positive. */
  amounts: [bigint, bigint];
  /** In dollars at the prices before the transaction; null when a price was unknown. */
  valueUsd: bigint | null;
  /** Who it paid, or whose share it was. */
  to: string;
};

/** The pool's latest swaps, deposits and withdrawals, newest first. */
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: each kind of event becomes a row its own way.
export function poolActivity(
  pool: PoolId,
  events: PoolEvent[],
  states: State[],
  limit: number,
): PoolActivity[] {
  const base = POOL_BASE[pool];
  const [a0, a1] = POOL_ASSETS[pool];
  const out: PoolActivity[] = [];
  const mine = inOrder(events).filter((e) => e.pool === pool && e.kind !== "sync");
  for (let k = mine.length - 1; k >= 0 && out.length < limit; k--) {
    const e = mine[k] as PoolEvent;
    if (e.kind === "swap") {
      out.push({
        tx: e.tx,
        at: e.at,
        kind: swapOut(e).asset === base ? "buy" : "sell",
        amounts: [e.in0 > 0n ? e.in0 : e.out0, e.in1 > 0n ? e.in1 : e.out1],
        valueUsd: swapUsd(e, states),
        to: e.to,
      });
    } else if (e.kind === "deposit" || e.kind === "withdraw") {
      const st = stateBefore(states, e);
      const v0 = st ? usd(a0, e.a0, st.prices) : null;
      const v1 = st ? usd(a1, e.a1, st.prices) : null;
      out.push({
        tx: e.tx,
        at: e.at,
        kind: e.kind === "deposit" ? "add" : "withdraw",
        amounts: [e.a0, e.a1],
        valueUsd: v0 === null || v1 === null ? null : v0 + v1,
        to: e.to,
      });
    }
  }
  return out;
}

/** The price a swap traded at: quote per whole base, from its own amounts. */
export function executionPrice(e: SwapEvent): bigint | null {
  const base = POOL_BASE[e.pool];
  const i = swapIn(e);
  const o = swapOut(e);
  const [baseAmt, quoteAmt] = i.asset === base ? [i.amount, o.amount] : [o.amount, i.amount];
  return baseAmt > 0n ? (quoteAmt * ONE) / baseAmt : null;
}

/** Time-weighted average of a pool's price over [from, to). */
export function twap(pool: PoolId, states: State[], from: number, to: number): bigint | null {
  let cur = stateAt(states, from);
  let t = from;
  let sum = 0n;
  let span = 0n;
  for (const s of states) {
    if (s.at <= from) continue;
    if (s.at >= to) break;
    const p = cur ? poolPrice(pool, cur.reserves[pool]) : null;
    if (p !== null) {
      sum += p * BigInt(s.at - t);
      span += BigInt(s.at - t);
    }
    cur = s;
    t = s.at;
  }
  const p = cur ? poolPrice(pool, cur.reserves[pool]) : null;
  if (p !== null && to > t) {
    sum += p * BigInt(to - t);
    span += BigInt(to - t);
  }
  return span > 0n ? sum / span : null;
}

/**
 * Each range and its candle. A testnet pool trades a few times an hour, so a candle holds a longer
 * stretch than an exchange's would: fewer, wider candles, and fewer of them empty.
 */
export const RANGES = {
  "1h": { span: 60 * 60_000, step: 5 * 60_000 },
  "4h": { span: 4 * 60 * 60_000, step: 20 * 60_000 },
  "1d": { span: DAY, step: 60 * 60_000 },
  "3d": { span: 3 * DAY, step: 4 * 60 * 60_000 },
  "7d": { span: 7 * DAY, step: 8 * 60 * 60_000 },
  "30d": { span: 30 * DAY, step: DAY },
  all: { span: Number.POSITIVE_INFINITY, step: DAY },
} as const;
export type Range = keyof typeof RANGES;
export const isRange = (s: unknown): s is Range => typeof s === "string" && s in RANGES;

export type Candle = {
  t: number;
  open: bigint;
  high: bigint;
  low: bigint;
  close: bigint;
  volumeUsd: bigint;
  /** What the pool holds in dollars at the close, for the Liquidity chart. */
  tvlUsd: bigint | null;
};

/**
 * Buckets of `step` over the range, each with the price's open, high, low and close and the
 * dollar volume of `pool`'s swaps in it. A bucket with no event carries the last close, so the line
 * is flat where nothing traded rather than missing. Nothing before the first event is invented.
 */
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one pass walks the buckets, the states and the swaps together.
export function candles(
  priceOf: (s: State) => bigint | null,
  pool: PoolId,
  events: PoolEvent[],
  states: State[],
  range: Range,
  now: number,
): Candle[] {
  const { span, step } = RANGES[range];
  const first = states.find((s) => priceOf(s) !== null);
  if (!first) return [];
  const start = Math.max(first.at, Number.isFinite(span) ? now - span : first.at);
  const t0 = Math.floor(start / step) * step;
  const swaps = events.filter(
    (e): e is SwapEvent => e.kind === "swap" && e.pool === pool && e.at >= t0,
  );
  const tvlOf = (s: State | null) => {
    const r = s?.reserves[pool];
    if (!s || !r) return null;
    const [a0, a1] = POOL_ASSETS[pool];
    const u0 = usd(a0, r[0], s.prices);
    const u1 = usd(a1, r[1], s.prices);
    return u0 === null || u1 === null ? null : u0 + u1;
  };
  const out: Candle[] = [];
  let carried = stateAt(states, t0);
  let close = carried ? priceOf(carried) : null;
  let si = states.findIndex((s) => s.at > t0);
  if (si < 0) si = states.length;
  let wi = 0;
  for (let t = t0; t <= now; t += step) {
    const end = t + step;
    let open = close;
    let high = close;
    let low = close;
    for (; si < states.length && (states[si] as State).at < end; si++) {
      const s = states[si] as State;
      const p = priceOf(s);
      carried = s;
      if (p === null) continue;
      if (open === null) open = p;
      if (high === null || p > high) high = p;
      if (low === null || p < low) low = p;
      close = p;
    }
    let vol = 0n;
    for (; wi < swaps.length && (swaps[wi] as SwapEvent).at < end; wi++)
      vol += swapUsd(swaps[wi] as SwapEvent, states);
    if (open === null || high === null || low === null || close === null) continue;
    out.push({ t, open, high, low, close, volumeUsd: vol, tvlUsd: tvlOf(carried) });
  }
  return out;
}

export type AccountTrade = {
  tx: string;
  at: number;
  from: SwapAsset;
  to: SwapAsset;
  amountIn: bigint;
  amountOut: bigint;
  hops: number;
  /** What went in, in dollars at the price then. */
  valueUsd: bigint | null;
};

/**
 * The swaps that paid `account`: every swap event of one transaction, in order, where the last one
 * pays the account. A swap through XLM is two pair events in one transaction, the first paying the
 * second pair, so it is read as one trade from the first's input to the last's output.
 */
export function accountTrades(
  account: string,
  events: PoolEvent[],
  states: State[],
): AccountTrade[] {
  const byTx = new Map<string, SwapEvent[]>();
  for (const e of inOrder(events)) {
    if (e.kind !== "swap") continue;
    const list = byTx.get(e.tx) ?? [];
    list.push(e);
    byTx.set(e.tx, list);
  }
  const out: AccountTrade[] = [];
  for (const [tx, list] of byTx) {
    const last = list[list.length - 1] as SwapEvent;
    if (last.to !== account) continue;
    const first = list[0] as SwapEvent;
    const i = swapIn(first);
    const o = swapOut(last);
    const s = stateBefore(states, first);
    out.push({
      tx,
      at: last.at,
      from: i.asset,
      to: o.asset,
      amountIn: i.amount,
      amountOut: o.amount,
      hops: list.length,
      valueUsd: s ? usd(i.asset, i.amount, s.prices) : null,
    });
  }
  return out.sort((a, b) => b.at - a.at);
}

export type MarketTrade = {
  tx: string;
  at: number;
  side: "buy" | "sell";
  baseAmount: bigint;
  /** The base's price in dollars at that trade, from its own amounts. */
  priceUsd: bigint | null;
  valueUsd: bigint;
  /** Who the pool paid. */
  to: string;
};

/** A market's trades, newest first: the swaps of the pool that prices its asset. */
export function marketTrades(
  market: SwapAsset,
  events: PoolEvent[],
  states: State[],
  limit: number,
): MarketTrade[] {
  const { id: pool, quote } = marketPool(market);
  const swaps = inOrder(events)
    .filter((e): e is SwapEvent => e.kind === "swap" && e.pool === pool)
    .reverse()
    .slice(0, limit);
  return swaps.map((e) => {
    const i = swapIn(e);
    const o = swapOut(e);
    const buy = o.asset === market;
    const baseAmount = buy ? o.amount : i.amount;
    // The price it traded at, in the pool's quote (USDC, or XLM for EURC), then in dollars.
    const quoted = executionPrice(e);
    const quoteUsd = quote === "usdc" ? ONE : (stateBefore(states, e)?.prices[quote] ?? null);
    return {
      tx: e.tx,
      at: e.at,
      side: buy ? "buy" : "sell",
      baseAmount,
      priceUsd: quoted === null || quoteUsd === null ? null : (quoted * quoteUsd) / ONE,
      valueUsd: swapUsd(e, states),
      to: e.to,
    };
  });
}

/** One price of the market's, as Reflector published it: when (ms) and dollars (7 decimals). */
export type MarketPoint = { at: number; price: bigint };

/**
 * The market's own price as candles over `range`, from Reflector's five-minute prices: each
 * bucket's first, highest, lowest and last price. No volume: the oracle publishes prices, not
 * trades. A bucket with no price carries the last close; nothing before the first price. Pure.
 */
export function marketPriceCandles(points: MarketPoint[], range: Range, now: number): Candle[] {
  const { span, step } = RANGES[range];
  const sorted = [...points].sort((a, b) => a.at - b.at);
  const first = sorted[0];
  if (!first) return [];
  const start = Math.max(first.at, Number.isFinite(span) ? now - span : first.at);
  const t0 = Math.floor(start / step) * step;
  let i = 0;
  let close: bigint | null = null;
  for (; i < sorted.length && (sorted[i] as MarketPoint).at < t0; i++) {
    close = (sorted[i] as MarketPoint).price;
  }
  const out: Candle[] = [];
  for (let t = t0; t <= now; t += step) {
    let j = i;
    while (j < sorted.length && (sorted[j] as MarketPoint).at < t + step) j++;
    const c = bucketOf(sorted.slice(i, j), close);
    i = j;
    if (!c) continue;
    close = c.close;
    out.push({ t, ...c, volumeUsd: 0n, tvlUsd: null });
  }
  return out;
}

/** One bucket's open, high, low and close from its prices, opening at the last close. */
function bucketOf(
  prices: MarketPoint[],
  last: bigint | null,
): { open: bigint; high: bigint; low: bigint; close: bigint } | null {
  const all = [...(last === null ? [] : [last]), ...prices.map((p) => p.price)];
  const [open] = all;
  if (open === undefined) return null;
  // Sorted, not Math.max: these are bigints.
  const sorted = [...all].sort((x, y) => (x < y ? -1 : x > y ? 1 : 0));
  return {
    open,
    high: sorted[sorted.length - 1] as bigint,
    low: sorted[0] as bigint,
    close: all[all.length - 1] as bigint,
  };
}
