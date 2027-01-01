import { describe, expect, test } from "bun:test";
import { needsRefill, nextTrade } from "../src/marketBot";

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
