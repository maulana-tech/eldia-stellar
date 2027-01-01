import { describe, expect, test } from "bun:test";
import { POOLS } from "@eldia/stellar";
import { Contract, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import type { StoredEvent } from "../src/eventStore";
import {
  accountTrades,
  candles,
  DAY,
  executionPrice,
  marketPriceCandles,
  marketTrades,
  noReserves,
  ONE,
  POOL_ASSETS,
  type PoolEvent,
  parsePoolEvent,
  poolActivity,
  poolPrice,
  poolStats,
  pricesOf,
  statesOf,
  twap,
} from "../src/marketRules";

const ACC = "CC2IVOQS2UTTWPGNREG22ILBRW4JUW2V4LGN3ND6SU53C4EIBXSGTPRQ";
const OTHER = "GAR56X3CUBCEGDKZYVO23X2LN76LHNH3JIT5SIBH6GO7X7CMTAO4SEE6";
const T0 = Date.parse("2026-12-20T00:00:00Z");
const H = 60 * 60_000;

let n = 0;
const at = (ms: number) => ({
  ledger: 1000 + Math.floor(ms / 5000),
  at: ms,
  id: `${++n}`.padStart(6, "0"),
});
const sync = (pool: "usdc-xlm" | "xlm-eurc", ms: number, r0: bigint, r1: bigint, tx = `s${n}`) =>
  ({ pool, kind: "sync", tx, r0, r1, ...at(ms) }) as PoolEvent;
const swap = (
  pool: "usdc-xlm" | "xlm-eurc",
  ms: number,
  a: { in0?: bigint; in1?: bigint; out0?: bigint; out1?: bigint },
  to: string,
  tx: string,
) =>
  ({
    pool,
    kind: "swap",
    tx,
    in0: a.in0 ?? 0n,
    in1: a.in1 ?? 0n,
    out0: a.out0 ?? 0n,
    out1: a.out1 ?? 0n,
    to,
    ...at(ms),
  }) as PoolEvent;

describe("reading pair events", () => {
  test("the pools' asset order matches the shared list", () => {
    for (const p of POOLS) expect(POOL_ASSETS[p.id]).toEqual(p.assets);
  });

  test("a swap, a sync and a deposit are read; other events are not", () => {
    const ev = (kind: string, value: Record<string, unknown>): StoredEvent => ({
      id: "1",
      ledger: 5,
      ledgerClosedAt: "2026-12-20T10:46:21Z",
      txHash: "ab",
      contractId: new Contract(POOLS[0]?.pair ?? ""),
      topic: [xdr.ScVal.scvString("SoroswapPair"), xdr.ScVal.scvSymbol(kind)],
      value: nativeToScVal(value, {
        type: Object.fromEntries(
          Object.keys(value).map((k) => [k, ["symbol", k === "to" ? "address" : "i128"]]),
        ),
      }),
    });
    const s = parsePoolEvent(
      "usdc-xlm",
      ev("swap", {
        amount_0_in: 2572442690n,
        amount_0_out: 0n,
        amount_1_in: 0n,
        amount_1_out: 4415621625n,
        to: ACC,
      }),
    );
    expect(s).toMatchObject({
      kind: "swap",
      in0: 2572442690n,
      out1: 4415621625n,
      to: ACC,
      tx: "ab",
    });
    expect(s?.at).toBe(Date.parse("2026-12-20T10:46:21Z"));
    const y = parsePoolEvent("usdc-xlm", ev("sync", { new_reserve_0: 9n, new_reserve_1: 16n }));
    expect(y).toMatchObject({ kind: "sync", r0: 9n, r1: 16n });
    const d = parsePoolEvent(
      "usdc-xlm",
      ev("deposit", {
        amount_0: 2n,
        amount_1: 3n,
        liquidity: 4n,
        new_reserve_0: 5n,
        new_reserve_1: 6n,
        to: OTHER,
      }),
    );
    expect(d).toMatchObject({ kind: "deposit", a0: 2n, a1: 3n, liquidity: 4n, to: OTHER });
    expect(parsePoolEvent("usdc-xlm", ev("skim", { new_reserve_0: 1n }))).toBeNull();
    const burn = ev("swap", { new_reserve_0: 1n });
    burn.topic = [xdr.ScVal.scvSymbol("burn"), xdr.ScVal.scvSymbol("x")];
    expect(parsePoolEvent("usdc-xlm", burn)).toBeNull();
  });
});

describe("prices", () => {
  test("XLM is priced from USDC/XLM, EURC through XLM, and AQUA, GOLD, USTRY from USDC", () => {
    // 1,000 USDC and 2,500 XLM: 0.40 USDC per XLM. 10 EURC and 30 XLM: 3 XLM per EURC, 1.20 USD.
    // 100 USDC and 50,000 AQUA: 0.002. 2 GOLD and 8,000 USDC (GOLD is token_0 there): 4,000.
    const p = pricesOf({
      ...noReserves(),
      "usdc-xlm": [1000n * ONE, 2500n * ONE],
      "xlm-eurc": [10n * ONE, 30n * ONE],
      "usdc-aqua": [100n * ONE, 50_000n * ONE],
      "usdc-gold": [2n * ONE, 8000n * ONE],
    });
    expect(p).toEqual({
      usdc: ONE,
      xlm: 4_000_000n,
      eurc: 12_000_000n,
      aqua: 20_000n,
      gold: 4000n * ONE,
      ustry: null,
    });
    expect(poolPrice("xlm-eurc", [10n * ONE, 30n * ONE])).toBe(3n * ONE);
    expect(poolPrice("usdc-gold", [2n * ONE, 8000n * ONE])).toBe(4000n * ONE);
    expect(pricesOf({ ...noReserves(), "xlm-eurc": [1n, 1n] }).eurc).toBeNull();
  });
});

describe("a week of one pool", () => {
  n = 0;
  const evs: PoolEvent[] = [
    sync("usdc-xlm", T0, 1000n * ONE, 2500n * ONE),
    // Someone sells 100 XLM, then the account buys XLM with 40 USDC, then the price moves.
    sync("usdc-xlm", T0 + 2 * H, 961n * ONE, 2600n * ONE, "t1"),
    swap("usdc-xlm", T0 + 2 * H, { in1: 100n * ONE, out0: 39n * ONE }, OTHER, "t1"),
    sync("usdc-xlm", T0 + 6 * DAY, 1001n * ONE, 2500n * ONE, "t2"),
    swap("usdc-xlm", T0 + 6 * DAY, { in0: 40n * ONE, out1: 100n * ONE }, ACC, "t2"),
  ];
  const states = statesOf(evs);
  const now = T0 + 6 * DAY + 12 * H;

  test("volume is each swap's USDC leg, in or out; fees are 0.3% of it", () => {
    const st = poolStats("usdc-xlm", evs, states, 2002n * ONE, now);
    // 100 XLM sold for 39 USDC, then 40 USDC in for 100 XLM.
    expect(st.volume7dUsd).toBe(79n * ONE);
    expect(st.volume24hUsd).toBe(40n * ONE);
    expect(st.fees7dUsd).toBe((79n * ONE * 30n) / 10_000n);
    expect(st.swaps7d).toBe(2);
    expect(st.since).toBe(T0);
    // 0.237 USD of fees over 6.5 days, a year at that pace, over 2,002 USD.
    const window = BigInt(now - T0);
    expect(st.aprBps).toBe((st.fees7dUsd * 10_000n * BigInt(365 * DAY)) / (2002n * ONE * window));
    expect(st.lastTrade).toMatchObject({ tx: "t2", side: "buy", price: 4_000_000n });
  });

  test("the LPs' fees stay in the asset that went in, a day's fees and every swap counted", () => {
    const st = poolStats("usdc-xlm", evs, states, 2002n * ONE, now);
    // 0.3% of the 40 USDC in, and of the 100 XLM in.
    expect(st.lpFees7d).toEqual([(40n * ONE * 30n) / 10_000n, (100n * ONE * 30n) / 10_000n]);
    expect(st.fees24hUsd).toBe((40n * ONE * 30n) / 10_000n);
    expect(st.swapsAll).toBe(2);
    expect(poolStats("usdc-xlm", evs, states, 2002n * ONE, T0 + 30 * DAY).swapsAll).toBe(2);
  });

  test("a short window's average price is the price that held through it", () => {
    const st = poolStats("usdc-xlm", evs, states, 2002n * ONE, now);
    // Nothing moved in the last 12 hours, so the short windows are the price after t2: 1001/2500.
    const p = (1001n * ONE) / 2500n;
    expect(st.twaps).toMatchObject({ "5m": p, "30m": p, "1h": p });
    // The day reaches back 12 hours before t2, at 961/2600, so it is half of each.
    const before = (961n * ONE) / 2600n;
    expect(st.twaps["24h"]).toBe((before * BigInt(12 * H) + p * BigInt(12 * H)) / BigInt(24 * H));
  });

  test("the pool's activity is every swap, newest first, buy or sell by its base asset", () => {
    const act = poolActivity("usdc-xlm", evs, states, 10);
    expect(act.map((a) => [a.tx, a.kind])).toEqual([
      ["t2", "buy"],
      ["t1", "sell"],
    ]);
    expect(act[0]).toMatchObject({
      amounts: [40n * ONE, 100n * ONE],
      valueUsd: 40n * ONE,
      to: ACC,
    });
    expect(act[1]).toMatchObject({ amounts: [39n * ONE, 100n * ONE], valueUsd: 39n * ONE });
    expect(poolActivity("usdc-xlm", evs, states, 1)).toHaveLength(1);
    expect(poolActivity("xlm-eurc", evs, states, 10)).toEqual([]);
  });

  test("older than seven days is not counted", () => {
    const st = poolStats("usdc-xlm", evs, states, 2002n * ONE, T0 + 8 * DAY + 3 * H);
    expect(st.volume7dUsd).toBe(40n * ONE);
  });

  test("an hour of data is not annualised", () => {
    const one = evs.slice(0, 1);
    expect(poolStats("usdc-xlm", one, statesOf(one), ONE, T0 + 30 * 60_000).aprBps).toBeNull();
    expect(poolStats("usdc-xlm", evs, states, 0n, now).aprBps).toBeNull();
  });

  test("the time-weighted price weighs each price by how long it held", () => {
    // 0.40 for 2 hours, then 961/2600 for 2 hours.
    const p2 = (961n * ONE * ONE) / (2600n * ONE);
    expect(twap("usdc-xlm", states, T0, T0 + 4 * H)).toBe((4_000_000n * 2n + p2 * 2n) / 4n);
    expect(twap("usdc-xlm", states, T0 - 2 * H, T0)).toBeNull();
  });

  test("candles carry the last close through a quiet bucket and invent nothing before", () => {
    const cs = candles((s) => s.prices.xlm, "usdc-xlm", evs, states, "7d", now);
    expect(cs[0]?.t).toBe(T0);
    // The first bucket opens at 0.40 and closes after someone's sale at 961/2600.
    expect(cs[0]?.open).toBe(4_000_000n);
    expect(cs[0]?.close).toBe((961n * ONE * ONE) / (2600n * ONE));
    // Every 8 hours from the first event to now.
    expect(cs.length).toBe(Math.floor((now - T0) / (8 * H)) + 1);
    const quiet = cs[5];
    expect(quiet?.open).toBe(quiet?.close);
    expect(quiet?.volumeUsd).toBe(0n);
    const total = cs.reduce((a, c) => a + c.volumeUsd, 0n);
    expect(total).toBe(79n * ONE);
    expect(cs[cs.length - 1]?.close).toBe((1001n * ONE * ONE) / (2500n * ONE));
    expect(candles((s) => s.prices.xlm, "usdc-xlm", [], [], "1d", now)).toEqual([]);
  });

  test("a market's trades are the pool's swaps, newest first, priced from their own amounts", () => {
    const t = marketTrades("xlm", evs, states, 10);
    expect(t.map((x) => x.tx)).toEqual(["t2", "t1"]);
    expect(t[0]).toMatchObject({ side: "buy", baseAmount: 100n * ONE, priceUsd: 4_000_000n });
    expect(t[1]).toMatchObject({ side: "sell", baseAmount: 100n * ONE, priceUsd: 3_900_000n });
    expect(executionPrice(evs[2] as never)).toBe(3_900_000n);
    expect(marketTrades("xlm", evs, states, 1)).toHaveLength(1);
  });
});

describe("an account's trades", () => {
  test("a swap through XLM is one trade from the first hop's input to the last hop's output", () => {
    n = 0;
    const evs: PoolEvent[] = [
      sync("usdc-xlm", T0, 1000n * ONE, 2500n * ONE),
      sync("xlm-eurc", T0, 10n * ONE, 30n * ONE),
      // One transaction: 12 USDC to the XLM/EURC pair as 30 XLM, then 30 XLM to the account as 5 EURC.
      swap("usdc-xlm", T0 + H, { in0: 12n * ONE, out1: 30n * ONE }, POOLS[1]?.pair ?? "", "multi"),
      swap("xlm-eurc", T0 + H, { in1: 30n * ONE, out0: 5n * ONE }, ACC, "multi"),
      // Someone else's swap, and a direct one of the account's.
      swap("usdc-xlm", T0 + 2 * H, { in0: ONE, out1: 2n * ONE }, OTHER, "other"),
      swap("usdc-xlm", T0 + 3 * H, { in1: 10n * ONE, out0: 4n * ONE }, ACC, "direct"),
    ];
    const t = accountTrades(ACC, evs, statesOf(evs));
    expect(t).toHaveLength(2);
    expect(t[0]).toMatchObject({
      tx: "direct",
      from: "xlm",
      to: "usdc",
      hops: 1,
      amountIn: 10n * ONE,
    });
    expect(t[1]).toMatchObject({
      tx: "multi",
      from: "usdc",
      to: "eurc",
      amountIn: 12n * ONE,
      amountOut: 5n * ONE,
      hops: 2,
      valueUsd: 12n * ONE,
    });
  });
});

describe("the market's own price as candles", () => {
  const M = 60_000;
  // Reflector every five minutes over one hour: rising, with one low dip.
  const pts = Array.from({ length: 12 }, (_, i) => ({
    at: T0 + i * 5 * M,
    price: i === 7 ? 1_000_000n : 1_060_000n + BigInt(i) * 1_000n,
  }));

  test("a bucket is the first, highest, lowest and last price in it, with no volume", () => {
    const cs = marketPriceCandles(pts, "1d", T0 + 60 * M);
    expect(cs.length).toBe(2);
    expect(cs[0]).toMatchObject({
      t: T0,
      open: 1_060_000n,
      high: 1_071_000n,
      low: 1_000_000n,
      close: 1_071_000n,
      volumeUsd: 0n,
    });
    // The next hour has no price yet: it carries the close.
    expect(cs[1]).toMatchObject({ open: 1_071_000n, close: 1_071_000n });
  });

  test("five-minute buckets in an hour, in any order, and nothing before the first price", () => {
    const cs = marketPriceCandles([...pts].reverse(), "1h", T0 + 59 * M);
    expect(cs.length).toBe(12);
    expect(cs[0]?.t).toBe(T0);
    expect(cs[7]?.low).toBe(1_000_000n);
    expect(marketPriceCandles([], "1h", T0)).toEqual([]);
  });
});
