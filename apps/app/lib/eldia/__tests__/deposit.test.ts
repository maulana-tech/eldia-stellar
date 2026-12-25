import { depositArrived, depositStep, loadPendingDeposit, PENDING_DEPOSIT } from "../deposit";

const A = "CCIXCAXGI7UGKRFCTQ7XNYAUKQZKZLJCP3MPXEQ6ZNYU44SZVVMBXIP2";
const B = "CDG53G4PQYAQUCIJSIKKX2SZFD6M6ETIJDP34BHJEYHRLZVPEVENG6VC";

test("each anchor status is one step", () => {
  const t = (status: string) => ({ id: "t", status });
  expect(depositStep(null)).toBe("details");
  expect(depositStep(t("incomplete"))).toBe("details");
  expect(depositStep(t("pending_user_transfer_start"))).toBe("sending");
  expect(depositStep(t("pending_anchor"))).toBe("sending");
  expect(depositStep(t("completed"))).toBe("sent");
  for (const s of ["error", "expired", "refunded", "no_market", "too_small", "too_large"]) {
    expect(depositStep(t(s))).toBe("failed");
  }
});

test("a kept deposit is this account's, or nothing", () => {
  const p = { account: A, token: "tok", id: "t1", url: "https://a", before: "0" };
  localStorage.setItem(PENDING_DEPOSIT, JSON.stringify(p));
  expect(loadPendingDeposit(A, localStorage)).toEqual(p);
  // Another account signed in on this browser does not see it.
  expect(loadPendingDeposit(B, localStorage)).toBeNull();
  localStorage.setItem(PENDING_DEPOSIT, JSON.stringify({ ...p, before: "1.5" }));
  expect(loadPendingDeposit(A, localStorage)).toBeNull();
  localStorage.setItem(PENDING_DEPOSIT, "{not json");
  expect(loadPendingDeposit(A, localStorage)).toBeNull();
  expect(localStorage.getItem(PENDING_DEPOSIT)).toBeNull();
});

test("arrived only once the balance has grown by what the anchor sent", () => {
  expect(depositArrived("20000000", 38_000_000n, 18_000_000n)).toBe(true);
  expect(depositArrived("20000000", 37_999_999n, 18_000_000n)).toBe(false);
  expect(depositArrived("0", null, 18_000_000n)).toBe(false);
  expect(depositArrived("0", 18_000_000n, null)).toBe(false);
  expect(depositArrived("0", 0n, 0n)).toBe(false);
});
