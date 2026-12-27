import { type SwapAsset, TESTNET } from "@eldia/stellar";
import { xdr } from "@stellar/stellar-sdk";
import { read } from "./chain";

/**
 * The market's own price, beside the pool's. A testnet pool is priced by whoever traded it last,
 * and nobody on testnet trades it back to the market, so its price drifts (XLM and EURC both sit far
 * from where the world prices them). Reflector's testnet oracle publishes the market's prices, so
 * the screen can say how far a pool is from them. It is a reference and nothing more: a swap still
 * pays what the pool pays, and the screens never quote this as what you will get.
 */

/** The assets the oracle prices that an account here can hold, by the oracle's own symbol. */
export const REFERENCE_SYMBOL: Partial<Record<SwapAsset, string>> = {
  usdc: "USDC",
  xlm: "XLM",
  eurc: "EURC",
};

/** The oracle's prices have 14 decimals; ours, like USDC, have 7. */
const ORACLE_DECIMALS = 14n;
const OUR_DECIMALS = 7n;
/** A price older than this is not shown: the oracle updates every five minutes. */
const STALE_SECS = 30 * 60;

export type Reference = {
  /** Dollars per whole unit in 7-decimal base units, or null when the oracle has none fresh. */
  prices: Partial<Record<SwapAsset, string | null>>;
  /** When the oracle last priced them, ISO, or null. */
  at: string | null;
  source: "reflector";
};

/** An oracle price (14 decimals) in our 7, and whether it is fresh at `nowSecs`. Pure. */
export function referencePrice(
  raw: { price: bigint; timestamp: bigint } | null | undefined,
  nowSecs: number,
): bigint | null {
  if (!raw) return null;
  if (nowSecs - Number(raw.timestamp) > STALE_SECS) return null;
  return raw.price / 10n ** (ORACLE_DECIMALS - OUR_DECIMALS);
}

/** Reflector's `Asset::Other(Symbol)`. */
const other = (symbol: string) =>
  xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Other"), xdr.ScVal.scvSymbol(symbol)]);

let cached: { at: number; value: Reference } | null = null;
const TTL_MS = 60_000;

/** The oracle's last prices, read at most once a minute. A failed read is no reference, not an error. */
export async function referencePrices(): Promise<Reference> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.value;
  const now = Math.floor(Date.now() / 1000);
  const entries = await Promise.all(
    Object.entries(REFERENCE_SYMBOL).map(async ([asset, symbol]) => {
      try {
        const raw = (await read(TESTNET.reflector_market_oracle, "lastprice", [
          other(symbol as string),
        ])) as { price: bigint; timestamp: bigint } | null;
        return [asset, raw] as const;
      } catch {
        return [asset, null] as const;
      }
    }),
  );
  const stamps = entries.map(([, r]) => (r ? Number(r.timestamp) : 0)).filter((t) => t > 0);
  const value: Reference = {
    prices: Object.fromEntries(
      entries.map(([a, r]) => [a, referencePrice(r, now)?.toString() ?? null]),
    ),
    at: stamps.length ? new Date(Math.max(...stamps) * 1000).toISOString() : null,
    source: "reflector",
  };
  cached = { at: Date.now(), value };
  return value;
}
