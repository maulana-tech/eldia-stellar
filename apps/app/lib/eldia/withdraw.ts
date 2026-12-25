import type { AnchorTransaction } from "@eldia/stellar";
import { Account, MuxedAccount } from "@stellar/stellar-sdk";

/**
 * Where the anchor wants the USDC. A contract account cannot put a memo on its payment, so an id
 * memo travels as a muxed address instead: the anchor's account and the memo as one `M...`
 * address, which the USDC contract accepts as a transfer's `to` (CAP-67). A text or hash memo has
 * no such form, and such a withdrawal cannot be paid from a contract account: null.
 */
export function payoutAddress(t: AnchorTransaction): string | null {
  const to = t.withdraw_anchor_account;
  if (!to || !/^G[A-Z2-7]{55}$/.test(to)) return null;
  if (!t.withdraw_memo) return to;
  if (t.withdraw_memo_type !== "id" || !/^\d{1,20}$/.test(t.withdraw_memo)) return null;
  return new MuxedAccount(new Account(to, "0"), t.withdraw_memo).accountId();
}

/** USDC as the anchor writes it ("2", "1.8"), in base units. Null for anything else. */
export function anchorUnits(amount: string | undefined): bigint | null {
  const m = amount?.match(/^(\d{1,12})(?:\.(\d{1,7}))?$/);
  if (!m) return null;
  return BigInt(m[1] ?? "0") * 10_000_000n + BigInt((m[2] ?? "").padEnd(7, "0"));
}

/** Where a withdrawal is, as a step the screen shows. */
export function withdrawStep(
  t: AnchorTransaction | null,
): "details" | "send" | "paying" | "done" | "failed" {
  if (!t) return "details";
  if (t.status === "completed") return "done";
  if (t.status === "pending_user_transfer_start") return "send";
  if (t.status === "incomplete") return "details";
  if (["error", "expired", "refunded", "no_market", "too_small", "too_large"].includes(t.status)) {
    return "failed";
  }
  return "paying";
}
