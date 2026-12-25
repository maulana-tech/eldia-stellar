import { describe, expect, test } from "bun:test";
import { formatUsdc, isStellarAddress, parseUsdc, USDC_UNIT } from "../src";

describe("USDC amounts", () => {
  test("format truncates, never rounds up", () => {
    expect(formatUsdc(12_999_999_9n)).toBe("12.99");
    expect(formatUsdc(0n)).toBe("0.00");
    expect(formatUsdc(5n * USDC_UNIT, 0)).toBe("5");
    expect(formatUsdc(-15_000_000n)).toBe("-1.50");
  });
  test("parse is exact and refuses what it cannot represent", () => {
    expect(parseUsdc("1.5")).toBe(15_000_000n);
    expect(parseUsdc(".25")).toBe(2_500_000n);
    expect(parseUsdc("3.")).toBe(30_000_000n);
    expect(parseUsdc("0.00000001")).toBeNull();
    expect(parseUsdc("1e3")).toBeNull();
    expect(parseUsdc("")).toBeNull();
    expect(parseUsdc("-1")).toBeNull();
  });
  test("a balance past 2^53 survives the round trip", () => {
    const big = 123_456_789_012_345_678_9n;
    expect(parseUsdc(formatUsdc(big, 7))).toBe(big);
  });
  test("addresses", () => {
    expect(isStellarAddress(TESTNET_SAC)).toBe(true);
    expect(isStellarAddress("0x3b4F0135465d444A5bd06Ab90fC59B73916C85F5")).toBe(false);
  });
});
const TESTNET_SAC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
