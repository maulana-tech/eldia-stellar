import type { rpc } from "@stellar/stellar-sdk";

/** `CardError` in soroban/card_policy. `test/errors.test.ts` reads the Rust enum and checks this
 *  table against it in both directions. */
export const CARD_ERRORS: Record<number, string> = {
  1: "NotInstalled",
  2: "AlreadyInstalled",
  3: "WrongScope",
  4: "SignerNotInRule",
  5: "InvalidParams",
  6: "Frozen",
  7: "NotAllowed",
  8: "InvalidAmount",
  9: "CardSignerMissing",
  10: "PerTxLimitExceeded",
  11: "PeriodLimitExceeded",
  12: "ApprovalRequired",
  13: "DestinationNotAllowed",
};

/** `RecoveryError` in soroban/recovery_policy, pinned against the Rust in `test/parity.test.ts`. */
export const RECOVERY_ERRORS: Record<number, string> = {
  1: "NotInstalled",
  2: "AlreadyInstalled",
  3: "WrongScope",
  4: "InvalidParams",
  5: "NotAllowed",
  6: "NotEnoughGuardians",
  7: "NoRecovery",
  8: "TooEarly",
  9: "WrongOwner",
};

/** OpenZeppelin stellar-accounts 0.8.0 `SmartAccountError`. */
/** `merchant_pay`'s PayError, by number. */
export const PAY_ERRORS: Record<number, string> = {
  1: "UnknownMerchant",
  2: "SettlesInUsdc",
  3: "InvalidAmount",
};

export const ACCOUNT_ERRORS: Record<number, string> = {
  3000: "ContextRuleNotFound",
  3002: "UnvalidatedContext",
  3003: "ExternalVerificationFailed",
  3004: "NoSignersAndPolicies",
  3005: "PastValidUntil",
  3006: "SignerNotFound",
  3007: "DuplicateSigner",
  3008: "PolicyNotFound",
  3009: "DuplicatePolicy",
  3010: "TooManySigners",
  3011: "TooManyPolicies",
  3012: "MathOverflow",
  3013: "KeyDataTooLarge",
  3014: "ContextRuleIdsLengthMismatch",
  3015: "NameTooLong",
  3016: "UnauthorizedSigner",
  3017: "DelegatedSignerIsContextContract",
  3018: "SelfDelegatedSigner",
};

/** Why the network refused, as data a screen can branch on. */
export type Refusal = {
  source: "card_policy" | "recovery_policy" | "merchant_pay" | "account" | "contract" | "host";
  code: string;
  detail: string;
};

/** The host's own error, shortened to the part that names the code. */
export function firstLine(error: string): string {
  const m = error.match(/Error\((Contract|Auth|Value|Storage|Budget), #?\w+\)/g);
  return m ? m.join(" ") : (error.split("\n")[0] ?? "").slice(0, 200);
}

/**
 * The first contract error in a failed simulation's diagnostic events.
 *
 * A refused card payment always reports `Error(Auth, InvalidAction)` at the top. That only says
 * the account said no; the reason is the policy's own error, raised just below it.
 */
export function refusal(
  sim: rpc.Api.SimulateTransactionErrorResponse,
  /** Every card policy cards may name: a card issued before a redeploy keeps the older one. */
  policy: string | readonly string[],
  recovery?: string,
  merchantPay?: string,
): Refusal {
  const policies: readonly string[] = typeof policy === "string" ? [policy] : policy;
  for (const ev of sim.events ?? []) {
    // biome-ignore lint/suspicious/noExplicitAny: the JSON form of a diagnostic event
    const j = (ev as any).toJson?.() as any;
    const e = j?.event;
    const topics = e?.body?.v0?.topics;
    const code = topics?.[1]?.error?.contract;
    if (topics?.[0]?.symbol !== "error" || typeof code !== "number") continue;
    if (policies.includes(e.contract_id)) {
      const name = CARD_ERRORS[code] ?? `#${code}`;
      return { source: "card_policy", code: name, detail: `card_policy: ${name}` };
    }
    // The same numbers mean other things in the recovery policy, so the contract decides the table.
    if (recovery && e.contract_id === recovery) {
      const name = RECOVERY_ERRORS[code] ?? `#${code}`;
      return { source: "recovery_policy", code: name, detail: `recovery_policy: ${name}` };
    }
    if (merchantPay && e.contract_id === merchantPay) {
      const name = PAY_ERRORS[code] ?? `#${code}`;
      return { source: "merchant_pay", code: name, detail: `merchant_pay: ${name}` };
    }
    const name = ACCOUNT_ERRORS[code];
    if (name) return { source: "account", code: name, detail: `smart account: ${name}` };
    return { source: "contract", code: `#${code}`, detail: `contract ${e.contract_id} #${code}` };
  }
  const line = firstLine(sim.error);
  return { source: "host", code: line, detail: line };
}
