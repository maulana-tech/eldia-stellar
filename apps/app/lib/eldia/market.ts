"use client";
import {
  addLiquidityArgs,
  type Call,
  lessBps,
  POOLS,
  type PoolId,
  priceImpactBps,
  removeLiquidityArgs,
  SWAP_NAME,
  type SwapAsset,
  sacOf as sacOfAsset,
  spotOut,
  swapRoute,
} from "@eldia/stellar";
import { useSyncExternalStore } from "react";
import { CONTRACTS, ELDIA_API_URL, type Result } from "./api";

/**
 * The Soroswap pools as Trade, Pools and Portfolio read them, from the API's `/market` routes.
 *
 * Every amount and every price is a decimal string of base units (seven decimals), decoded with
 * BigInt. A price is how many base units of the quote one whole base costs; USD means USDC.
 */

export const ONE = 10_000_000n;

export type PoolRow = {
  id: PoolId;
  pair: string;
  assets: [SwapAsset, SwapAsset];
  reserves: [string, string];
  totalSupply: string;
  feeBps: number;
  price: string | null;
  tvlUsd: string;
  volume24hUsd: string;
  volume7dUsd: string;
  /** Older API builds leave out the fields marked optional. */
  fees24hUsd?: string;
  fees7dUsd: string;
  lpFees7d?: [string, string];
  swapsAll?: number;
  aprBps: string | null;
  since: string | null;
  swaps7d: number;
  lastTrade: { at: string; tx: string; price: string | null; side: "buy" | "sell" } | null;
  twap24h: string | null;
  twaps?: Record<TwapWindow, string | null>;
};
export const TWAP_WINDOWS = ["5m", "30m", "1h", "24h"] as const;
export type TwapWindow = (typeof TWAP_WINDOWS)[number];
export type PoolActivity = {
  tx: string;
  at: string;
  kind: "buy" | "sell" | "add" | "withdraw";
  /** What moved of each of the pool's assets, in its order. */
  amounts: [string, string];
  valueUsd: string | null;
  to: string;
};
/** Dollars per whole unit. An API from before an asset was added leaves it out: unknown. */
export type Prices = Partial<Record<SwapAsset, string | null>>;
/**
 * The market's own prices from Reflector's testnet oracle, beside the pools'. A reference only:
 * a swap pays what the pool pays. An API from before it was added leaves it out.
 */
export type Reference = { prices: Prices; at: string | null; source: "reflector" };
export type PoolsView = {
  pools: PoolRow[];
  totals: { tvlUsd: string; volume24hUsd: string; volume7dUsd: string; fees7dUsd: string };
  prices: Prices;
  reference?: Reference;
};

/**
 * How far a pool's price sits from the market's, in basis points (positive: the pool is dearer),
 * or null when either is unknown. Pure.
 */
export function offMarketBps(pool: string | null | undefined, market: string | null | undefined) {
  if (pool == null || market == null) return null;
  const m = BigInt(market);
  return m > 0n ? changeBps(m, BigInt(pool)) : null;
}
/**
 * Under this much held, in dollars (base units), a pool's yearly fees are not shown: a few trades
 * over a small pool read as thousands of percent, which says nothing about a year.
 */
export const SMALL_POOL_USD = 50_000n * ONE;

/** The yearly fees as a figure, or why there is none. */
export function yearlyFees(p: { tvlUsd: string; aprBps: string | null }): string {
  if (BigInt(p.tvlUsd) < SMALL_POOL_USD) return "Pool too small";
  return p.aprBps === null ? "Too new" : pct(p.aprBps);
}

