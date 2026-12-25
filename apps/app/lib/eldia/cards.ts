import {
  addCardRuleArgs,
  addRecoveryRuleArgs,
  type Call,
  type CardRules,
  i128,
  MERCHANTS,
  merchantPayArgs,
  type RecoveryRules,
  type Refusal,
  type RelayResult,
  relayCall,
  type SigningKey,
  scAddr,
  scBool,
  scU32,
  swapArgs,
  u64,
} from "@eldia/stellar";
import { CONTRACTS, ELDIA_API_URL, getQuote, PASSPHRASE } from "./api";

/**
 * Every write this app makes, as a contract call, and the one function that sends it.
 *
 * A write is a signed call relayed through `apps/api`: the API pays the fee, this browser signs
 * the account's authorisation, and the card policy decides on chain. A refusal comes back from the
 * network's own simulation and is never broadcast, so it costs nothing and moves nothing.
 */

const CTX = {
  token: CONTRACTS.usdc_sac,
  verifier: CONTRACTS.verifier_ed25519,
  policy: CONTRACTS.card_policy,
};

/** The owner's rule. It can do anything, including issue and remove cards. */
export const OWNER_RULE = 0;

export function send(
  call: Call,
  account: string,
  ruleId: number,
  keys: SigningKey[],
): Promise<RelayResult> {
  return relayCall(
    ELDIA_API_URL,
    call,
    { account, ruleId, keys, verifier: CONTRACTS.verifier_ed25519 },
    PASSPHRASE,
  );
}

/** How far under the quote a conversion may land before the router refuses it: 1%. */
export const SLIPPAGE_BPS = 100n;
export const minimumOut = (quoted: bigint) => (quoted * (10_000n - SLIPPAGE_BPS)) / 10_000n;

/**
 * Sell exactly `amountIn` of one asset for at least `minOut` of the other, through Soroswap. Only
 * the owner's rule can sign it: a card is scoped to the USDC contract, and this is a router call.
 */
export const convertCall = (
  account: string,
  from: "usdc" | "xlm",
  amountIn: bigint,
  minOut: bigint,
  nowSecs: number,
): Call => ({
  contract: CONTRACTS.soroswap_router,
  fn: "swap_exact_tokens_for_tokens",
  args: swapArgs(
    amountIn,
    minOut,
    from === "usdc"
      ? [CONTRACTS.usdc_sac, CONTRACTS.xlm_sac]
      : [CONTRACTS.xlm_sac, CONTRACTS.usdc_sac],
    account,
    BigInt(nowSecs + 600),
  ),
});

/** What a merchant receives: USDC unless the registry says it settles in XLM. */
export const settlesIn = (to: string): "usdc" | "xlm" =>
  MERCHANTS.find((m) => m.address === to)?.settles ?? "usdc";

/**
 * `merchant_pay.pay`: `amount` USDC from `from`, converted on Soroswap in the same transaction,
 * and the merchant receives at least `minOut` XLM. The card is charged the USDC, once, and its
 * limits and merchant list apply as to any payment.
 */
export const merchantPayCall = (
  from: string,
  to: string,
  amount: bigint,
  minOut: bigint,
  nowSecs: number,
): Call => ({
  contract: CONTRACTS.merchant_pay,
  fn: "pay",
  args: merchantPayArgs(from, to, amount, minOut, BigInt(nowSecs + 600)),
});

/**
 * The call that pays `to`: a plain USDC transfer, or through `merchant_pay` for a merchant that
 * settles in XLM, with a minimum 1% under the price quoted now. Null when no price can be read.
 */
export async function paymentCall(from: string, to: string, amount: bigint): Promise<Call | null> {
  if (settlesIn(to) === "usdc") return transferCall(from, to, amount);
  const q = await getQuote("usdc", amount);
  if (!q.ok) return null;
  return merchantPayCall(
    from,
    to,
    amount,
    minimumOut(BigInt(q.value.amountOut)),
    Math.floor(Date.now() / 1000),
  );
}

export const transferCall = (
  from: string,
  to: string,
  amount: bigint,
  token: string = CONTRACTS.usdc_sac,
): Call => ({
  contract: token,
  fn: "transfer",
  args: [scAddr(from), scAddr(to), i128(amount)],
});

