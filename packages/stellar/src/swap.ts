import { TESTNET } from "./deployments";
import { poolsOf } from "./pools";

/**
 * What the owner can swap between, and the way each swap goes through Soroswap.
 *
 * Each asset has its own pool against one other (`POOLS` in `pools.ts`), and a swap follows the
 * fewest pools between two assets. EURC trades on Soroswap testnet against XLM only: the
 * USDC/EURC pair there was made by someone else at about 8,400 USDC to the euro, while the
 * XLM/EURC pair was brought to the euro's price (`apps/stellar-demo/src/eurc-pool.ts`). AQUA, GOLD
 * and USTRY each have a pool against Circle's USDC, the deepest of the factory's pairs that do. So
 * USDC and EURC meet at XLM, and AQUA and XLM at USDC. The relayer pays only for these paths, and
 * the API's quote and the app's call read them here, so the three cannot disagree.
 */
export const SWAP_ASSETS = ["usdc", "xlm", "eurc", "aqua", "gold", "ustry"] as const;
export type SwapAsset = (typeof SWAP_ASSETS)[number];

/** Each asset's code, as a wallet shows it. */
export const SWAP_NAME = {
  usdc: "USDC",
  xlm: "XLM",
  eurc: "EURC",
  aqua: "AQUA",
  gold: "GOLD",
  ustry: "USTRY",
} as const satisfies Record<SwapAsset, string>;
export type AssetCode = (typeof SWAP_NAME)[SwapAsset];

export const isSwapAsset = (s: unknown): s is SwapAsset =>
  typeof s === "string" && (SWAP_ASSETS as readonly string[]).includes(s);

type Ids = typeof TESTNET;

/** The asset's token contract (its Stellar Asset Contract). */
export const sacOf = (a: SwapAsset, d: Ids = TESTNET): string =>
  ({
    usdc: d.usdc_sac,
    xlm: d.xlm_sac,
    eurc: d.eurc_sac,
    aqua: d.aqua_sac,
    gold: d.gold_sac,
    ustry: d.ustry_sac,
  })[a];

/** The asset a token contract is, or null when it is none of ours. */
export const assetOfSac = (id: unknown, d: Ids = TESTNET): SwapAsset | null =>
  SWAP_ASSETS.find((a) => sacOf(a, d) === id) ?? null;

/** The assets one pool away from `at`. */
const neighbours = (at: SwapAsset, pools: ReturnType<typeof poolsOf>): SwapAsset[] =>
  pools.flatMap((p) =>
    p.assets[0] === at ? [p.assets[1]] : p.assets[1] === at ? [p.assets[0]] : [],
  );

/** The assets a swap passes through, in order: the fewest pools from one to the other. */
export function swapRoute(from: SwapAsset, to: SwapAsset): SwapAsset[] {
  if (from === to) throw new Error("a swap is between two different assets");
  const pools = poolsOf();
  const came = new Map<SwapAsset, SwapAsset | null>([[from, null]]);
  const queue: SwapAsset[] = [from];
  while (queue.length) {
    const at = queue.shift() as SwapAsset;
    if (at === to) break;
    for (const next of neighbours(at, pools)) {
      if (came.has(next)) continue;
      came.set(next, at);
      queue.push(next);
    }
  }
  if (!came.has(to)) throw new Error(`no pools join ${from} and ${to}`);
  const route: SwapAsset[] = [];
  for (let at: SwapAsset | null = to; at; at = came.get(at) ?? null) route.unshift(at);
  return route;
}

/** The route as the router's `path`: contract ids. */
export const swapPath = (from: SwapAsset, to: SwapAsset, d: Ids = TESTNET): string[] =>
  swapRoute(from, to).map((a) => sacOf(a, d));

/** Whether `path` is exactly one of the routes above, in either direction. */
export function isSwapPath(path: unknown, d: Ids = TESTNET): boolean {
  if (!Array.isArray(path)) return false;
  return SWAP_ASSETS.some((from) =>
    SWAP_ASSETS.some(
      (to) =>
        from !== to &&
        (() => {
          const p = swapPath(from, to, d);
          return p.length === path.length && p.every((x, i) => x === path[i]);
        })(),
    ),
  );
}
