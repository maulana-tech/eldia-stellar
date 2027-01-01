import { describe, expect, test } from "bun:test";
import { eurcRepair, isqrt, needsRefill, nextTrade } from "../src/marketBot";

const X = 10_000_000n;

describe("the test trader", () => {
  test("leans towards half and half: more XLM than USDC sells XLM, seven times in ten", () => {
    expect(nextTrade(8_000n * X, 2_000n * X, 0.1, 0)?.side).toBe("sell-xlm");
    expect(nextTrade(8_000n * X, 2_000n * X, 0.9, 0)?.side).toBe("buy-xlm");
    expect(nextTrade(2_000n * X, 8_000n * X, 0.1, 0)?.side).toBe("buy-xlm");
  });

  test("trades between 1,500 and 6,000 XLM, never more than it holds, keeping 100 XLM", () => {
    expect(nextTrade(20_000n * X, 20_000n * X, 0.1, 0)?.xlm).toBe(1_500n * X);
    expect(nextTrade(20_000n * X, 20_000n * X, 0.1, 0.999)?.xlm).toBe((5_995_500n * X) / 1000n);
    expect(nextTrade(2_100n * X, 0n, 0.1, 0.999)).toEqual({ side: "sell-xlm", xlm: 2_000n * X });
    // With almost nothing on the side it would spend, it does not trade.
    expect(nextTrade(5_000n * X, 100n * X, 0.9, 0.5)).toBeNull();
  });

  test("takes another friendbot account below 4,000 XLM in all", () => {
    expect(needsRefill(3_000n * X, 900n * X)).toBe(true);
    expect(needsRefill(3_000n * X, 1_000n * X)).toBe(false);
  });
});

describe("the XLM/EURC pool back at the euro", () => {
  // As the pool stood on 1 January: 1.53 EURC and 4,412.75 XLM, about 2,875 XLM a euro.
  const eurc = 15_346_432n;
  const xlm = 44_127_541_498n;
  const target = 30_374_000n; // 3.0374 XLM a euro: 1.0525 USD at 0.3465 USD an XLM

  test("a euro at hundreds of dollars takes about 46 EURC sold into the pool", () => {
    const fix = eurcRepair(eurc, xlm, target, 100n * X, 0n);
    expect(fix?.side).toBe("sell-eurc");
    const after = eurc + (fix?.amountIn ?? 0n);
    // What the pool then asks is the target, within a part in a thousand.
    const price = (((eurc * xlm) / after) * X) / after;
    expect(Number(price) / Number(target)).toBeCloseTo(1, 3);
    expect(Number(fix?.amountIn) / 1e7).toBeCloseTo(45.7, 0);
  });

  test("it sells only what it holds, and nothing inside 2% of the euro", () => {
    expect(eurcRepair(eurc, xlm, target, 10n * X, 0n)).toEqual({
      side: "sell-eurc",
      amountIn: 10n * X,
    });
    expect(eurcRepair(eurc, xlm, target, 0n, 0n)).toBeNull();
    const fair = 30_000_000n * 1_000n; // 1,000 EURC against 3,000 XLM
    expect(eurcRepair(1_000n * X, fair, target, 5n * X, 5n * X)).toBeNull();
  });

  test("a euro too cheap is bought back with XLM", () => {
    const fix = eurcRepair(1_000n * X, 1_000n * X, target, 0n, 5_000n * X);
    expect(fix?.side).toBe("buy-eurc");
    expect(fix?.amountIn).toBe(isqrt((1_000n * X * 1_000n * X * target) / X) - 1_000n * X);
  });

  test("a square root, whole", () => {
    expect(isqrt(0n)).toBe(0n);
    expect(isqrt(15n)).toBe(3n);
    expect(isqrt(16n)).toBe(4n);
    expect(isqrt(10n ** 30n)).toBe(10n ** 15n);
  });
});
