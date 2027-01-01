// The Soroswap pools as the Trade, Pools and Portfolio screens read them. Each pool's events are
// kept like an account's (`events` in `reads.ts`, key `pool:<pair>`), so the history reaches back
// to when the API first read the pool and the RPC's seven days only limit the first read. Reserves
// and supply are read live. The arithmetic is `marketRules.ts`.

import {
  amountsFor,
  marketPool,
  type PoolId,
  poolsOf,
  SWAP_ASSETS,
  type SwapAsset,
  scAddr,
} from "@eldia/stellar";
import { xdr } from "@stellar/stellar-sdk";
import { read } from "./chain";
import { dep } from "./env";
import { isTestTrader } from "./marketBot";
import {
  accountTrades,
  candles,
  type MarketTrade,
  marketTrades,
  noReserves,
  POOL_ASSETS,
  type PoolEvent,
  type Prices,
  parsePoolEvent,
  poolActivity,
  poolPrice,
  poolStats,
  pricesOf,
  type Range,
  type Reserves,
  type State,
  statesOf,
  usd,
} from "./marketRules";
import { events } from "./reads";
import { referencePrices } from "./reference";

const pools = () => poolsOf(dep);

/** Read at most this often; a screen polling every few seconds then costs one RPC read. */
const FRESH_MS = 15_000;

function memo<T>(f: () => Promise<T>): () => Promise<T> {
  let at = 0;
  let last: Promise<T> | null = null;
  return () => {
    if (last && Date.now() - at < FRESH_MS) return last;
    at = Date.now();
    last = f().catch((err) => {
      last = null;
      throw err;
    });
    return last;
  };
}

// Soroswap names its pair events with a string, not a symbol: a symbol filter matches nothing.
const topic = xdr.ScVal.scvString("SoroswapPair").toXDR("base64");

const allEvents = memo(async (): Promise<PoolEvent[]> => {
  const lists = await Promise.all(
    pools().map(async (p) => {
      const evs = await events(`pool:${p.pair}`, [
        { type: "contract", contractIds: [p.pair], topics: [[topic, "*"]] },
      ]);
      return evs.map((e) => parsePoolEvent(p.id, e)).filter((e): e is PoolEvent => e !== null);
    }),
  );
  return lists.flat();
});

type Live = { reserves: Reserves; supply: Record<PoolId, bigint> };

const live = memo(async (): Promise<Live> => {
  const reads = await Promise.all(
    pools().map(async (p) => {
      const [r, supply] = await Promise.all([
        read(p.pair, "get_reserves", []) as Promise<bigint[]>,
        read(p.pair, "total_supply", []) as Promise<bigint>,
      ]);
      return [p.id, [r[0] ?? 0n, r[1] ?? 0n] as const, supply] as const;
    }),
  );
  const reserves = noReserves();
  const supply = {} as Record<PoolId, bigint>;
  for (const [id, r, s] of reads) {
    reserves[id] = r;
    supply[id] = s;
  }
  return { reserves, supply };
});

async function read2(): Promise<{ evs: PoolEvent[]; states: State[]; now: Live }> {
  const [evs, now] = await Promise.all([allEvents(), live()]);
  // The live reserves close the series, so a chart ends at the price now even after a quiet hour.
  const states = statesOf(evs);
  states.push({
    at: Date.now(),
    ledger: Number.MAX_SAFE_INTEGER,
    id: "~",
    tx: "live",
    reserves: now.reserves,
    prices: pricesOf(now.reserves),
  });
  return { evs, states, now };
}

const s = (v: bigint | null) => (v === null ? null : v.toString());
/** Every asset's dollar price, as decimal strings (null where no pool has priced it). */
const pricesJson = (p: Prices) =>
  Object.fromEntries(SWAP_ASSETS.map((a) => [a, s(p[a])])) as Record<SwapAsset, string | null>;

function tvl(id: PoolId, r: Reserves) {
  const res = r[id];
  if (!res) return 0n;
  const p = pricesOf(r);
  const [a0, a1] = POOL_ASSETS[id];
  return (usd(a0, res[0], p) ?? 0n) + (usd(a1, res[1], p) ?? 0n);
}

/** Every pool, with what it holds, its price, and what its events say about the last week. */
export async function poolsView() {
  const { evs, states, now } = await read2();
  const t = Date.now();
  const prices = pricesOf(now.reserves);
  const rows = pools().map((p) => {
    const r = now.reserves[p.id] ?? [0n, 0n];
    const value = tvl(p.id, now.reserves);
    const st = poolStats(p.id, evs, states, value, t);
    return {
      id: p.id,
      pair: p.pair,
      assets: p.assets,
      reserves: [r[0].toString(), r[1].toString()],
      totalSupply: now.supply[p.id].toString(),
      feeBps: 30,
      price: s(poolPrice(p.id, now.reserves[p.id])),
      tvlUsd: value.toString(),
      volume24hUsd: st.volume24hUsd.toString(),
      volume7dUsd: st.volume7dUsd.toString(),
      fees24hUsd: st.fees24hUsd.toString(),
      fees7dUsd: st.fees7dUsd.toString(),
      lpFees7d: [st.lpFees7d[0].toString(), st.lpFees7d[1].toString()],
      swapsAll: st.swapsAll,
      aprBps: s(st.aprBps),
      since: st.since === null ? null : new Date(st.since).toISOString(),
      swaps7d: st.swaps7d,
      lastTrade: st.lastTrade && {
        at: new Date(st.lastTrade.at).toISOString(),
        tx: st.lastTrade.tx,
        price: s(st.lastTrade.price),
        side: st.lastTrade.side,
      },
      twap24h: s(st.twap24h),
      twaps: Object.fromEntries(Object.entries(st.twaps).map(([k, v]) => [k, s(v)])),
    };
  });
  const sum = (k: "tvlUsd" | "volume24hUsd" | "volume7dUsd" | "fees7dUsd") =>
    rows.reduce((a, r) => a + BigInt(r[k]), 0n).toString();
  return {
    pools: rows,
    totals: {
      tvlUsd: sum("tvlUsd"),
      volume24hUsd: sum("volume24hUsd"),
      volume7dUsd: sum("volume7dUsd"),
      fees7dUsd: sum("fees7dUsd"),
    },
    prices: pricesJson(prices),
    reference: await referencePrices(),
  };
}

