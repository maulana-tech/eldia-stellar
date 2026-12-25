import type { AnchorTransaction } from "@eldia/stellar";

/**
 * A deposit from a bank through an anchor (SEP-24), as the Add money screen keeps and shows it.
 * The anchor sends the USDC to the account itself; nothing here moves money.
 */

/** Where a deposit is, as a step the screen shows. */
export function depositStep(
  t: AnchorTransaction | null,
): "details" | "sending" | "sent" | "failed" {
  if (!t || t.status === "incomplete") return "details";
  if (t.status === "completed") return "sent";
  if (["error", "expired", "refunded", "no_market", "too_small", "too_large"].includes(t.status)) {
    return "failed";
  }
  return "sending";
}

/**
 * A deposit on its way, kept so that leaving the screen during the anchor's wait does not lose it.
 * `before` is the account's balance in base units when it started: the deposit has arrived when the
 * balance read back has grown by what the anchor sent.
 */
export type PendingDeposit = {
  account: string;
  token: string;
  id: string;
  url: string;
  before: string;
};

export const PENDING_DEPOSIT = "eldia.bank-in.v1";

export function loadPendingDeposit(account: string, store: Storage): PendingDeposit | null {
  try {
    const p = JSON.parse(store.getItem(PENDING_DEPOSIT) ?? "null") as PendingDeposit | null;
    if (!p || p.account !== account || !/^\d+$/.test(p.before) || !p.token || !p.id) return null;
    return p;
  } catch {
    store.removeItem(PENDING_DEPOSIT);
    return null;
  }
}

/** True once the balance read back has grown by at least what the anchor sent. */
export function depositArrived(before: string, now: bigint | null, sent: bigint | null): boolean {
  if (now === null || sent === null || sent <= 0n) return false;
  return now - BigInt(before) >= sent;
}
