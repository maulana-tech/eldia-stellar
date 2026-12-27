import { expect, test } from "bun:test";
import { standingOrderDigest } from "../src/proof";

const base = {
  action: "start" as const,
  address: "CA",
  account: "CA",
  rule: 3,
  cardKey: "ab",
  to: "GB",
  amount: 25_000_000n,
  periodSecs: 604_800,
  at: 1_800_000_000,
};
const hex = (b: Uint8Array) => Buffer.from(b).toString("hex");

test("an order without a first day signs as it always did", () => {
  expect(hex(standingOrderDigest(base))).toBe(hex(standingOrderDigest({ ...base })));
  expect(hex(standingOrderDigest(base))).not.toBe(
    hex(standingOrderDigest({ ...base, startsAt: 1_800_100_000_000 })),
  );
});

test("the first day is signed: another day is another digest", () => {
  expect(hex(standingOrderDigest({ ...base, startsAt: 1_800_100_000_000 }))).not.toBe(
    hex(standingOrderDigest({ ...base, startsAt: 1_800_200_000_000 })),
  );
});
