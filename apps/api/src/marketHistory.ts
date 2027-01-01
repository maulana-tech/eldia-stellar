import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { SwapAsset } from "@eldia/stellar";
import { nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { read } from "./chain";
import { dep } from "./env";
import type { MarketPoint } from "./marketRules";
import { REFERENCE_SYMBOL } from "./reference";

/**
 * The market's own price over time, for Trade's Market chart. Reflector's testnet oracle publishes
 * a price every five minutes and keeps about the last 21 hours of them. This copies those at start
 * and every new one after, so the chart reaches back to when the API first read it. It is the
 * oracle's figure, kept as it was published: nothing here is made up or smoothed.
 *
 * SQLite, a table of its own beside the events (`EVENTS_DB_PATH`); memory under `bun test`.
 */

const FIVE_MIN = 300;
/** Reflector's prices have 14 decimals; ours have 7. */
const SCALE = 10n ** 7n;

type Store = {
  put(symbol: string, at: number, price: bigint): void;
  since(symbol: string, at: number): MarketPoint[];
  has(symbol: string, at: number): boolean;
};

function open(path: string): Store {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path, { create: true });
  db.run("PRAGMA journal_mode = WAL");
  db.run(`CREATE TABLE IF NOT EXISTS market_prices (
    symbol TEXT NOT NULL, at INTEGER NOT NULL, price TEXT NOT NULL, PRIMARY KEY (symbol, at))`);
  const put = db.query("INSERT OR IGNORE INTO market_prices VALUES (?, ?, ?)");
  const since = db.query<{ at: number; price: string }, [string, number]>(
    "SELECT at, price FROM market_prices WHERE symbol = ? AND at >= ? ORDER BY at",
  );
  const has = db.query<{ n: number }, [string, number]>(
    "SELECT COUNT(*) AS n FROM market_prices WHERE symbol = ? AND at = ?",
  );
  return {
    put: (symbol, at, price) => put.run(symbol, at, price.toString()),
    since: (symbol, at) => since.all(symbol, at).map((r) => ({ at: r.at, price: BigInt(r.price) })),
    has: (symbol, at) => (has.get(symbol, at)?.n ?? 0) > 0,
  };
}

const store = open(
  process.env.EVENTS_DB_PATH === ":memory:" || process.env.NODE_ENV === "test"
    ? ":memory:"
    : (process.env.EVENTS_DB_PATH ?? "data/events.db"),
);

const asset = (symbol: string) =>
  xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Other"), xdr.ScVal.scvSymbol(symbol)]);

type Raw = { price: bigint; timestamp: bigint } | null;

/** The oracle's price at `ts` (seconds), or null when it keeps none for then. */
async function priceAt(symbol: string, ts: number): Promise<Raw> {
  return (await read(dep.reflector_market_oracle, "price", [
    asset(symbol),
    nativeToScVal(BigInt(ts), { type: "u64" }),
  ])) as Raw;
}

const keep = (symbol: string, r: NonNullable<Raw>) =>
  store.put(symbol, Number(r.timestamp) * 1000, r.price / SCALE);

/** Every five-minute price the oracle still keeps that is not here yet, newest first. */
async function backfill(symbol: string): Promise<number> {
  const last = Number(await read(dep.reflector_market_oracle, "last_timestamp", []));
  let got = 0;
  let misses = 0;
  // About 21 hours are kept; a day is the most to look for, a few at a time.
  for (let ts = last; ts > last - 24 * 3600 && misses < 2; ts -= FIVE_MIN * 6) {
    const batch = [0, 1, 2, 3, 4, 5].map((k) => ts - k * FIVE_MIN);
    const found = await Promise.all(
      batch.map(async (t) => {
        if (store.has(symbol, t * 1000)) return true;
        const r = await priceAt(symbol, t).catch(() => null);
        if (!r) return false;
        keep(symbol, r);
        got++;
        return true;
      }),
    );
    misses = found.some(Boolean) ? 0 : misses + 1;
  }
  return got;
}

/** The latest price, kept. */
async function latest(symbol: string): Promise<void> {
  const r = (await read(dep.reflector_market_oracle, "lastprice", [asset(symbol)])) as Raw;
  if (r) keep(symbol, r);
}

/** The market's kept prices from `sinceMs`, for a swap asset the oracle prices, or null. */
export function marketPrices(market: SwapAsset, sinceMs: number): MarketPoint[] | null {
  const symbol = REFERENCE_SYMBOL[market];
  return symbol ? store.since(symbol, sinceMs) : null;
}

/** Fills in what the oracle keeps, then reads each new price as it comes. */
export function startMarketHistory(everyMs = 5 * 60_000): () => void {
  const symbols = ["XLM", "EURC"];
  void (async () => {
    for (const s of symbols) {
      const n = await backfill(s).catch(() => 0);
      if (n) console.log(`market history: ${n} of Reflector's ${s} prices kept`);
    }
  })();
  const timer = setInterval(() => {
    for (const s of symbols) void latest(s).catch(() => {});
  }, everyMs);
  return () => clearInterval(timer);
}
