import { describe, expect, test } from "bun:test";
import {
  amountOut,
  amountsFor,
  depthAt,
  isMarket,
  isqrt,
  lessBps,
  MARKETS,
  marketPool,
  POOLS,
  pairedAmount,
  poolOfTokens,
  priceImpactBps,
  rebalanceSwap,
  sharesFor,
  spotOut,
  TESTNET,
} from "../src";

describe("pools", () => {
  test("both pools are found from their tokens, in either order, and nothing else is", () => {
    expect(poolOfTokens(TESTNET.usdc_sac, TESTNET.xlm_sac)?.id).toBe("usdc-xlm");
    expect(poolOfTokens(TESTNET.xlm_sac, TESTNET.usdc_sac)?.id).toBe("usdc-xlm");
    expect(poolOfTokens(TESTNET.eurc_sac, TESTNET.xlm_sac)?.id).toBe("xlm-eurc");
    expect(poolOfTokens(TESTNET.xlm_sac, TESTNET.eurc_sac)?.id).toBe("xlm-eurc");
    // Soroswap has a USDC/EURC pair at a price nobody should trade, so it is not ours.
    expect(poolOfTokens(TESTNET.usdc_sac, TESTNET.eurc_sac)).toBeNull();
    expect(poolOfTokens(TESTNET.usdc_sac, TESTNET.usdc_sac)).toBeNull();
    expect(poolOfTokens(TESTNET.aqua_sac, TESTNET.usdc_sac)?.id).toBe("usdc-aqua");
    expect(poolOfTokens(TESTNET.usdc_sac, TESTNET.gold_sac)?.id).toBe("usdc-gold");
    expect(poolOfTokens(TESTNET.ustry_sac, TESTNET.usdc_sac)?.id).toBe("usdc-ustry");
    // No pool joins two of the new assets, or one of them to XLM.
    expect(poolOfTokens(TESTNET.aqua_sac, TESTNET.xlm_sac)).toBeNull();
    expect(poolOfTokens(TESTNET.aqua_sac, TESTNET.gold_sac)).toBeNull();
    expect(POOLS.map((p) => p.pair)).toEqual([
      TESTNET.soroswap_usdc_xlm_pair,
      TESTNET.soroswap_xlm_eurc_pair,
      TESTNET.soroswap_usdc_aqua_pair,
      TESTNET.soroswap_usdc_gold_pair,
      TESTNET.soroswap_usdc_ustry_pair,
    ]);
  });

  test("every pool's base and quote are its two assets, and each asset prices in one pool", () => {
    for (const p of POOLS) {
      expect(new Set(p.assets)).toEqual(new Set([p.base, p.quote]));
      expect(marketPool(p.base).id).toBe(p.id);
    }
    expect(MARKETS).toEqual(["xlm", "eurc", "aqua", "gold", "ustry"]);
    expect(isMarket("usdc")).toBe(false);
    expect(isMarket("aqua")).toBe(true);
  });

  test("a deposit at the pool's price mints the same share from either side", () => {
    const [r0, r1, total] = [1_000_0000000n, 2_500_0000000n, 1_581_0000000n];
    const a0 = 10_0000000n;
    const a1 = pairedAmount(a0, r0, r1);
    expect(a1).toBe(25_0000000n);
    const shares = sharesFor(a0, a1, r0, r1, total);
    expect(shares).toBe((a0 * total) / r0);
    // Too much of one side mints only what the other side covers.
    expect(sharesFor(a0, a1 * 2n, r0, r1, total)).toBe(shares);
    // And withdrawing that share gives each side back, rounded down.
    const [b0, b1] = amountsFor(shares, r0 + a0, r1 + a1, total + shares);
    expect(b0 <= a0 && a0 - b0 <= 1n).toBe(true);
    expect(b1 <= a1 && a1 - b1 <= 3n).toBe(true);
  });

  test("an empty pool or a zero amount gives zero, never a division by zero", () => {
    expect(pairedAmount(5n, 0n, 10n)).toBe(0n);
    expect(sharesFor(1n, 1n, 0n, 1n, 1n)).toBe(0n);
    expect(amountsFor(1n, 1n, 1n, 0n)).toEqual([0n, 0n]);
    expect(spotOut(1n, [[0n, 5n]])).toBe(0n);
  });

  test("price impact leaves the fee out, per hop", () => {
    // A trade that only pays the fee has no impact.
    const spot = 1_000_0000000n;
    expect(priceImpactBps(spot, lessBps(spot, 30n), 1)).toBe(0n);
    expect(priceImpactBps(spot, lessBps(lessBps(spot, 30n), 30n), 2)).toBe(0n);
    // One that gets 1% less than that has 100 bps.
    expect(priceImpactBps(spot, lessBps(lessBps(spot, 30n), 100n), 1)).toBe(100n);
  });

  test("the spot price follows the reserves along every hop", () => {
    // 1 USDC into 2.5 XLM per USDC, then 0.1 EURC per XLM.
    expect(
      spotOut(
        1_0000000n,
        [
          [1n, 2n * 5n],
          [10n, 1n],
        ].map(([a, b]) => [a, b] as const),
      ),
    ).toBe(1_0000000n);
    expect(
      spotOut(1_0000000n, [
        [2n, 5n],
        [10n, 1n],
      ]),
    ).toBe(2500000n);
  });

  test("the pool pays what Soroswap's own sum says, after its fee", () => {
    // 10 in against 1,000 / 2,000: 10·0.997·2000 / (1000 + 10·0.997).
    expect(amountOut(10n * 10_000_000n, 1000n * 10_000_000n, 2000n * 10_000_000n)).toBe(
      (10n * 10_000_000n * 9970n * 2000n * 10_000_000n) /
        (1000n * 10_000_000n * 10_000n + 10n * 10_000_000n * 9970n),
    );
    expect(amountOut(0n, 1n, 1n)).toBe(0n);
  });

  test("a whole square root, exactly", () => {
    for (const n of [0n, 1n, 2n, 3n, 4n, 15n, 16n, 17n, 10n ** 30n, 10n ** 30n + 1n]) {
      const r = isqrt(n);
      expect(r * r <= n && (r + 1n) * (r + 1n) > n).toBe(true);
    }
  });

  test("rebalancing one asset leaves both sides in the pool's new ratio", () => {
    const ONE = 10_000_000n;
    // Small against the pool, a little over half is swapped: the fee comes out of it.
    const small = rebalanceSwap(100n * ONE, 1_000_000n * ONE);
    expect(small > 50n * ONE && small < 51n * ONE).toBe(true);
    for (const [a, r0, r1] of [
      [100n * ONE, 1_000_000n * ONE, 2_500_000n * ONE],
      [50_000n * ONE, 100_000n * ONE, 250_000n * ONE],
      [1n * ONE, (44n * ONE) / 100n, 123_972n * ONE],
    ] as const) {
      const s = rebalanceSwap(a, r0);
      expect(s > 0n && s < a).toBe(true);
      const got = amountOut(s, r0, r1);
      const left = a - s;
      const n0 = r0 + s;
      const n1 = r1 - got;
      // What is left, against what the swap paid, is the pool's ratio after it, within 0.01%.
      const want = (left * n1) / n0;
      const off = got > want ? got - want : want - got;
      expect(off * 10_000n <= want).toBe(true);
    }
  });

  test("depth: moving the price by a share takes what the curve says, either way", () => {
    const ONE = 10_000_000n;
    // 1,000 base against 4,000 quote: a price of 4.
    const rb = 1000n * ONE;
    const rq = 4000n * ONE;
    // Up 21%: base after is 1000 / 1.1 = 909.09, quote after 4400, plus the fee on the 400 paid.
    const up = depthAt(rb, rq, 2_100n);
    expect(up.base / ONE).toBe(90n);
    // The square root is whole, so the figure may be a few base units over: never under.
    const want = ((4400n * ONE - rq) * 10_000n) / 9_970n;
    expect(up.quote >= want && up.quote - want < 100n).toBe(true);
    // Down 19%: base after is 1000 / 0.9 = 1111.1, the quote out 4000 - 3600.
    const down = depthAt(rb, rq, -1_900n);
    expect(down.quote).toBe(400n * ONE);
    expect(down.base > 111n * ONE && down.base < 112n * ONE).toBe(true);
    // Further takes more, and nothing moves for no move.
    expect(depthAt(rb, rq, 4_000n).base > up.base).toBe(true);
    expect(depthAt(rb, rq, 0n)).toEqual({ base: 0n, quote: 0n });
  });
});
