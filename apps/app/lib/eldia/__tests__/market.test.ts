import { holdingPrices, ONE, offMarketBps, SMALL_POOL_USD, yearlyFees } from "../market";

test("a small pool shows no yearly fees, however busy it was", () => {
  const small = (SMALL_POOL_USD - 1n).toString();
  expect(yearlyFees({ tvlUsd: small, aprBps: "211615" })).toBe("Pool too small");
  expect(yearlyFees({ tvlUsd: small, aprBps: null })).toBe("Pool too small");
});

test("a pool large enough shows its yearly fees, or says it is too new", () => {
  const big = (1_610_000n * ONE).toString();
  expect(yearlyFees({ tvlUsd: big, aprBps: "370" })).toBe("3.70%");
  expect(yearlyFees({ tvlUsd: big, aprBps: null })).toBe("Too new");
  expect(yearlyFees({ tvlUsd: SMALL_POOL_USD.toString(), aprBps: "100" })).toBe("1.00%");
});

describe("offMarketBps", () => {
  test("how far a pool is from the market, dearer positive, and unknown when either is", () => {
    expect(offMarketBps("13225608", "10694932")).toBe(2366n);
    expect(offMarketBps("9000000", "10000000")).toBe(-1000n);
    expect(offMarketBps(null, "10000000")).toBe(null);
    expect(offMarketBps("10000000", undefined)).toBe(null);
  });
});

test("EURC is held at the oracle's euro, everything else at the pools' prices", () => {
  const pools = { usdc: "10000000", xlm: "3469947", eurc: "9977578516" };
  const reference = {
    prices: { usdc: "9997434", xlm: "1066744", eurc: "10523797" },
    at: "2027-01-01T08:35:00.000Z",
    source: "reflector" as const,
  };
  expect(holdingPrices(pools, reference)).toEqual({
    prices: { usdc: "10000000", xlm: "3469947", eurc: "10523797" },
    atMarket: ["eurc"],
  });
});

test("without a fresh oracle price, EURC keeps its pool's", () => {
  const pools = { usdc: "10000000", eurc: "9977578516" };
  const stale = { prices: { eurc: null }, at: null, source: "reflector" as const };
  expect(holdingPrices(pools, stale)).toEqual({ prices: pools, atMarket: [] });
  expect(holdingPrices(pools, undefined)).toEqual({ prices: pools, atMarket: [] });
});
