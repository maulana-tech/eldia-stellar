// The reference x402 facilitator for Stellar (`@x402/stellar`, `ExactStellarScheme`), self-hosted,
// with one change so it settles a payment from an Eldia card.
//
//   bun run --cwd apps/stellar-demo facilitator        (http://localhost:4021)
//   (the API serves the same at /facilitator, from apps/api/src/referenceFacilitator.ts)
//   FACILITATOR_URL=http://localhost:4021 bun run --cwd apps/api live:x402
//
// Unchanged it refuses a card payment twice, both in `verify`:
//   1. `fee_exceeds_maximum`: its default ceiling is 50,000 stroops, and a smart account's payment
//      runs its verifier and its policy, about 300,000. Here the ceiling is 1,000,000.
//   2. `event_not_transfer`: it refuses any contract event whose first topic is not `transfer`, and
//      `card_policy` publishes `card_spent` on every payment, which is how the app knows which card
//      paid. Here an event from Eldia's card policies is set aside before the same check runs.
//
// Everything else is the reference code: exactly one transfer of the asset, from the payer, to
// `payTo`, of the amount; the auth entries; the fee; the settlement and its poll. The facilitator's
// key only pays the fee, and the smart account's own checks decide whether the card may pay.

import { Keypair } from "@stellar/stellar-sdk";
import type { PaymentPayload, PaymentRequirements } from "@x402/core/types";
import {
  makeReferenceScheme,
  REFERENCE_NETWORK as NETWORK_ID,
} from "../../api/src/referenceFacilitator";

const PORT = Number(process.env.PORT ?? 4021);

async function facilitatorKey(): Promise<Keypair> {
  if (process.env.FACILITATOR_SECRET) return Keypair.fromSecret(process.env.FACILITATOR_SECRET);
  const kp = Keypair.random();
  const res = await fetch(`https://friendbot.stellar.org/?addr=${kp.publicKey()}`);
  if (!res.ok) throw new Error(`friendbot ${res.status}`);
  return kp;
}

const key = await facilitatorKey();
// The same scheme the API runs at /facilitator: the reference code, its two changes in one place.
const scheme = makeReferenceScheme(key);

type Body = { paymentPayload?: PaymentPayload; paymentRequirements?: PaymentRequirements };
const read = async (req: Request): Promise<Required<Body> | null> => {
  const b = (await req.json().catch(() => ({}))) as Body;
  return b.paymentPayload && b.paymentRequirements ? (b as Required<Body>) : null;
};

const server = Bun.serve({
  port: PORT,
  // A settlement waits for the network to apply it, which can take longer than Bun's default 10 s.
  idleTimeout: 120,
  async fetch(req) {
    const path = new URL(req.url).pathname;
    if (req.method === "GET" && path === "/supported")
      return Response.json({
        kinds: [
          {
            x402Version: 2,
            scheme: "exact",
            network: NETWORK_ID,
            extra: scheme.getExtra(NETWORK_ID),
          },
        ],
        signers: { [NETWORK_ID]: scheme.getSigners(NETWORK_ID) },
      });
    if (req.method !== "POST" || (path !== "/verify" && path !== "/settle"))
      return new Response("not found", { status: 404 });
    const body = await read(req);
    if (!body)
      return Response.json({ error: "paymentPayload and paymentRequirements" }, { status: 400 });
    const r =
      path === "/verify"
        ? await scheme.verify(body.paymentPayload, body.paymentRequirements)
        : await scheme.settle(body.paymentPayload, body.paymentRequirements);
    console.log(`  ${path.slice(1)}: ${JSON.stringify(r)}`);
    return Response.json(r);
  },
});

console.log(
  `reference x402 facilitator (@x402/stellar) on testnet at http://localhost:${server.port}, fees paid by ${key.publicKey()}`,
);
