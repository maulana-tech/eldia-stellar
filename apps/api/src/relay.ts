import {
  CCTP,
  CCTP_CHAINS,
  credentialAddress,
  FORWARD_HOOK,
  isStellarAddress,
  isSwapPath,
  poolOfTokens,
} from "@eldia/stellar";
import { scValToNative, xdr } from "@stellar/stellar-sdk";
import { isCardAccount, prepare, RelayError, submit } from "./chain";
import { dep } from "./env";
import { notify, paidText, refusedText, signedRule } from "./notices";
import { rulesOf } from "./reads";

/**
 * What the relayer will pay for. Anything else is refused before it is simulated: the relayer is
 * a fee payer for this product's cards, not a free gateway to every contract on testnet.
 *
 * Each entry names the argument that must be a card account, so a call cannot be aimed at
 * somebody else's contract and still ride on our fees.
 */
const ACCOUNT_FNS = new Set([
  "add_context_rule",
  "remove_context_rule",
  "update_context_rule_name",
  "update_context_rule_valid_until",
  // Recovery. Whether the guardians may make these calls is the recovery policy's decision.
  "start_recovery",
  "recover",
]);

export type Call = { contract: string; fn: string; args: xdr.ScVal[] };

const bytesOf = (v: unknown) => (v instanceof Uint8Array ? v : null);
const equal = (a: Uint8Array | null, b: Uint8Array) =>
  a !== null && a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * A burn for another chain through Circle's CCTP: USDC only, to a chain Circle forwards to, with
 * Circle's forwarding hook and nobody named as the caller. Anything else could mint where nobody
 * submits it, and the USDC would be burned with nothing on the other side.
 */
function checkCctpBurn(call: Call, arg: (i: number) => unknown): void {
  if (arg(4) !== dep.usdc_sac) throw new RelayError("CCTP burns USDC only");
  const domain = Number(arg(2));
  if (!CCTP_CHAINS.some((c) => c.domain === domain))
    throw new RelayError(`Circle does not forward to domain ${domain} from here`);
  if (!equal(bytesOf(arg(5)), new Uint8Array(32)))
    throw new RelayError("a forwarded burn names no destination caller");
  if (!equal(bytesOf(arg(8)), FORWARD_HOOK))
    throw new RelayError("a burn from here carries Circle's forwarding hook");
  if (call.args.length !== 9)
    throw new RelayError("deposit_for_burn_with_hook takes nine arguments");
}

const isCctpCall = (call: Call) =>
  (call.contract === dep.usdc_sac && call.fn === "approve") ||
  (call.contract === CCTP.tokenMessengerMinter && call.fn === "deposit_for_burn_with_hook");

/** The account paying in a CCTP call, once the call is one the relayer pays for. */
function cctpAccount(call: Call, arg: (i: number) => unknown): unknown {
  // An allowance for Circle's TokenMessengerMinter, and nobody else: the first half of a burn.
  if (call.fn === "approve") {
    if (arg(1) !== CCTP.tokenMessengerMinter)
      throw new RelayError("the relayer pays for an allowance to Circle's CCTP only");
  } else checkCctpBurn(call, arg);
  return arg(0);
}

export async function checkCall(call: Call): Promise<void> {
  const arg = (i: number) => {
    const v = call.args[i];
    return v ? scValToNative(v) : undefined;
  };
  let account: unknown;
  // USDC or EURC out of a card account. A card itself can only move USDC: card_policy refuses the
  // EURC contract, so EURC is the owner's to send.
  if ((call.contract === dep.usdc_sac || call.contract === dep.eurc_sac) && call.fn === "transfer")
    account = arg(0);
  else if (
    (call.contract === dep.card_policy || call.contract === dep.card_policy_previous) &&
    (call.fn === "set_frozen" || call.fn === "set_limits")
  )
    account = arg(0);
  // Pay a merchant in its own asset. The card's limits and merchants are card_policy's to check.
  else if (call.contract === dep.merchant_pay && call.fn === "pay") account = arg(0);
  else if (call.contract === dep.recovery_policy && call.fn === "cancel") account = arg(0);
  else if (isCctpCall(call)) account = cctpAccount(call, arg);
  else if (call.contract === dep.soroswap_router && call.fn === "swap_exact_tokens_for_tokens") {
    // Only the routes `swapPath` in `@eldia/stellar` gives (the fewest pools between two assets), so the fee
    // payer is not a router for any token.
    const path = arg(2);
    if (!isSwapPath(path, dep))
      throw new RelayError("the relayer pays only for swaps along the pools Eldia lists");
    account = arg(3);
  } else if (
    call.contract === dep.soroswap_router &&
    (call.fn === "add_liquidity" || call.fn === "remove_liquidity")
  ) {
    // A share of one of our two pools (`POOLS` in `@eldia/stellar`), paid from and to the same
    // account: Soroswap takes both tokens, or the share, from `to`, and gives back to `to`.
    if (!poolOfTokens(arg(0), arg(1), dep))
      throw new RelayError("the relayer pays for the USDC/XLM and XLM/EURC pools only");
    account = arg(call.fn === "add_liquidity" ? 6 : 5);
  } else if (ACCOUNT_FNS.has(call.fn)) account = call.contract;
  else throw new RelayError(`the relayer does not pay for ${call.fn} on ${call.contract}`);
  if (!isStellarAddress(account) || !(await isCardAccount(account))) {
    throw new RelayError("the paying account is not a card account");
  }
}

