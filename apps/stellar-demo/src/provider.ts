// A paid data API, the way an AI agent meets one: HTTP 402 Payment Required, x402 version 2.
//
//   bun run --cwd apps/stellar-demo provider      (on :3009, or PROVIDER_PORT)
//
// A request without payment gets a 402 with the requirements in `PAYMENT-REQUIRED`: this much
// USDC, to this address, on Stellar testnet. The client signs a transfer's auth entries and asks
// again with the transaction in `PAYMENT-SIGNATURE`. The provider hands it to a facilitator to
// verify and settle, then reads the transaction back from the RPC itself and finds the USDC
// transfer to its own address before it answers. One payment buys one answer.
//
// The facilitator is `FACILITATOR_URL` when set (any x402 facilitator for stellar:testnet), and
// otherwise Eldia's relayer, which pays the fee for a signed card call and nothing else. The
// payer is a card on a smart account, so whether it may pay at all, and how much, is decided by the
// card policy on chain whichever facilitator sends it.

import { formatUsdc, MERCHANTS, NETWORK, TESTNET, USDC_UNIT } from "@eldia/stellar";
import { rpc, scValToNative } from "@stellar/stellar-sdk";
import {
  decode,
  encode,
  type Facilitator,
  NETWORK_ID,
  type PaymentPayload,
  type PaymentRequired,
  type Requirements,
  relayerFacilitator,
  remoteFacilitator,
} from "./x402";

export const PRICE = BigInt(process.env.PRICE_UNITS ?? String(USDC_UNIT / 2n)); // 0.50 USDC
const found = MERCHANTS.find((m) => m.category === "software");
if (!found) throw new Error("no data provider in the registry");
const provider = found;
export const PAY_TO = provider.address;

const server = new rpc.Server(process.env.RPC_URL ?? NETWORK.rpcUrl);
const spent = new Set<string>();

const API = process.env.API_URL ?? "http://localhost:3001";
export const facilitator: Facilitator = process.env.FACILITATOR_URL
  ? remoteFacilitator(process.env.FACILITATOR_URL)
  : relayerFacilitator(API);

export const requirements = (): Requirements => ({
  scheme: "exact",
  network: NETWORK_ID,
  amount: PRICE.toString(),
  asset: TESTNET.usdc_sac,
  payTo: PAY_TO,
  maxTimeoutSeconds: 60,
  extra: { areFeesSponsored: true },
});

const required = (url: string, error?: string): PaymentRequired => ({
  x402Version: 2,
  ...(error ? { error } : {}),
  resource: {
    url,
    description: `One answer from ${provider.name}, ${formatUsdc(PRICE)} USDC`,
    mimeType: "application/json",
  },
  accepts: [requirements()],
});

/** A 402: the requirements in the header, as the spec puts them, and in the body for people. */
const payFirst = (url: string, error?: string) => {
  const body = required(url, error);
  return Response.json(body, { status: 402, headers: { "PAYMENT-REQUIRED": encode(body) } });
};

/** The USDC that reached `PAY_TO` in transaction `hash`, read from the RPC. 0 if none. */
export async function paidIn(hash: string): Promise<bigint> {
  const tx = await server.getTransaction(hash);
  if (tx.status !== rpc.Api.GetTransactionStatus.SUCCESS) return 0n;
  let total = 0n;
  for (const ev of tx.events?.contractEventsXdr.flat() ?? []) {
    // `toJSON` is the C… form; `toString` is hex.
    if (ev.contractId?.toJSON() !== TESTNET.usdc_sac) continue;
    const [name, , to] = ev.body.v0.topics.map((t) => scValToNative(t));
    if (name !== "transfer" || to !== PAY_TO) continue;
    const value = scValToNative(ev.body.v0.data) as bigint | { amount: bigint };
    total += typeof value === "bigint" ? value : value.amount;
  }
  return total;
}

/** The API itself. Free to ask, and a 402 with the requirements until a payment settles. */
export function startProvider(port = Number(process.env.PROVIDER_PORT ?? 3009)) {
  return Bun.serve({
    port,
    // A facilitator's settle waits for the network, which can pass Bun's default 10 s; a request
    // cut off then is retried by the client with the same payment, already used.
    idleTimeout: 120,
    async fetch(req) {
      const url = new URL(req.url);
      if (url.pathname !== "/quote") return new Response("not found", { status: 404 });
      const header = req.headers.get("PAYMENT-SIGNATURE");
      if (!header) return payFirst(url.toString());
      const payment = decode<PaymentPayload>(header);
      if (!payment?.payload?.transaction) {
        return payFirst(url.toString(), "PAYMENT-SIGNATURE is base64 JSON of a PaymentPayload");
      }
      // One payment, one answer: the same signed transaction is not accepted twice.
      if (spent.has(payment.payload.transaction)) {
        return payFirst(url.toString(), "that payment was already used");
      }
      const need = requirements();
      const verified = await facilitator.verify(payment, need);
      if (!verified.isValid) return payFirst(url.toString(), verified.invalidReason);
      spent.add(payment.payload.transaction);
      const settled = await facilitator.settle(payment, need);
      if (!settled.success) return payFirst(url.toString(), settled.errorReason);
      // A settlement is the facilitator's word. The chain's is the transfer in the transaction.
      const paid = await paidIn(settled.transaction).catch(() => 0n);
      if (paid < PRICE) {
        return payFirst(url.toString(), `found ${formatUsdc(paid)} USDC to ${PAY_TO} in it`);
      }
      // The data an agent would pay for. A fixed sample: the point is the payment, not the feed.
      const symbol = url.searchParams.get("symbol") ?? "XLM";
      return Response.json(
        { symbol, price: "0.4321", source: provider.name, paidWith: settled.transaction },
        { headers: { "PAYMENT-RESPONSE": encode(settled) } },
      );
    },
  });
}

if (import.meta.main) {
  const s = startProvider();
  console.log(
    `${provider.name} on http://localhost:${s.port}/quote, ${formatUsdc(PRICE)} USDC a request, settled by ${facilitator.name}`,
  );
}
