import { describe, expect, test } from "vitest";
import { EVERY_SECS, everyLabel, runText, standingOrderRules } from "../schedules";

const TO = "GBZXN7PIRZGNMHGA7MUUUF4GWPY5AYPV6LY4UV2GL6VJGIQRXFDNMADI";

describe("a standing order's card", () => {
  test("pays that recipient alone, the amount once a period, with nobody to approve", () => {
    const r = standingOrderRules(new Uint8Array(32), TO, 25_000_000n, EVERY_SECS.Week);
    expect(r).toMatchObject({
      merchants: [TO],
      categories: [],
      approvers: [],
      perTxLimit: 25_000_000n,
      periodLimit: 25_000_000n,
      periodSecs: 604_800n,
      approvalAbove: 0n,
    });
  });
  test("a month is the app's 30 days", () => {
    expect(EVERY_SECS.Month).toBe(2_592_000);
    expect(everyLabel(EVERY_SECS.Month)).toBe("every 30 days");
  });
});

describe("what happened, in words", () => {
  const run = (code: string | null, ok = false) => ({ at: 0, ok, txHash: null, code });
  test("each kind of outcome", () => {
    expect(runText(run(null, true))).toBe("Paid");
    expect(runText(run("Frozen"))).toContain("unfreeze");
    expect(runText(run("CardRemoved"))).toContain("removed");
    expect(runText(run("#10"))).toContain("not enough money");
    expect(runText(run("fetch failed"))).toContain("did not answer");
  });
});
