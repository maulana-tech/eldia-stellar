// Paid APIs served by the API itself, the way an AI agent meets one: HTTP 402 Payment Required,
// x402 version 2, the "exact" scheme on Stellar testnet. The list, with prices and payees, is
// `PAID_SERVICES` in `@eldia/stellar`, one per software merchant in the registry.
//
// `GET /x402/<id>` answers 402 with its requirements until it is asked again with a signed
// payment in `PAYMENT-SIGNATURE`. The relayer is the facilitator: it checks the payment's shape,
// sends it the way it sends any card call (so `card_policy` decides on chain whether the card may
// pay this service at all, and this much), then the transaction is read back and the USDC transfer
// to that service found in it before anything is answered. One payment buys one answer, and each
// answer is read from the chain at that moment.

import {
  checkShape,
  decode,
  TESTNET as dep,
  encode,
  formatUsdc,
  NETWORK_ID,
  type PaidService,
  type PaymentPayload,
  type PaymentRequired,
  paidService,
  type Requirements,
  type Settled,
  scAddr,
  transferIn,
} from "@eldia/stellar";
import { rpc, scValToNative } from "@stellar/stellar-sdk";
import { quote, read, server } from "./chain";
import { submitCall } from "./relay";

/** Payments already used, so the same signed transaction buys one answer. In memory. */
const spent = new Set<string>();

export const requirementsFor = (s: PaidService): Requirements => ({
  scheme: "exact",
  network: NETWORK_ID,
  amount: s.price.toString(),
  asset: dep.usdc_sac,
  payTo: s.payTo,
  maxTimeoutSeconds: 60,
  extra: { areFeesSponsored: true },
});

const required = (s: PaidService, url: string, error?: string): PaymentRequired => ({
  x402Version: 2,
  ...(error ? { error } : {}),
  resource: {
    url,
    description: `${s.what}, from ${s.merchant}, ${formatUsdc(s.price)} USDC`,
    mimeType: "application/json",
  },
  accepts: [requirementsFor(s)],
});

/** A 402: the requirements in the header, as the spec puts them, and in the body for people. */
const payFirst = (s: PaidService, url: string, error?: string) => {
  const body = required(s, url, error);
  return Response.json(body, { status: 402, headers: { "PAYMENT-REQUIRED": encode(body) } });
};

/** The USDC that reached `to` in transaction `hash`, read from the RPC. 0 if none. */
async function paidIn(hash: string, to: string): Promise<bigint> {
  const tx = await server.getTransaction(hash);
  if (tx.status !== rpc.Api.GetTransactionStatus.SUCCESS) return 0n;
  let total = 0n;
  for (const ev of tx.events?.contractEventsXdr.flat() ?? []) {
    if (ev.contractId?.toJSON() !== dep.usdc_sac) continue;
    const [name, , dest] = ev.body.v0.topics.map((t) => scValToNative(t));
    if (name !== "transfer" || dest !== to) continue;
    const value = scValToNative(ev.body.v0.data) as bigint | { amount: bigint };
    total += typeof value === "bigint" ? value : value.amount;
  }
  return total;
}

/** Settle through the relayer: the same allowlist and the same refusal as any card payment. */
async function settle(p: PaymentPayload, req: Requirements): Promise<Settled> {
  const shape = checkShape(p, req);
  const fail = (errorReason: string): Settled => ({
    success: false,
    transaction: "",
    network: NETWORK_ID,
    payer: shape.payer,
    errorReason,
  });
  if (!shape.isValid) return fail(shape.invalidReason ?? "invalid");
  const t = transferIn(p.payload.transaction);
  if (!t) return fail("invalid_exact_stellar_payload_wrong_operation");
  const r = await submitCall({
    contract: t.contract,
    fn: t.fn,
    args: t.args.map((a) => a.toXDR("base64")),
    auth: t.auth.map((e) => e.toXDR("base64")),
  });
  if (r.ok) return { success: true, transaction: r.hash, network: NETWORK_ID, payer: shape.payer };
  return fail("refused" in r ? r.refused.code : "failed");
}

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

/** One answer, read now. `summary` is the line an agent's screen shows. */
async function answer(s: PaidService, payer: string): Promise<Record<string, unknown>> {
  if (s.id === "price") {
    const usdc = await quote(10_000_000n, [dep.xlm_sac, dep.usdc_sac]); // 1 XLM
    return {
      summary: `XLM at ${formatUsdc(usdc, 4)} USDC`,
      pair: "XLM/USDC",
      price: formatUsdc(usdc, 4),
      units: usdc.toString(),
      source: "Soroswap on Stellar testnet",
    };
  }
  if (s.id === "ledger") {
    const l = await server.getLatestLedger();
    return {
      summary: `Ledger ${l.sequence.toLocaleString("en-US")}, protocol ${l.protocolVersion}`,
      sequence: l.sequence,
      protocolVersion: l.protocolVersion,
    };
  }
  const [balance, rules] = await Promise.all([
    read(dep.usdc_sac, "balance", [scAddr(payer)]),
    read(payer, "get_context_rules_count", []).catch(() => null),
  ]);
  const units = BigInt(balance as bigint);
  // Rule 0 is the owner; every other live rule is a card.
  const cards = rules === null ? null : Math.max(0, Number(rules) - 1);
  return {
    summary: `${short(payer)} holds ${formatUsdc(units)} USDC${cards === null ? "" : `, ${cards} ${cards === 1 ? "rule" : "rules"} besides the owner`}`,
    account: payer,
    balance: units.toString(),
    rulesBesidesOwner: cards,
  };
}

/** `GET /x402/:id`. */
export async function paid(req: Request, id: string): Promise<Response> {
  const s = paidService(id);
  if (!s) return Response.json({ error: "no such paid API" }, { status: 404 });
  const url = new URL(req.url);
  const resource = `${url.origin}${url.pathname}`;
  const header = req.headers.get("PAYMENT-SIGNATURE");
  if (!header) return payFirst(s, resource);
  const payment = decode<PaymentPayload>(header);
  if (!payment?.payload?.transaction) {
    return payFirst(s, resource, "PAYMENT-SIGNATURE is base64 JSON of a PaymentPayload");
  }
  if (spent.has(payment.payload.transaction)) {
    return payFirst(s, resource, "that payment was already used");
  }
  spent.add(payment.payload.transaction);
  const settled = await settle(payment, requirementsFor(s));
  if (!settled.success) return payFirst(s, resource, settled.errorReason);
  // A settlement is the facilitator's word. The chain's is the transfer in the transaction.
  const got = await paidIn(settled.transaction, s.payTo).catch(() => 0n);
  if (got < s.price) {
    return payFirst(s, resource, `found ${formatUsdc(got)} USDC to ${s.merchant} in it`);
  }
  const body = await answer(s, settled.payer ?? "");
  return Response.json(
    { service: s.id, ...body, at: new Date().toISOString(), paidWith: settled.transaction },
    { headers: { "PAYMENT-RESPONSE": encode(settled) } },
  );
}