export function parseCall(body: unknown): Call {
  const b = body as { contract?: unknown; fn?: unknown; args?: unknown };
  if (!isStellarAddress(b.contract) || !b.contract.startsWith("C"))
    throw new RelayError("bad contract");
  if (typeof b.fn !== "string" || !/^[a-z_]{1,32}$/.test(b.fn)) throw new RelayError("bad fn");
  // Nine: a CCTP burn with its hook is the longest call the relayer pays for.
  if (!Array.isArray(b.args) || b.args.length > 9) throw new RelayError("bad args");
  const args = b.args.map((a) => {
    if (typeof a !== "string") throw new RelayError("args are base64 XDR");
    return xdr.ScVal.fromXDR(a, "base64");
  });
  return { contract: b.contract, fn: b.fn, args };
}

export function parseAuth(body: unknown): xdr.SorobanAuthorizationEntry[] {
  const auth = (body as { auth?: unknown }).auth;
  if (!Array.isArray(auth) || auth.length === 0 || auth.length > 4)
    throw new RelayError("bad auth");
  return auth.map((a) => {
    if (typeof a !== "string") throw new RelayError("auth entries are base64 XDR");
    return xdr.SorobanAuthorizationEntry.fromXDR(a, "base64");
  });
}

export async function prepareCall(body: unknown) {
  const call = parseCall(body);
  await checkCall(call);
  const r = await prepare(call.contract, call.fn, call.args);
  if (!r.ok) return r;
  return {
    ok: true as const,
    latestLedger: r.latestLedger,
    entries: r.entries.map((e) => e.toXDR("base64")),
  };
}

export async function submitCall(body: unknown) {
  const call = parseCall(body);
  await checkCall(call);
  const auth = parseAuth(body);
  const r = await submit(call.contract, call.fn, call.args, auth);
  // A refusal is recorded before the answer, so whoever reads the notices next finds it (an agent's
  // screen reads them the moment it is refused). A payment's notice can follow its own answer.
  const told = tellOwner(call, auth, r).catch(() => {});
  if (!r.ok) await told;
  return r.ok ? { ...r, value: jsonable(r.value) } : r;
}

/**
 * A card's payment, sent or refused, as a notice for its owner. Only a card's (a rule other than
 * the owner's) and only a payment: the owner does not need telling about their own taps.
 */
export async function tellOwner(
  call: Call,
  auth: xdr.SorobanAuthorizationEntry[],
  r: Awaited<ReturnType<typeof submit>>,
) {
  const entry = auth[0];
  if (!entry) return;
  const ruleId = signedRule(entry);
  const account = credentialAddress(entry);
  const payment =
    ((call.contract === dep.usdc_sac && call.fn === "transfer") ||
      (call.contract === dep.merchant_pay && call.fn === "pay")) &&
    call.args.length >= 3;
  if (!ruleId || !account || !payment) return;
  const arg = (i: number) => scValToNative(call.args[i] as xdr.ScVal);
  const to = String(arg(1));
  const amount = arg(2) as bigint;
  const card = (await rulesOf(account)).find((x) => x.id === ruleId)?.name ?? "A card";
  if (r.ok) {
    notify({ account, ruleId, kind: "paid", txHash: r.hash, ...paidText(card, amount, to) });
  } else if ("refused" in r && r.refused) {
    notify({
      account,
      ruleId,
      kind: "refused",
      txHash: null,
      ...refusedText(card, r.refused.code, amount, to),
    });
  }
}

/** bigints and bytes as strings, so a return value survives JSON. */
export function jsonable(v: unknown): unknown {
  if (typeof v === "bigint") return v.toString();
  if (v instanceof Uint8Array) return Buffer.from(v).toString("hex");
  if (Array.isArray(v)) return v.map(jsonable);
  if (v && typeof v === "object") {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, jsonable(x)]));
  }
  return v;
}
