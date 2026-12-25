import { credentialAddress, isStellarAddress } from "@eldia/stellar";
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

/** The two assets an account holds, in either direction, directly. */
export const SWAP_ASSETS = () => [dep.usdc_sac, dep.xlm_sac] as const;

function isSwapPath(path: unknown): boolean {
  if (!Array.isArray(path) || path.length !== 2) return false;
  const [a, b] = SWAP_ASSETS();
  return (path[0] === a && path[1] === b) || (path[0] === b && path[1] === a);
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
  else if (call.contract === dep.soroswap_router && call.fn === "swap_exact_tokens_for_tokens") {
    // Between the account's two assets only, so the fee payer is not a router for any token.
    const path = arg(2);
    if (!isSwapPath(path)) throw new RelayError("the relayer pays for USDC and XLM swaps only");
    account = arg(3);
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
  if (!Array.isArray(b.args) || b.args.length > 8) throw new RelayError("bad args");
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
  void tellOwner(call, auth, r).catch(() => {});
  return r.ok ? { ...r, value: jsonable(r.value) } : r;
}

/**
 * A card's payment, sent or refused, as a notice for its owner. Only a card's (a rule other than
 * the owner's) and only a payment: the owner does not need telling about their own taps.
 */
async function tellOwner(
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