export type Candle = {
  t: string;
  open: string;
  high: string;
  low: string;
  close: string;
  volumeUsd: string;
  tvlUsd: string | null;
};
export type MarketTrade = {
  tx: string;
  at: string;
  side: "buy" | "sell";
  baseAmount: string;
  priceUsd: string | null;
  valueUsd: string;
  /** Made by the API's own test trader. An API from before it leaves it out. */
  testTrader?: boolean;
};
export type Position = {
  pool: PoolId;
  shares: string;
  totalSupply: string;
  amounts: [string, string];
  valueUsd: string | null;
};
export type LiquidityMove = {
  pool: PoolId;
  kind: "deposit" | "withdraw";
  tx: string;
  at: string;
  amounts: [string, string];
  shares: string;
};
export type AccountTrade = {
  tx: string;
  at: string;
  from: SwapAsset;
  to: SwapAsset;
  amountIn: string;
  amountOut: string;
  hops: number;
  valueUsd: string | null;
};
export type AccountMarket = {
  positions: Position[];
  liquidity: LiquidityMove[];
  trades: AccountTrade[];
  prices: Prices;
};

export const RANGES = ["1h", "4h", "1d", "3d", "7d", "30d", "all"] as const;
export type Range = (typeof RANGES)[number];
export const RANGE_LABEL: Record<Range, string> = {
  "1h": "1H",
  "4h": "4H",
  "1d": "1D",
  "3d": "3D",
  "7d": "7D",
  "30d": "30D",
  all: "All",
};

/** The markets Trade lists, each priced in dollars: every pool's base (`MARKETS` in `@eldia/stellar`). */
import type { Market } from "@eldia/stellar";

export { isMarket, MARKETS, type Market } from "@eldia/stellar";

async function get<T>(path: string): Promise<Result<T>> {
  try {
    const res = await fetch(`${ELDIA_API_URL}${path}`);
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok)
      return { ok: false, code: String(res.status), message: body.error ?? res.statusText };
    return { ok: true, value: body as T };
  } catch (err) {
    return { ok: false, code: "network", message: (err as Error).message };
  }
}
const unwrap = async <T>(r: Promise<Result<T>>): Promise<T> => {
  const v = await r;
  if (!v.ok) throw new Error(v.message);
  return v.value;
};

export const fetchPools = () => unwrap(get<PoolsView>("/market/pools"));
export const fetchPoolSeries = (id: PoolId, range: Range) =>
  unwrap(get<{ points: Candle[] }>(`/market/pools/${id}/series?range=${range}`));
export const fetchPoolActivity = (id: PoolId, limit = 50) =>
  unwrap(get<{ activity: PoolActivity[] }>(`/market/pools/${id}/activity?limit=${limit}`));
export const fetchCandles = (market: Market, range: Range) =>
  unwrap(get<{ points: Candle[] }>(`/market/${market}/candles?range=${range}`));
/**
 * The market's own price, Reflector's every five minutes, as candles with no volume (the oracle
 * publishes prices, not trades). Null for an asset it does not price.
 */
export const fetchMarketReference = async (market: Market, range: Range) => {
  const v = await unwrap(
    get<{ points: Omit<Candle, "volumeUsd" | "tvlUsd">[] }>(
      `/market/${market}/reference?range=${range}`,
    ),
  );
  return { points: v.points.map((c): Candle => ({ ...c, volumeUsd: "0", tvlUsd: null })) };
};
export const fetchMarketTrades = (market: Market, limit = 50) =>
  unwrap(get<{ trades: MarketTrade[] }>(`/market/${market}/trades?limit=${limit}`));
export const fetchAccountMarket = (address: string) =>
  unwrap(get<AccountMarket>(`/account/${address}/market`));

/* ----------------------------------------------------------------------------------------------
 * Figures
 * -------------------------------------------------------------------------------------------- */

const group = (whole: string) => whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/** Base units with `places` decimals, grouped by thousands, rounded down. */
export function units(v: bigint | string, places = 2): string {
  const n = typeof v === "string" ? BigInt(v) : v;
  const neg = n < 0n;
  const abs = neg ? -n : n;
  const whole = group((abs / ONE).toString());
  const frac = (abs % ONE).toString().padStart(7, "0").slice(0, places);
  return `${neg ? "-" : ""}${whole}${places > 0 ? `.${frac}` : ""}`;
}