export const issueCardCall = (
  account: string,
  name: string,
  rules: CardRules,
  validUntilLedger?: number,
): Call => ({
  contract: account,
  fn: "add_context_rule",
  args: addCardRuleArgs(CTX, name, rules, validUntilLedger),
});

/** `policy` is the one the card's own rule names: a card issued before a redeploy keeps the old. */
export const freezeCall = (
  account: string,
  ruleId: number,
  frozen: boolean,
  policy: string = CONTRACTS.card_policy,
): Call => ({
  contract: policy,
  fn: "set_frozen",
  args: [scAddr(account), scU32(ruleId), scBool(frozen)],
});

/**
 * `card_policy.set_limits`: the card's amounts and period. What was already spent this period
 * still counts, and the policy refuses a payment cap above the whole limit, or an approval
 * threshold on a card with nobody to approve.
 */
export const limitsCall = (
  account: string,
  ruleId: number,
  l: { perTx: bigint; period: bigint; periodSecs: number; approvalAbove: bigint },
  policy: string = CONTRACTS.card_policy,
): Call => ({
  contract: policy,
  fn: "set_limits",
  args: [
    scAddr(account),
    scU32(ruleId),
    i128(l.perTx),
    i128(l.period),
    u64(BigInt(l.periodSecs)),
    i128(l.approvalAbove),
  ],
});

/** Names the owner's trusted contacts: one rule, enforced by `recovery_policy`. */
export const addContactsCall = (account: string, rules: RecoveryRules): Call => ({
  contract: account,
  fn: "add_context_rule",
  args: addRecoveryRuleArgs(
    account,
    { verifier: CONTRACTS.verifier_ed25519, policy: CONTRACTS.recovery_policy },
    rules,
  ),
});

/** Stops a recovery while it waits. Only the owner rule can sign this; the contacts' rule cannot. */
export const cancelRecoveryCall = (account: string): Call => ({
  contract: CONTRACTS.recovery_policy,
  fn: "cancel",
  args: [scAddr(account)],
});

export const removeCardCall = (account: string, ruleId: number): Call => ({
  contract: account,
  fn: "remove_context_rule",
  args: [scU32(ruleId)],
});

/** The rule id `add_context_rule` returned. The API sends integers back as strings. */
export function issuedRuleId(value: unknown): number | null {
  const id = (value as { id?: unknown } | null)?.id;
  const n = Number(id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/**
 * What a refusal means, in the words a cardholder would use. Keyed by the policy's own error
 * name, so the reason on screen is the rule the network actually applied.
 */
const REFUSALS: Record<string, string> = {
  // Soroswap's router: the price moved past the minimum the conversion asked for.
  "#507": "The price moved, so nothing was converted. Try again.",
  // The USDC contract's BalanceError: the account (for a card with its own balance, that balance)
  // does not hold the amount, whatever the card's limit says.
  "#10": "There is not enough money for this payment.",
  Frozen: "This card is frozen.",
  DestinationNotAllowed: "This card cannot pay here.",
  PerTxLimitExceeded: "That is more than this card can pay at once.",
  PeriodLimitExceeded: "This card's limit is used up for now.",
  ApprovalRequired: "A payment this large needs the owner's approval.",
  InvalidAmount: "Enter an amount above zero.",
  NotAllowed: "This card can only make payments.",
  CardSignerMissing: "This card's key did not sign the payment.",
  PastValidUntil: "This card has expired.",
  UnvalidatedContext: "This key cannot make that payment.",
  // merchant_pay
  UnknownMerchant: "That shop is not registered, so it cannot be paid in another currency.",
  SettlesInUsdc: "That shop is paid in USDC directly.",
  ContextRuleNotFound: "This card no longer exists.",
  // Recovery
  TooEarly: "The waiting period is not over yet.",
  NotEnoughGuardians: "Not enough of the trusted contacts have agreed yet.",
  NoRecovery: "Nothing is waiting to be recovered.",
  WrongOwner: "That recovery was started for a different device.",
};

export function refusalText(r: Refusal): string {
  return REFUSALS[r.code] ?? `The network refused it (${r.detail}).`;
}

export function resultError(r: RelayResult): string | null {
  if (r.ok) return null;
  return "refused" in r ? refusalText(r.refused) : r.error;
}
