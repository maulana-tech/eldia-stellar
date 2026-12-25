// A paid data API, the way an AI agent meets one: HTTP 402 Payment Required.
//
//   bun run --cwd apps/stellar-demo provider      (on :3009, or PROVIDER_PORT)
//
// A request without payment gets a 402 and the terms: this much USDC, to this address, on Stellar
// testnet. The client pays on chain and asks again with the transaction hash in `X-Payment`. The
// provider then reads that transaction from the RPC itself, finds a USDC transfer to its own
// address of at least the price, and only then answers. One transaction buys one answer.
//
// This is the x402 shape (402, terms, pay, retry with proof), verified by the provider against the
// chain rather than through a facilitator service. The payer here is a card on a smart account, so
// whether it may pay at all, and how much, was already decided by the card policy on chain.

import { formatUsdc, MERCHANTS, NETWORK, TESTNET, USDC_UNIT } from "@eldia/stellar";
import { rpc, scValToNative } from "@stellar/stellar-sdk";

export const PRICE = BigInt(process.env.PRICE_UNITS ?? String(USDC_UNIT / 2n)); // 0.50 USDC
const provider = MERCHANTS.find((m) => m.category === "software");
if (!provider) throw new Error("no data provider in the registry");
export const PAY_TO = provider.address;

const server = new rpc.Server(process.env.RPC_URL ?? NETWORK.rpcUrl);
const spent = new Set<string>();

export type Terms = {
  x402Version: 1;
  accepts: {
    scheme: "exact";
    network: "stellar-testnet";
    asset: string;
    payTo: string;
    maxAmountRequired: string;
    resource: string;
    description: string;
  }[];
};

const terms = (resource: string): Terms => ({
  x402Version: 1,
  accepts: [
    {
      scheme: "exact",
      network: "stellar-testnet",
      asset: TESTNET.usdc_sac,
      payTo: PAY_TO,
      maxAmountRequired: PRICE.toString(),
      resource,
      description: `One answer from ${provider.name}, ${formatUsdc(PRICE)} USDC`,
    },
  ],
});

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

/** The API itself. Free to ask, and a 402 with the terms until a payment is shown. */
export function startProvider(port = Number(process.env.PROVIDER_PORT ?? 3009)) {
  return Bun.serve({
    port,
    async fetch(req) {
      const url = new URL(req.url);
      if (url.pathname !== "/quote") return new Response("not found", { status: 404 });
      const resource = url.toString();
      const proof = req.headers.get("x-payment");
      if (!proof) return Response.json(terms(resource), { status: 402 });
      if (!/^[0-9a-f]{64}$/.test(proof)) {
        return Response.json(
          { ...terms(resource), error: "X-Payment is a transaction hash" },
          {
            status: 402,
          },
        );
      }
      if (spent.has(proof)) {
        return Response.json(
          { ...terms(resource), error: "that payment was already used" },
          {
            status: 402,
          },
        );
      }
      const paid = await paidIn(proof).catch(() => 0n);
      if (paid < PRICE) {
        return Response.json(
          { ...terms(resource), error: `found ${formatUsdc(paid)} USDC to ${PAY_TO} in it` },
          { status: 402 },
        );
      }
      spent.add(proof);
      // The data an agent would pay for. A fixed sample: the point is the payment, not the feed.
      const symbol = url.searchParams.get("symbol") ?? "XLM";
      return Response.json(
        { symbol, price: "0.4321", source: provider?.name, paidWith: proof },
        { headers: { "x-payment-response": proof } },
      );
    },
  });
}

if (import.meta.main) {
  const s = startProvider();
  console.log(
    `${provider.name} on http://localhost:${s.port}/quote, ${formatUsdc(PRICE)} USDC a request`,
  );
}
