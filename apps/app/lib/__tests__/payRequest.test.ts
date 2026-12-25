import { describe, expect, test } from "vitest";
import { parsePayLink, payLink } from "../payRequest";

const SHOP = "CCLYAHXFUHH2FQGZDZKHZDRX7G2DZ2R2C7G6L2BXLZR2GJS76OHIZMOW";

describe("payment request links", () => {
  test("round-trips through a link, with a note that needs escaping", () => {
    const r = { to: SHOP, amount: 25_000_000n, note: "Table 4. Nasi & teh" };
    expect(parsePayLink(payLink("https://eldia.test", r))).toEqual(r);
  });
  test("reads a bare fragment and a request with no note", () => {
    expect(parsePayLink(`#${SHOP}.10000000`)).toEqual({ to: SHOP, amount: 10_000_000n, note: "" });
  });
  test("refuses a zero amount, a decimal amount, and a card link", () => {
    expect(parsePayLink(`#${SHOP}.0.x`)).toBeNull();
    expect(parsePayLink(`#${SHOP}.1,5`)).toBeNull();
    expect(parsePayLink(`https://eldia.test/hold#${SHOP}.1.${"a".repeat(64)}.Ibu`)).toBeNull();
  });
});
