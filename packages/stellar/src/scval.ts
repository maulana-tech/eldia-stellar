import { Address, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { Buffer } from "buffer";

// ScVal builders for the card contracts. Struct fields are a map with symbol keys in sorted order;
// enum variants with data are a vec of [symbol, ...fields].

export const scSym = (s: string) => xdr.ScVal.scvSymbol(s);
export const scAddr = (a: string) => Address.fromString(a).toScVal();
export const scBytes = (b: Uint8Array) => xdr.ScVal.scvBytes(Buffer.from(b));
export const scU32 = (n: number) => xdr.ScVal.scvU32(n);
export const scBool = (b: boolean) => xdr.ScVal.scvBool(b);
export const scString = (s: string) => xdr.ScVal.scvString(s);
export const scVec = (items: xdr.ScVal[]) => xdr.ScVal.scvVec(items);
export const i128 = (n: bigint) => nativeToScVal(n, { type: "i128" });
export const u64 = (n: bigint) => nativeToScVal(n, { type: "u64" });

export function struct(fields: Record<string, xdr.ScVal>): xdr.ScVal {
  const entries = Object.entries(fields).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return xdr.ScVal.scvMap(entries.map(([k, val]) => new xdr.ScMapEntry({ key: scSym(k), val })));
}

/** Map entries must be sorted the way the host orders ScVals. For our keys (signers on the same
 *  verifier, or addresses) comparing XDR bytes gives the same order. */
export function sortedMap(entries: [xdr.ScVal, xdr.ScVal][]): xdr.ScVal {
  const sorted = [...entries].sort((a, b) =>
    Buffer.compare(Buffer.from(a[0].toXdr()), Buffer.from(b[0].toXdr())),
  );
  return xdr.ScVal.scvMap(sorted.map(([key, val]) => new xdr.ScMapEntry({ key, val })));
}

/** `Signer::External(verifier, public_key)`, the shape every key in this product takes. */
export const externalSigner = (verifier: string, publicKey: Uint8Array) =>
  scVec([scSym("External"), scAddr(verifier), scBytes(publicKey)]);

const approverSigner = (
  verifier: string,
  k: Uint8Array | { verifier: string; publicKey: Uint8Array },
) =>
  k instanceof Uint8Array ? externalSigner(verifier, k) : externalSigner(k.verifier, k.publicKey);

export type CardRules = {
  /** The card's own key, 32 raw ed25519 bytes. */
  cardKey: Uint8Array;
  /** Keys that can approve a payment above `approvalAbove`: raw ed25519 bytes, or a key with its
   *  own verifier (a passkey owner approving). */
  approvers?: (Uint8Array | { verifier: string; publicKey: Uint8Array })[];
  perTxLimit?: bigint;
  periodLimit: bigint;
  /** 0 means the budget never refills. */
  periodSecs?: bigint;
  /** 0 means no payment needs a second approval. */
  approvalAbove?: bigint;
  merchants?: string[];
  categories?: string[];
};

export type CardContracts = { token: string; verifier: string };

/** `CardParams` as `card_policy` reads it. */
export function cardParams(c: CardContracts, r: CardRules): xdr.ScVal {
  return struct({
    token: scAddr(c.token),
    card_signer: externalSigner(c.verifier, r.cardKey),
    approvers: scVec((r.approvers ?? []).map((k) => approverSigner(c.verifier, k))),
    per_tx_limit: i128(r.perTxLimit ?? 0n),
    period_limit: i128(r.periodLimit),
    period_secs: u64(r.periodSecs ?? 0n),
    approval_above: i128(r.approvalAbove ?? 0n),
    merchants: scVec((r.merchants ?? []).map(scAddr)),
    categories: scVec((r.categories ?? []).map(scSym)),
  });
}

/**
 * The five arguments of `add_context_rule` for a card: named, optionally expiring at a ledger,
 * signed by the card key and its approvers, enforced by `card_policy`.
 *
 * Scope `any` (the default) is a Default rule, so the card can also pay a merchant that settles in
 * another asset through `merchant_pay`, which is a call on a second contract. `card_policy` then
 * refuses every call but the card's two shapes. Scope `token` is the older USDC-only rule.
 */
export function addCardRuleArgs(
  c: CardContracts & { policy: string; scope?: "any" | "token" },
  name: string,
  rules: CardRules,
  validUntilLedger?: number,
): xdr.ScVal[] {
  const signers = [
    externalSigner(c.verifier, rules.cardKey),
    ...(rules.approvers ?? []).map((k) => approverSigner(c.verifier, k)),
  ];
  return [
    c.scope === "token"
      ? scVec([scSym("CallContract"), scAddr(c.token)])
      : scVec([scSym("Default")]),
    scString(name),
    validUntilLedger === undefined ? xdr.ScVal.scvVoid() : scU32(validUntilLedger),
    scVec(signers),
    xdr.ScVal.scvMap([new xdr.ScMapEntry({ key: scAddr(c.policy), val: cardParams(c, rules) })]),
  ];
}

/** A key with the verifier that checks it: an ed25519 key or a passkey. */
export type KeyRef = { verifier: string; publicKey: Uint8Array };

export type RecoveryRules = {
  /** The guardians' ed25519 public keys, 32 raw bytes each. */
  guardians: Uint8Array[];
  /** How many must agree. At least 1, at most `guardians.length`. */
  threshold: number;
  /** Seconds between starting a recovery and finishing it, during which the owner can cancel. */
  delaySecs: bigint;
};

/** The five arguments of `add_context_rule` for the recovery rule: scoped to the account's own
 *  calls, signed by the guardians, enforced by `recovery_policy`. */
export function addRecoveryRuleArgs(
  account: string,
  c: { verifier: string; policy: string },
  r: RecoveryRules,
): xdr.ScVal[] {
  return [
    scVec([scSym("CallContract"), scAddr(account)]),
    scString("recovery"),
    xdr.ScVal.scvVoid(),
    scVec(r.guardians.map((g) => externalSigner(c.verifier, g))),
    xdr.ScVal.scvMap([
      new xdr.ScMapEntry({
        key: scAddr(c.policy),
        val: struct({ threshold: scU32(r.threshold), delay_secs: u64(r.delaySecs) }),
      }),
    ]),
  ];
}

/** `start_recovery(new_owner)` and `recover(new_owner)` on the account, both signed by guardians. */
export const startRecoveryArgs = (newOwner: KeyRef) => [
  externalSigner(newOwner.verifier, newOwner.publicKey),
];
export const recoverArgs = startRecoveryArgs;

/**
 * Soroswap's `swap_exact_tokens_for_tokens(amount_in, amount_out_min, path, to, deadline)`: sell
 * exactly `amountIn` of `path[0]`, refuse unless at least `minOut` of the last token comes back.
 * The router takes the input from `to` and pays the output to `to`, so `to` is the account.
 */
export const swapArgs = (
  amountIn: bigint,
  minOut: bigint,
  path: readonly string[],
  to: string,
  deadline: bigint,
) => [i128(amountIn), i128(minOut), scVec(path.map(scAddr)), scAddr(to), u64(deadline)];

/**
 * Soroswap's `add_liquidity(token_a, token_b, a_desired, b_desired, a_min, b_min, to, deadline)`:
 * takes up to the desired amounts from `to` at the pool's price, at least the minimums, and gives
 * `to` the share.
 */
export const addLiquidityArgs = (
  tokenA: string,
  tokenB: string,
  amountA: bigint,
  amountB: bigint,
  minA: bigint,
  minB: bigint,
  to: string,
  deadline: bigint,
) => [
  scAddr(tokenA),
  scAddr(tokenB),
  i128(amountA),
  i128(amountB),
  i128(minA),
  i128(minB),
  scAddr(to),
  u64(deadline),
];

/** `remove_liquidity(token_a, token_b, liquidity, a_min, b_min, to, deadline)`: the share back to both tokens. */
export const removeLiquidityArgs = (
  tokenA: string,
  tokenB: string,
  shares: bigint,
  minA: bigint,
  minB: bigint,
  to: string,
  deadline: bigint,
) => [
  scAddr(tokenA),
  scAddr(tokenB),
  i128(shares),
  i128(minA),
  i128(minB),
  scAddr(to),
  u64(deadline),
];

/**
 * `merchant_pay.pay(from, merchant, amount, min_out, deadline)`: pays `amount` USDC from `from`,
 * and the merchant receives at least `minOut` of the asset it settles in.
 */
export const merchantPayArgs = (
  from: string,
  merchant: string,
  amount: bigint,
  minOut: bigint,
  deadline: bigint,
) => [scAddr(from), scAddr(merchant), i128(amount), i128(minOut), u64(deadline)];