/** Dollars: "$1,234.56", or compact past ten thousand ("$16.1K", "$1.61M") for a tile. */
export function usd(v: bigint | string | null, compact = false): string {
  if (v === null) return "…";
  const n = typeof v === "string" ? BigInt(v) : v;
  if (!compact || n < 10_000n * ONE) return `$${units(n, 2)}`;
  const steps: [bigint, string][] = [
    [1_000_000_000n * ONE, "B"],
    [1_000_000n * ONE, "M"],
    [1_000n * ONE, "K"],
  ];
  for (const [step, unit] of steps) {
    if (n >= step) {
      const tenths = (n * 100n) / step;
      return `$${group((tenths / 100n).toString())}.${(tenths % 100n).toString().padStart(2, "0")}${unit}`;
    }
  }
  return `$${units(n, 2)}`;
}

/** A price with enough decimals to move: four under a dollar, two above, seven under a cent. */
export function price(v: bigint | string | null): string {
  if (v === null) return "…";
  const n = typeof v === "string" ? BigInt(v) : v;
  return units(n, n >= 100n * ONE ? 2 : n >= ONE / 100n ? 4 : 7);
}

/** Basis points as a percentage with two decimals: 335 is "3.35%". */
export function pct(bps: bigint | string | null): string {
  if (bps === null) return "…";
  const n = typeof bps === "string" ? BigInt(bps) : bps;
  const neg = n < 0n;
  const a = neg ? -n : n;
  return `${neg ? "-" : ""}${group((a / 100n).toString())}.${(a % 100n).toString().padStart(2, "0")}%`;
}

/** The change from `from` to `to`, in basis points. */
export const changeBps = (from: bigint, to: bigint) =>
  from > 0n ? ((to - from) * 10_000n) / from : 0n;

export const NAME = SWAP_NAME;
/** "USDC / XLM": the pool's two assets, its quote first, as the pools have always read. */
export const POOL_NAME = Object.fromEntries(
  POOLS.map((p) => [p.id, `${SWAP_NAME[p.quote]} / ${SWAP_NAME[p.base]}`]),
) as Record<PoolId, string>;
/** Each pool's price is of one asset in the other: XLM in USDC, EURC in XLM, AQUA in USDC. */
export const POOL_QUOTE = Object.fromEntries(
  POOLS.map((p) => [p.id, { base: p.base, quote: p.quote }]),
) as Record<PoolId, { base: SwapAsset; quote: SwapAsset }>;

/** Each pool's assets in the pair's own order, which is how the API's numbers for it read. */
export const POOL_ASSETS = Object.fromEntries(POOLS.map((p) => [p.id, [...p.assets]])) as Record<
  PoolId,
  [SwapAsset, SwapAsset]
>;
/** The pool's assets in the order of its name (USDC / XLM, XLM / EURC), as indexes into its own. */
export const POOL_NAME_ORDER = Object.fromEntries(
  POOLS.map((p) => [p.id, [p.assets.indexOf(p.quote), p.assets.indexOf(p.base)]]),
) as Record<PoolId, [0 | 1, 0 | 1]>;

/**
 * Assets a holding is valued at the market's price rather than the pool's. EURC's only testnet pool
 * is small and priced by whoever traded it last, often hundreds of dollars a euro; Reflector's
 * price is the euro's. XLM stays at its pool's price, which is what a swap of it pays.
 */
const AT_MARKET: readonly SwapAsset[] = ["eurc"];

/**
 * The prices to value holdings at: the pools', with EURC at Reflector's price when the oracle has
 * a fresh one (the API leaves a stale one out), and `atMarket` says which were replaced. Pure.
 */
export function holdingPrices(
  pools: Prices,
  reference: Reference | undefined,
): { prices: Prices; atMarket: SwapAsset[] } {
  const prices = { ...pools };
  const atMarket: SwapAsset[] = [];
  for (const a of AT_MARKET) {
    const m = reference?.prices[a];
    if (m != null && BigInt(m) > 0n) {
      prices[a] = m;
      atMarket.push(a);
    }
  }
  return { prices, atMarket };
}

/** Dollar value of `amount` of `asset` at `prices`, or null when a price is unknown. */
export function dollarsOf(asset: SwapAsset, amount: bigint, prices: Prices): bigint | null {
  const p = prices[asset];
  return p == null ? null : (amount * BigInt(p)) / ONE;
}

