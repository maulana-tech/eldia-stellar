// A paid API served by the API itself, the way an AI agent meets one: HTTP 402 Payment Required,
// x402 version 2, the "exact" scheme on Stellar testnet.
//
// `GET /x402/price` answers 402 with its requirements until it is asked again with a signed
// payment in `PAYMENT-SIGNATURE`. The relayer is the facilitator: it checks the payment's shape,
// sends it the way it sends any card call (so `card_policy` decides on chain whether the card may
// pay at all), then the transaction is read back and the USDC transfer to the provider found in
// it before anything is answered. One payment buys one answer, and the answer is real: what 1 XLM
// fetches in USDC on Soroswap right now.
//
// The payee is the registry's software merchant, so an agent card made from the template (one
// provider, a small daily budget) is the card that may pay it, and any other card is refused by
// the network, not by this file.

import {
  checkShape,
  decode,
  TESTNET as dep,
  encode,
  formatUsdc,
  MERCHANTS,
  NETWORK_ID,
  type PaymentPayload,
  type PaymentRequired,
  type Requirements,
  type Settled,
  transferIn,
  USDC_UNIT,
} from "@eldia/stellar";
import { rpc, scValToNative } from "@stellar/stellar-sdk";
import { quote, server } from "./chain";
import { submitCall } from "./relay";

export const PAID_PRICE = USDC_UNIT / 2n; // 0.50 USDC an answer
const found = MERCHANTS.find((m) => m.category === "software");
if (!found) throw new Error("no software merchant in the registry");
export const PAID_PROVIDER = found;

/** Payments already used, so the same signed transaction buys one answer. In memory. */
const spent = new Set<string>();

export const paidRequirements = (): Requirements => ({
  scheme: "exact",
  network: NETWORK_ID,
  amount: PAID_PRICE.toString(),
  asset: dep.usdc_sac,
  payTo: PAID_PROVIDER.address,
  maxTimeoutSeconds: 60,
  extra: { areFeesSponsored: true },
});

const required = (url: string, error?: string): PaymentRequired => ({
  x402Version: 2,
  ...(error ? { error } : {}),
  resource: {
    url,
    description: `The XLM price in USDC from ${PAID_PROVIDER.name}, ${formatUsdc(PAID_PRICE)} USDC`,
    mimeType: "application/json",
  },
  accepts: [paidRequirements()],
});

/** A 402: the requirements in the header, as the spec puts them, and in the body for people. */
const payFirst = (url: string, error?: string) => {
  const body = required(url, error);
  return Response.json(body, { status: 402, headers: { "PAYMENT-REQUIRED": encode(body) } });
};

/** The USDC that reached the provider in transaction `hash`, read from the RPC. 0 if none. */
async function paidIn(hash: string): Promise<bigint> {
  const tx = await server.getTransaction(hash);
  if (tx.status !== rpc.Api.GetTransactionStatus.SUCCESS) return 0n;
  let total = 0n;
  for (const ev of tx.events?.contractEventsXdr.flat() ?? []) {
    if (ev.contractId?.toJSON() !== dep.usdc_sac) continue;
    const [name, , to] = ev.body.v0.topics.map((t) => scValToNative(t));
    if (name !== "transfer" || to !== PAID_PROVIDER.address) continue;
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

export async function paidPrice(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const resource = `${url.origin}${url.pathname}`;
  const header = req.headers.get("PAYMENT-SIGNATURE");
  if (!header) return payFirst(resource);
  const payment = decode<PaymentPayload>(header);
  if (!payment?.payload?.transaction) {
    return payFirst(resource, "PAYMENT-SIGNATURE is base64 JSON of a PaymentPayload");
  }
  if (spent.has(payment.payload.transaction)) {
    return payFirst(resource, "that payment was already used");
  }
  spent.add(payment.payload.transaction);
  const settled = await settle(payment, paidRequirements());
  if (!settled.success) return payFirst(resource, settled.errorReason);
  // A settlement is the facilitator's word. The chain's is the transfer in the transaction.
  const paid = await paidIn(settled.transaction).catch(() => 0n);
  if (paid < PAID_PRICE) {
    return payFirst(resource, `found ${formatUsdc(paid)} USDC to the provider in it`);
  }
  const xlm = 10_000_000n; // 1 XLM, 7 decimals
  const usdc = await quote(xlm, [dep.xlm_sac, dep.usdc_sac]);
  return Response.json(
    {
      pair: "XLM/USDC",
      price: formatUsdc(usdc, 4),
      units: usdc.toString(),
      source: "Soroswap on Stellar testnet",
      at: new Date().toISOString(),
      paidWith: settled.transaction,
    },
    { headers: { "PAYMENT-RESPONSE": encode(settled) } },
  );
}
