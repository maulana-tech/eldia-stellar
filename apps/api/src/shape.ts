/** Pure shaping of what the chain returns into what the app reads. No I/O, so it is testable. */

export type KycStatus = {
  status: string;
  verified: boolean;
  sessionId: string | null;
  /** OCR'd from the identity document by the KYC service. Null until a decision is stored. */
  name: string | null;
  updatedAt: number | null;
  /** True when no KYC service is configured and nobody was actually checked. */
  unchecked?: boolean;
};

/** `scValToNative` of a `Signer::External(verifier, key)`. */
type NativeSigner = [string, string, Uint8Array];

/** `scValToNative` of a `ContextRule`. */
export type NativeRule = {
  id: number;
  name: string;
  context_type: [string, string?];
  signers: NativeSigner[];
  policies: string[];
  valid_until?: number | null;
};

/** `scValToNative` of a `card_policy` `Card`. */
export type NativeCard = {
  params: {
    token: string;
    card_signer: NativeSigner;
    approvers: NativeSigner[];
    per_tx_limit: bigint;
    period_limit: bigint;
    period_secs: bigint;
    approval_above: bigint;
    merchants: string[];
    categories: string[];
  };
  spent: bigint;
  window_start: bigint;
  frozen: boolean;
};

const hex = (b: Uint8Array) => Buffer.from(b).toString("hex");

/**
 * A card as the app reads it. Every amount is a decimal string of base units (7 decimals).
 * `spent` is as of the card's current window: if that window has ended, nothing has been spent in
 * the next one yet, which is what `available` from the contract already says.
 */
export function cardView(rule: NativeRule, card: NativeCard, available: bigint, now: number) {
  const p = card.params;
  const periodSecs = Number(p.period_secs);
  const windowStart = Number(card.window_start);
  const windowEnded = periodSecs > 0 && now >= windowStart + periodSecs;
  return {
    ruleId: rule.id,
    name: rule.name,
    frozen: card.frozen,
    /** A ledger sequence, not a time. Null means the card does not expire. */
    validUntilLedger: rule.valid_until ?? null,
    cardKey: hex(p.card_signer[2]),
    approvers: p.approvers.map((a) => hex(a[2])),
    limits: {
      perTx: p.per_tx_limit.toString(),
      period: p.period_limit.toString(),
      periodSecs,
      approvalAbove: p.approval_above.toString(),
    },
    merchants: p.merchants,
    categories: p.categories,
    spent: windowEnded ? "0" : card.spent.toString(),
    available: available.toString(),
    /** When the budget next refills, in unix seconds. Null when it never does. */
    resetsAt: periodSecs > 0 ? (windowEnded ? null : windowStart + periodSecs) : null,
  };
}

/** A card with the policy its rule names, which freeze and limit changes are sent to. */
export type CardView = ReturnType<typeof cardView> & { policy: string };

/**
 * The card policy a context rule is enforced by, if the rule is a card; otherwise null. A card is
 * scoped to the token, or Default when it may also pay through `merchant_pay` (the policy then
 * keeps it to those calls). A Default rule without a card policy is the owner, not a card.
 */
export function cardPolicyOf(
  rule: NativeRule,
  token: string,
  policies: readonly string[],
): string | null {
  const scoped =
    rule.context_type[0] === "Default" ||
    (rule.context_type[0] === "CallContract" && rule.context_type[1] === token);
  if (!scoped) return null;
  return policies.find((p) => rule.policies.includes(p)) ?? null;
}

export function isCardRule(rule: NativeRule, token: string, policies: readonly string[]): boolean {
  return cardPolicyOf(rule, token, policies) !== null;
}

export type Transfer = {
  id: string;
  txHash: string;
  ledger: number;
  at: string;
  from: string;
  to: string;
  amount: bigint;
  /** Missing means USDC, which is what every card spends. */
  asset?: "USDC" | "EURC";
};

export type Spend = { txHash: string; ruleId: number };

/**
 * One change the owner made to a card, as `card_policy` recorded it: issued, frozen, unfrozen,
 * limits changed, removed. Amounts are decimal strings of base units.
 */
export type CardChange = {
  id: string;
  ruleId: number;
  kind: "issued" | "frozen" | "unfrozen" | "limits" | "removed";
  txHash: string;
  ledger: number;
  at: string;
  limits?: { perTx: string; period: string; periodSecs: number; approvalAbove: string };
};

/** A policy event's name and body, as `scValToNative` gives them, into a `CardChange`. */
export function cardChange(
  name: string,
  ruleId: number,
  body: Record<string, unknown>,
  meta: { id: string; txHash: string; ledger: number; at: string },
): CardChange | null {
  const base = { ...meta, ruleId };
  if (name === "card_issued") return { ...base, kind: "issued" };
  if (name === "card_removed") return { ...base, kind: "removed" };
  if (name === "card_frozen") return { ...base, kind: body.frozen ? "frozen" : "unfrozen" };
  if (name === "card_limits_set") {
    const n = (k: string) => String(body[k] ?? "0");
    return {
      ...base,
      kind: "limits",
      limits: {
        perTx: n("per_tx_limit"),
        period: n("period_limit"),
        periodSecs: Number(body.period_secs ?? 0),
        approvalAbove: n("approval_above"),
      },
    };
  }
  return null;
}

/** A `merchant_pay` payment: the USDC went to `merchant_pay`, and on to this merchant. */
export type Routed = { txHash: string; merchant: string };

/**
 * One account's money movements, newest first, each labelled with the card that paid it when a
 * card did. `card_spent` and the token's `transfer` are separate events in the same transaction,
 * so they are joined on the transaction hash.
 */
export function activity(
  account: string,
  transfers: Transfer[],
  spends: Spend[],
  names: Map<number, string>,
  labels: Map<string, string>,
  routed: Routed[] = [],
) {
  const byTx = new Map(spends.map((s) => [s.txHash, s.ruleId]));
  const via = new Map(routed.map((r) => [r.txHash, r.merchant]));
  return [...transfers]
    .filter((t) => t.from === account || t.to === account)
    .sort((a, b) => b.ledger - a.ledger || (a.id < b.id ? 1 : -1))
    .map((t) => {
      const out = t.from === account;
      // Paid through merchant_pay, the USDC's own destination is merchant_pay: name the merchant.
      const counterparty = (out && via.get(t.txHash)) || (out ? t.to : t.from);
      const ruleId = out ? byTx.get(t.txHash) : undefined;
      return {
        id: t.id,
        direction: out ? ("out" as const) : ("in" as const),
        amount: t.amount.toString(),
        asset: t.asset ?? "USDC",
        counterparty,
        counterpartyName: labels.get(counterparty) ?? null,
        txHash: t.txHash,
        ledger: t.ledger,
        at: t.at,
        card: ruleId === undefined ? null : { ruleId, name: names.get(ruleId) ?? null, account },
      };
    });
}