/* ----------------------------------------------------------------------------------------------
 * Swaps: the summary every swap and trade shows before it is sent
 * -------------------------------------------------------------------------------------------- */

/** Reserves along a route, (in, out) per hop, from the pools' list. */
export function hopsOf(from: SwapAsset, to: SwapAsset, pools: PoolRow[]) {
  const route = swapRoute(from, to);
  const hops: (readonly [bigint, bigint])[] = [];
  for (let i = 0; i < route.length - 1; i++) {
    const a = route[i] as SwapAsset;
    const b = route[i + 1] as SwapAsset;
    const p = pools.find((x) => x.assets.includes(a) && x.assets.includes(b));
    if (!p) return null;
    const ia = p.assets.indexOf(a);
    hops.push([BigInt(p.reserves[ia]), BigInt(p.reserves[1 - ia])]);
  }
  return hops;
}

export type SwapSummary = {
  /** What one whole `from` buys at the router's quote. */
  rate: bigint | null;
  impactBps: bigint | null;
  /** The pools' fee on what goes in, every hop, in `from`. */
  fee: bigint;
  feeBps: bigint;
  minOut: bigint | null;
  hops: number;
};

export function swapSummary(
  from: SwapAsset,
  to: SwapAsset,
  amountIn: bigint,
  quoted: bigint | null,
  slippageBps: bigint,
  pools: PoolRow[] | undefined,
): SwapSummary {
  const hops = swapRoute(from, to).length - 1;
  const r = pools ? hopsOf(from, to, pools) : null;
  const spot = r ? spotOut(amountIn, r) : 0n;
  // The fee compounds per hop: 0.30% of what enters each pool.
  let left = 10_000n;
  for (let i = 0; i < hops; i++) left = (left * 9_970n) / 10_000n;
  const feeBps = 10_000n - left;
  return {
    rate: quoted !== null && amountIn > 0n ? (quoted * ONE) / amountIn : null,
    impactBps: quoted !== null && spot > 0n ? priceImpactBps(spot, quoted, hops) : null,
    fee: (amountIn * feeBps) / 10_000n,
    feeBps,
    minOut: quoted === null ? null : lessBps(quoted, slippageBps),
    hops,
  };
}

/* ----------------------------------------------------------------------------------------------
 * How far a price may move: one setting for every swap on this device
 * -------------------------------------------------------------------------------------------- */

export const SLIPPAGE_CHOICES = [10n, 50n, 100n, 300n] as const;
const SLIPPAGE_KEY = "eldia.slippage.v1";
/** Above this the screen warns; the router still takes up to `SLIPPAGE_MAX`. */
export const SLIPPAGE_WARN = 300n;
export const SLIPPAGE_MAX = 1_000n;
export const DEFAULT_SLIPPAGE = 100n;

export function readSlippage(): bigint {
  if (typeof window === "undefined") return DEFAULT_SLIPPAGE;
  const v = window.localStorage.getItem(SLIPPAGE_KEY);
  if (!v || !/^\d{1,4}$/.test(v)) return DEFAULT_SLIPPAGE;
  const n = BigInt(v);
  return n >= 1n && n <= SLIPPAGE_MAX ? n : DEFAULT_SLIPPAGE;
}

const SLIPPAGE_EVENT = "eldia:slippage";
const subscribeSlippage = (on: () => void) => {
  const storage = (e: StorageEvent) => {
    if (e.key === SLIPPAGE_KEY) on();
  };
  window.addEventListener("storage", storage);
  window.addEventListener(SLIPPAGE_EVENT, on);
  return () => {
    window.removeEventListener("storage", storage);
    window.removeEventListener(SLIPPAGE_EVENT, on);
  };
};
// A string, so the snapshot compares equal between reads; the server renders the default.
const slippageSnapshot = () => readSlippage().toString();
const slippageServer = () => DEFAULT_SLIPPAGE.toString();

