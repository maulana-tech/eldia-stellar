import { expect, test } from "bun:test";
import { referencePrice } from "../src/reference";

test("the oracle's 14 decimals become our 7, and a stale price is none", () => {
  const now = 1_798_372_678;
  // EURC as the testnet oracle reported it: $1.06949326687011.
  expect(referencePrice({ price: 106_949_326_687_011n, timestamp: BigInt(now - 180) }, now)).toBe(
    10_694_932n,
  );
  expect(
    referencePrice({ price: 106_949_326_687_011n, timestamp: BigInt(now - 31 * 60) }, now),
  ).toBe(null);
  expect(referencePrice(null, now)).toBe(null);
});
