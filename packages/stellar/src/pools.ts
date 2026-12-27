import { TESTNET } from "./deployments";
import { type SwapAsset, sacOf } from "./swap";

/**
 * The Soroswap pools Eldia trades through, and the arithmetic both sides need to read them.
 *
 * Soroswap is a constant-product pool (x * y = k, Uniswap v2's design): one price range, the whole
 * curve, and the 0.3% fee stays in the pool, so it is part of what a share is worth rather than
 * something collected later. A share is the pair's own LP token. The relayer pays to add or
 * withdraw only in these pools, and the API and the app read the same list, so the three cannot
 * disagree.
 */
export const POOL_IDS = ["usdc-xlm", "xlm-eurc", "usdc-aqua", "usdc-gold", "usdc-ustry"] as const;
export type PoolId = (typeof POOL_IDS)[number];

export type PoolInfo = {
  id: PoolId;
  /** The pair contract, which is also the LP token. */
  pair: string;
  /** In the pair's own order (`token_0`, `token_1`), which is how its events and reserves read. */
  assets: readonly [SwapAsset, SwapAsset];
  /** The asset the pool prices, and what it is priced in: XLM in USDC, EURC in XLM. */
  base: SwapAsset;
  quote: SwapAsset;
};

type Ids = typeof TESTNET;

/** Read from the pairs on testnet: `token_0` first, as each pair's `token_0` and `token_1` say. */
export const poolsOf = (d: Ids = TESTNET): readonly PoolInfo[] => [
  {
    id: "usdc-xlm",
    pair: d.soroswap_usdc_xlm_pair,
    assets: ["usdc", "xlm"],
    base: "xlm",
    quote: "usdc",
  },
  {
    id: "xlm-eurc",
    pair: d.soroswap_xlm_eurc_pair,
    assets: ["eurc", "xlm"],
    base: "eurc",
    quote: "xlm",
  },
  {
    id: "usdc-aqua",
    pair: d.soroswap_usdc_aqua_pair,
    assets: ["usdc", "aqua"],
    base: "aqua",
    quote: "usdc",
  },
  {
    id: "usdc-gold",
    pair: d.soroswap_usdc_gold_pair,
    assets: ["gold", "usdc"],
    base: "gold",
    quote: "usdc",
  },
  {
    id: "usdc-ustry",
    pair: d.soroswap_usdc_ustry_pair,
    assets: ["usdc", "ustry"],
    base: "ustry",
    quote: "usdc",
  },
];

export const POOLS = poolsOf();

export const isPoolId = (s: unknown): s is PoolId =>
  typeof s === "string" && (POOL_IDS as readonly string[]).includes(s);

export const poolById = (id: PoolId, d: Ids = TESTNET): PoolInfo => {
  const p = poolsOf(d).find((x) => x.id === id);
  if (!p) throw new Error(`no pool ${id}`);
  return p;
};

/**
 * Every asset with a market of its own: the base of a pool, priced there. USDC is the dollar, so it
 * has none.
 */
export const MARKETS = POOLS.map((p) => p.base);
export type Market = SwapAsset;
export const isMarket = (s: unknown): s is SwapAsset =>
  typeof s === "string" && (MARKETS as readonly string[]).includes(s);
/** The pool that prices a market's asset. */
export const marketPool = (m: SwapAsset): PoolInfo => {
  const p = POOLS.find((x) => x.base === m);
  if (!p) throw new Error(`no market ${m}`);
  return p;
};

/** The pool two token contracts make, in either order, or null if it is not one of ours. */
export function poolOfTokens(a: unknown, b: unknown, d: Ids = TESTNET): PoolInfo | null {
  for (const p of poolsOf(d)) {
    const [x, y] = p.assets.map((s) => sacOf(s, d));
    if ((a === x && b === y) || (a === y && b === x)) return p;
  }
  return null;
}

/** Soroswap's fee, in basis points of what goes in, on every hop. */
export const POOL_FEE_BPS = 30n;

/** How much of B goes with `amountA` of A at the pool's price: Soroswap's own `quote`. */
export function pairedAmount(amountA: bigint, reserveA: bigint, reserveB: bigint): bigint {
  if (amountA <= 0n || reserveA <= 0n || reserveB <= 0n) return 0n;
  return (amountA * reserveB) / reserveA;
}

/** The share a deposit mints: the smaller of the two sides' proportions of what is there. */
export function sharesFor(
  amount0: bigint,
  amount1: bigint,
  reserve0: bigint,
  reserve1: bigint,
  totalSupply: bigint,
): bigint {
  if (reserve0 <= 0n || reserve1 <= 0n || totalSupply <= 0n) return 0n;
  const a = (amount0 * totalSupply) / reserve0;
  const b = (amount1 * totalSupply) / reserve1;
  // biome-ignore lint/complexity/useMathMinMax: Math.min does not take a BigInt.
  return a < b ? a : b;
}