/** The device's setting, kept in local storage and shared by every screen that swaps. */
export function useSlippage(): [bigint, (bps: bigint) => void] {
  const bps = BigInt(useSyncExternalStore(subscribeSlippage, slippageSnapshot, slippageServer));
  const set = (next: bigint) => {
    const clamped = next < 1n ? 1n : next > SLIPPAGE_MAX ? SLIPPAGE_MAX : next;
    window.localStorage.setItem(SLIPPAGE_KEY, clamped.toString());
    window.dispatchEvent(new Event(SLIPPAGE_EVENT));
  };
  return [bps, set];
}

/* ----------------------------------------------------------------------------------------------
 * Pool shares: the two calls, from the owner's rule only
 * -------------------------------------------------------------------------------------------- */

const sacOf = (a: SwapAsset) => sacOfAsset(a, CONTRACTS);

export const poolInfo = (id: PoolId) => POOLS.find((p) => p.id === id) ?? (POOLS[0] as never);

/**
 * Add up to `amounts` (in the pool's order) at the pool's price, landing at least `slippageBps`
 * under each. Only the owner can sign it: a card's policy admits no router call.
 */
export const addLiquidityCall = (
  account: string,
  id: PoolId,
  amounts: [bigint, bigint],
  slippageBps: bigint,
  nowSecs: number,
): Call => {
  const [a0, a1] = poolInfo(id).assets;
  return {
    contract: CONTRACTS.soroswap_router,
    fn: "add_liquidity",
    args: addLiquidityArgs(
      sacOf(a0),
      sacOf(a1),
      amounts[0],
      amounts[1],
      lessBps(amounts[0], slippageBps),
      lessBps(amounts[1], slippageBps),
      account,
      BigInt(nowSecs + 600),
    ),
  };
};

/** Withdraw `shares`, receiving at least `slippageBps` under `expected` (pool order) of each. */
export const removeLiquidityCall = (
  account: string,
  id: PoolId,
  shares: bigint,
  expected: [bigint, bigint],
  slippageBps: bigint,
  nowSecs: number,
): Call => {
  const [a0, a1] = poolInfo(id).assets;
  return {
    contract: CONTRACTS.soroswap_router,
    fn: "remove_liquidity",
    args: removeLiquidityArgs(
      sacOf(a0),
      sacOf(a1),
      shares,
      lessBps(expected[0], slippageBps),
      lessBps(expected[1], slippageBps),
      account,
      BigInt(nowSecs + 600),
    ),
  };
};

/** What the account holds of `asset`, in base units, from the composed account read. */
export function heldUnits(
  account: {
    balance: { units: string };
    xlm?: { units: string };
    eurc?: { units: string };
    holdings?: Partial<Record<SwapAsset, string>>;
  } | null,
  asset: SwapAsset,
): bigint | null {
  if (!account) return null;
  const u =
    account.holdings?.[asset] ??
    (asset === "usdc"
      ? account.balance.units
      : asset === "xlm"
        ? (account.xlm?.units ?? "0")
        : asset === "eurc"
          ? (account.eurc?.units ?? "0")
          : // An API from before these assets says nothing of them: unknown, not none.
            null);
  return u === null ? null : BigInt(u);
}

/** Rows as CSV, quoted where a cell needs it. */
export function toCsv(rows: (string | number)[][]): string {
  return rows
    .map((r) =>
      r
        .map((c) => {
          const s = String(c);
          return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(","),
    )
    .join("\n");
}

/**
 * The price axis spans at least this share of the price, centred on what is drawn. A quiet testnet
 * pool moves a few thousandths of a percent, and an axis fitted to that draws it as a leap; this
 * keeps such a move as small on the screen as it is.
 */
const MIN_SPAN = 0.01;

export type Autoscale = {
  priceRange: { minValue: number; maxValue: number } | null;
  margins?: { above: number; below: number };
} | null;

/** The library's own fitted range, widened to `MIN_SPAN` of the price when it is narrower. */
export function atLeastSpan(fitted: Autoscale): Autoscale {
  const r = fitted?.priceRange;
  if (!fitted || !r) return fitted;
  const mid = (r.minValue + r.maxValue) / 2;
  const half = Math.max((r.maxValue - r.minValue) / 2, (Math.abs(mid) * MIN_SPAN) / 2);
  return { ...fitted, priceRange: { minValue: mid - half, maxValue: mid + half } };
}
