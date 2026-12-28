// The reference x402 facilitator for Stellar (`@x402/stellar`, `ExactStellarScheme`), self-hosted,
// with one change so it settles a payment from an Eldia card.
//
//   bun run --cwd apps/stellar-demo facilitator        (http://localhost:4021)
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

import { TESTNET } from "@eldia/stellar";
import { Address, Keypair, xdr } from "@stellar/stellar-sdk";
import type { PaymentPayload, PaymentRequirements } from "@x402/core/types";
import { createEd25519Signer } from "@x402/stellar";
import { ExactStellarScheme } from "@x402/stellar/exact/facilitator";

const PORT = Number(process.env.PORT ?? 4021);
const NETWORK_ID = "stellar:testnet";
/** Contracts whose own events are not a payment: Eldia's card policies, current and previous. */
const POLICIES = new Set<string>([TESTNET.card_policy, TESTNET.card_policy_previous]);

async function facilitatorKey(): Promise<Keypair> {
  if (process.env.FACILITATOR_SECRET) return Keypair.fromSecret(process.env.FACILITATOR_SECRET);
  const kp = Keypair.random();
  const res = await fetch(`https://friendbot.stellar.org/?addr=${kp.publicKey()}`);
  if (!res.ok) throw new Error(`friendbot ${res.status}`);
  return kp;
}

const key = await facilitatorKey();
const scheme = new ExactStellarScheme([createEd25519Signer(key.secret(), NETWORK_ID)], {
  maxTransactionFeeStroops: 1_000_000,
});

/** The one change: a policy's own event is set aside; the reference check sees the rest. */
type DiagnosticEvent = { event: unknown };
// The events come parsed (fields) or as XDR (methods), depending on the SDK build: read either.
// biome-ignore lint/suspicious/noExplicitAny: XDR or parsed, read the same way
const field = (o: unknown, k: string): any => {
  const v = (o as Record<string, unknown> | null)?.[k];
  return typeof v === "function" ? (v as () => unknown).call(o) : v;
};
const fromPolicy = (d: DiagnosticEvent) => {
  const e = d.event;
  if (field(field(e, "type"), "name") !== "contract") return false;
  const id = field(e, "contractId");
  if (!id) return false;
  const address = Address.fromScAddress(xdr.ScAddress.scAddressTypeContract(id)).toString();
  if (!POLICIES.has(address)) return false;
  const first = field(field(field(e, "body"), "v0"), "topics")?.[0];
  const isSymbol = field(first, "switch")?.name === "scvSymbol" || first?.type === "scvSymbol";
  return !(isSymbol && String(field(first, "sym")) === "transfer");
};
const reference = (scheme as unknown as Record<string, (...a: unknown[]) => unknown>)
  .validateSimulationEvents;
if (typeof reference !== "function") throw new Error("ExactStellarScheme has no event check here");
Object.assign(scheme, {
  validateSimulationEvents(events: DiagnosticEvent[], ...rest: unknown[]) {
    return reference.call(
      scheme,
      events.filter((d) => !fromPolicy(d)),
      ...rest,
    );
  },
});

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
