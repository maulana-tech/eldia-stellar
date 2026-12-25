import { anchorUnits, payoutAddress, withdrawStep } from "../withdraw";

const anchor = "GBN4NNCDGJO4XW4KQU3CBIESUJWFVBUZPOKUZHT7W7WRB7CWOA7BXVQF";

test("an id memo becomes the anchor's muxed address; other memos cannot be paid from a contract", () => {
  const base = { id: "t", status: "pending_user_transfer_start", withdraw_anchor_account: anchor };
  // The muxed address seen working on testnet for this account and memo.
  expect(
    payoutAddress({ ...base, withdraw_memo: "7706317596950813646", withdraw_memo_type: "id" }),
  ).toBe("MBN4NNCDGJO4XW4KQU3CBIESUJWFVBUZPOKUZHT7W7WRB7CWOA7BW2XSK4DEZGC3ZYWFM");
  expect(payoutAddress(base)).toBe(anchor);
  expect(payoutAddress({ ...base, withdraw_memo: "hello", withdraw_memo_type: "text" })).toBeNull();
  expect(payoutAddress({ ...base, withdraw_anchor_account: "nope" })).toBeNull();
});

test("the anchor's amounts in base units, exactly", () => {
  expect(anchorUnits("2")).toBe(20_000_000n);
  expect(anchorUnits("1.8")).toBe(18_000_000n);
  expect(anchorUnits("0.0000001")).toBe(1n);
  expect(anchorUnits("1e3")).toBeNull();
  expect(anchorUnits(undefined)).toBeNull();
});

test("each anchor status is one step", () => {
  const t = (status: string) => ({ id: "t", status });
  expect(withdrawStep(null)).toBe("details");
  expect(withdrawStep(t("incomplete"))).toBe("details");
  expect(withdrawStep(t("pending_user_transfer_start"))).toBe("send");
  expect(withdrawStep(t("pending_anchor"))).toBe("paying");
  expect(withdrawStep(t("completed"))).toBe("done");
  expect(withdrawStep(t("error"))).toBe("failed");
});