const candleJson = (c: ReturnType<typeof candles>[number]) => ({
  t: new Date(c.t).toISOString(),
  open: c.open.toString(),
  high: c.high.toString(),
  low: c.low.toString(),
  close: c.close.toString(),
  volumeUsd: c.volumeUsd.toString(),
  tvlUsd: s(c.tvlUsd),
});

/** A pool's own price (XLM in USDC, EURC in XLM), volume and liquidity over `range`. */
export async function poolSeries(id: PoolId, range: Range) {
  const { evs, states } = await read2();
  const points = candles(
    (st) => poolPrice(id, st.reserves[id]),
    id,
    evs,
    states,
    range,
    Date.now(),
  );
  return { pool: id, range, points: points.map(candleJson) };
}

/** A market's dollar price and volume over `range`: XLM, or EURC through XLM. */
export async function marketCandles(market: SwapAsset, range: Range) {
  const { evs, states } = await read2();
  const pool = marketPool(market).id;
  const points = candles((st) => st.prices[market], pool, evs, states, range, Date.now());
  return { market, range, points: points.map(candleJson) };
}

const tradeJson = (t: MarketTrade) => ({
  tx: t.tx,
  at: new Date(t.at).toISOString(),
  side: t.side,
  baseAmount: t.baseAmount.toString(),
  priceUsd: s(t.priceUsd),
  valueUsd: t.valueUsd.toString(),
  /** Made by this API's own test trader (`marketBot.ts`), and shown as such. */
  testTrader: isTestTrader(t.to),
});

/** A pool's latest swaps, deposits and withdrawals, by anyone. */
export async function poolActivityView(id: PoolId, limit: number) {
  const { evs, states } = await read2();
  return {
    pool: id,
    activity: poolActivity(id, evs, states, limit).map((a) => ({
      tx: a.tx,
      at: new Date(a.at).toISOString(),
      kind: a.kind,
      amounts: [a.amounts[0].toString(), a.amounts[1].toString()],
      valueUsd: s(a.valueUsd),
      to: a.to,
    })),
  };
}

export async function marketTradesView(market: SwapAsset, limit: number) {
  const { evs, states } = await read2();
  return { market, trades: marketTrades(market, evs, states, limit).map(tradeJson) };
}

/**
 * An account's side of the pools: its swaps, its share of each pool read live, and its deposits
 * and withdrawals from the events.
 */
export async function accountMarket(account: string) {
  const { evs, states, now } = await read2();
  const prices = pricesOf(now.reserves);
  const shares = await Promise.all(
    pools().map((p) => read(p.pair, "balance", [scAddr(account)]) as Promise<bigint>),
  );
  const positions = pools().map((p, i) => {
    const shares_ = shares[i] ?? 0n;
    const r = now.reserves[p.id] ?? [0n, 0n];
    const supply = now.supply[p.id];
    const [a0, a1] = amountsFor(shares_, r[0], r[1], supply);
    const v0 = usd(p.assets[0], a0, prices);
    const v1 = usd(p.assets[1], a1, prices);
    return {
      pool: p.id,
      shares: shares_.toString(),
      totalSupply: supply.toString(),
      amounts: [a0.toString(), a1.toString()],
      valueUsd: v0 === null || v1 === null ? null : (v0 + v1).toString(),
    };
  });
  const liquidity = evs
    .filter(
      (e): e is Extract<PoolEvent, { kind: "deposit" | "withdraw" }> =>
        (e.kind === "deposit" || e.kind === "withdraw") && e.to === account,
    )
    .sort((a, b) => b.at - a.at)
    .map((e) => ({
      pool: e.pool,
      kind: e.kind,
      tx: e.tx,
      at: new Date(e.at).toISOString(),
      amounts: [e.a0.toString(), e.a1.toString()],
      shares: e.liquidity.toString(),
    }));
  const trades = accountTrades(account, evs, states).map((t) => ({
    tx: t.tx,
    at: new Date(t.at).toISOString(),
    from: t.from,
    to: t.to,
    amountIn: t.amountIn.toString(),
    amountOut: t.amountOut.toString(),
    hops: t.hops,
    valueUsd: s(t.valueUsd),
  }));
  return {
    positions,
    liquidity,
    trades,
    prices: pricesJson(prices),
  };
}

/** Read the pools every five minutes, so their history has no gap while nobody looks. */
export function startMarketIndexer(everyMs = 5 * 60_000): () => void {
  const sweep = () => void allEvents().catch(() => {});
  sweep();
  const timer = setInterval(sweep, everyMs);
  return () => clearInterval(timer);
}
