import { TESTNET } from "./deployments";

/**
 * What the owner can swap between, and the way each swap goes through Soroswap.
 *
 * EURC trades on Soroswap testnet against XLM only: the USDC/EURC pair there was made by someone
 * else at about 8,400 USDC to the euro, and fixing it would take hundreds of EURC, while the
 * XLM/EURC pair was brought to the euro's price (`apps/stellar-demo/src/eurc-pool.ts`). So USDC and
 * EURC swap through XLM, two hops in one call. The relayer pays only for these paths, and the API's
 * quote and the app's call read them here, so the three cannot disagree.
 */
export const SWAP_ASSETS = ["usdc", "xlm", "eurc"] as const;
export type SwapAsset = (typeof SWAP_ASSETS)[number];

export const SWAP_NAME: Record<SwapAsset, "USDC" | "XLM" | "EURC"> = {
  usdc: "USDC",
  xlm: "XLM",
  eurc: "EURC",
};

export const isSwapAsset = (s: unknown): s is SwapAsset =>
  typeof s === "string" && (SWAP_ASSETS as readonly string[]).includes(s);

type Ids = { usdc_sac: string; xlm_sac: string; eurc_sac: string };
const idOf = (a: SwapAsset, d: Ids) =>
  a === "usdc" ? d.usdc_sac : a === "xlm" ? d.xlm_sac : d.eurc_sac;

/** The assets a swap passes through, in order: USDC and EURC meet at XLM. */
export function swapRoute(from: SwapAsset, to: SwapAsset): SwapAsset[] {
  if (from === to) throw new Error("a swap is between two different assets");
  return from !== "xlm" && to !== "xlm" ? [from, "xlm", to] : [from, to];
}

/** The route as the router's `path`: contract ids. */
export const swapPath = (from: SwapAsset, to: SwapAsset, d: Ids = TESTNET): string[] =>
  swapRoute(from, to).map((a) => idOf(a, d));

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