/** What `shares` of the pool would withdraw today, each side. */
export function amountsFor(
  shares: bigint,
  reserve0: bigint,
  reserve1: bigint,
  totalSupply: bigint,
): [bigint, bigint] {
  if (shares <= 0n || totalSupply <= 0n) return [0n, 0n];
  return [(shares * reserve0) / totalSupply, (shares * reserve1) / totalSupply];
}

/**
 * How far a trade's price falls short of the pools' price before it, in basis points, with the fee
 * left out: `spotOut` is what `amountIn` would buy at the price now (reserves only), `quotedOut`
 * what the router says it buys, and the fee on each of `hops` is taken off the first.
 */
export function priceImpactBps(spotOut: bigint, quotedOut: bigint, hops: number): bigint {
  if (spotOut <= 0n) return 0n;
  let afterFee = spotOut;
  for (let i = 0; i < hops; i++) afterFee = (afterFee * (10_000n - POOL_FEE_BPS)) / 10_000n;
  if (quotedOut >= afterFee) return 0n;
  return ((afterFee - quotedOut) * 10_000n) / afterFee;
}

/** `amountIn` along `reserves` (in, out per hop) at the price now: no fee, no slippage. */
export function spotOut(amountIn: bigint, hops: readonly (readonly [bigint, bigint])[]): bigint {
  let x = amountIn;
  for (const [rin, rout] of hops) {
    if (rin <= 0n) return 0n;
    x = (x * rout) / rin;
  }
  return x;
}

/** `amount` less `bps` basis points: the least a swap, a deposit or a withdrawal may land. */
export const lessBps = (amount: bigint, bps: bigint) => (amount * (10_000n - bps)) / 10_000n;

/** What a constant-product pool pays for `amountIn`, after its 0.3% fee: Soroswap's own sum. */
export function amountOut(amountIn: bigint, reserveIn: bigint, reserveOut: bigint): bigint {
  if (amountIn <= 0n || reserveIn <= 0n || reserveOut <= 0n) return 0n;
  const withFee = amountIn * (10_000n - POOL_FEE_BPS);
  return (withFee * reserveOut) / (reserveIn * 10_000n + withFee);
}

/** The whole square root of `n`, by Newton's method: BigInt has none. */
export function isqrt(n: bigint): bigint {
  if (n < 0n) throw new Error("isqrt of a negative number");
  if (n < 2n) return n;
  let x = n;
  let y = (x + 1n) / 2n;
  while (y < x) {
    x = y;
    y = (x + n / x) / 2n;
  }
  return x;
}

/**
 * How much of `amountIn` to swap through the pool so that what is left and what the swap pays are
 * in the pool's new ratio, and both go in whole. Swapping half is not it: the swap itself moves the
 * price and pays its fee. With a fee f (0.3%), the swap s solves
 * (1 - f)·s² + (2 - f)·r·s - r·a = 0, for reserve r of the asset going in.
 */
export function rebalanceSwap(amountIn: bigint, reserveIn: bigint): bigint {
  if (amountIn <= 0n || reserveIn <= 0n) return 0n;
  const D = 10_000n;
  const keep = D - POOL_FEE_BPS; // 9970
  const b = (2n * D - POOL_FEE_BPS) * reserveIn; // (2 - f)·r, over D
  // s = (-b + sqrt(b² + 4·(1 - f)·r·a)) / (2·(1 - f)), every term over D.
  return (isqrt(b * b + 4n * keep * D * reserveIn * amountIn) - b) / (2n * keep);
}

/**
 * What it takes to move a constant-product pool's price (quote per base) by `moveBps`: up, by
 * buying `base` out of it with `quote`; down, by selling `base` into it for `quote`. Both are
 * positive, and the side paid in carries the pool's fee. The price goes as quote / base and the
 * product stays, so the base reserve after is base / sqrt(1 + move).
 */
export function depthAt(
  reserveBase: bigint,
  reserveQuote: bigint,
  moveBps: bigint,
): { base: bigint; quote: bigint } {
  const D = 10_000n;
  if (reserveBase <= 0n || reserveQuote <= 0n || moveBps === 0n || moveBps <= -D) {
    return { base: 0n, quote: 0n };
  }
  const baseAfter = isqrt((reserveBase * reserveBase * D) / (D + moveBps));
  const quoteAfter = (reserveBase * reserveQuote) / baseAfter;
  const withFee = (x: bigint) => (x * D) / (D - POOL_FEE_BPS);
  return moveBps > 0n
    ? { base: reserveBase - baseAfter, quote: withFee(quoteAfter - reserveQuote) }
    : { base: withFee(baseAfter - reserveBase), quote: reserveQuote - quoteAfter };
}
