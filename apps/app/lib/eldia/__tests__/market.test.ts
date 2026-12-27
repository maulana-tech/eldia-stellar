import { ONE, SMALL_POOL_USD, yearlyFees } from "../market";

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
