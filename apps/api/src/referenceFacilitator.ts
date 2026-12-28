// The x402 Foundation's own facilitator for Stellar (`@x402/stellar`, `ExactStellarScheme`), run
// inside the API with two changes, so a card's payment can be settled by the reference code:
//
//   1. the fee ceiling is 1,000,000 stroops: a card payment runs the account's verifier and its
//      policy, about 300,000, and the default ceiling is 50,000;
//   2. an event from Eldia's card policies is set aside before the reference event check, which
//      allows no contract event but the token's `transfer` (`card_policy` publishes `card_spent`).
//
// Everything else is the reference code: one transfer of the asset, from the payer, to `payTo`, of
// the amount, the auth entries, the fee, the settlement and its poll. Its key is its own, not the
// relayer's (`FACILITATOR_SECRET`, or a fresh friendbot key), and it only pays fees.
//
// `apps/stellar-demo/src/facilitator.ts` serves the same scheme on its own port.

import { TESTNET } from "@eldia/stellar";
import { Address, Keypair, xdr } from "@stellar/stellar-sdk";
import type {
  PaymentPayload,
  PaymentRequirements,
  SettleResponse,
  VerifyResponse,
} from "@x402/core/types";
import { createEd25519Signer } from "@x402/stellar";
import { ExactStellarScheme } from "@x402/stellar/exact/facilitator";

export const REFERENCE_NETWORK = "stellar:testnet";
export const REFERENCE_MAX_FEE_STROOPS = 1_000_000;
/** Contracts whose own events are not a payment: Eldia's card policies, current and previous. */
const POLICIES = new Set<string>([TESTNET.card_policy, TESTNET.card_policy_previous]);

type DiagnosticEvent = { event: unknown };
// The events come parsed (fields) or as XDR (methods), depending on the SDK build: read either.
// biome-ignore lint/suspicious/noExplicitAny: XDR or parsed, read the same way
const field = (o: unknown, k: string): any => {
  const v = (o as Record<string, unknown> | null)?.[k];
  return typeof v === "function" ? (v as () => unknown).call(o) : v;
};

/** An event a card policy published that is not a transfer: set aside, the rest checked. */
export function fromCardPolicy(d: DiagnosticEvent): boolean {
  const e = d.event;
  if (field(field(e, "type"), "name") !== "contract") return false;
  const id = field(e, "contractId");
  if (!id) return false;
  const address = Address.fromScAddress(xdr.ScAddress.scAddressTypeContract(id)).toString();
  if (!POLICIES.has(address)) return false;
  const first = field(field(field(e, "body"), "v0"), "topics")?.[0];
  const isSymbol = field(first, "switch")?.name === "scvSymbol" || first?.type === "scvSymbol";
  return !(isSymbol && String(field(first, "sym")) === "transfer");
}

/** The reference scheme with its event check given a card policy's events set aside. */
export function withCardPolicies(scheme: ExactStellarScheme): ExactStellarScheme {
  const reference = (scheme as unknown as Record<string, (...a: unknown[]) => unknown>)
    .validateSimulationEvents;
  if (typeof reference !== "function")
    throw new Error("ExactStellarScheme has no event check to wrap here");
  Object.assign(scheme, {
    validateSimulationEvents(events: DiagnosticEvent[], ...rest: unknown[]) {
      return reference.call(
        scheme,
        events.filter((d) => !fromCardPolicy(d)),
        ...rest,
      );
    },
  });
  return scheme;
}

async function facilitatorKey(): Promise<Keypair> {
  if (process.env.FACILITATOR_SECRET) return Keypair.fromSecret(process.env.FACILITATOR_SECRET);
  const kp = Keypair.random();
  const res = await fetch(`https://friendbot.stellar.org/?addr=${kp.publicKey()}`);
  if (!res.ok) throw new Error(`friendbot ${res.status} for the facilitator's key`);
  return kp;
}

export function makeReferenceScheme(key: Keypair, rpcUrl?: string): ExactStellarScheme {
  return withCardPolicies(
    new ExactStellarScheme([createEd25519Signer(key.secret(), REFERENCE_NETWORK)], {
      maxTransactionFeeStroops: REFERENCE_MAX_FEE_STROOPS,
      ...(rpcUrl ? { rpcConfig: { url: rpcUrl } } : {}),
    }),
  );
}

let made: Promise<ExactStellarScheme> | null = null;
/** The API's one reference facilitator, made on first use (a friendbot key takes a moment). */
export function referenceScheme(rpcUrl?: string): Promise<ExactStellarScheme> {
  made ??= facilitatorKey()
    .then((k) => makeReferenceScheme(k, rpcUrl))
    .catch((e) => {
      made = null;
      throw e;
    });
  return made;
}

// One settlement at a time: the facilitator's key has one sequence number.
let queue: Promise<unknown> = Promise.resolve();
const serial = <T>(f: () => Promise<T>): Promise<T> => {
  const run = queue.then(f, f);
  queue = run.catch(() => {});
  return run;
};

export type Reference = {
  supported(): Promise<Record<string, unknown>>;
  verify(p: PaymentPayload, r: PaymentRequirements): Promise<VerifyResponse>;
  settle(p: PaymentPayload, r: PaymentRequirements): Promise<SettleResponse>;
};

export function reference(rpcUrl?: string): Reference {
  return {
    async supported() {
      const s = await referenceScheme(rpcUrl);
      return {
        kinds: [
          {
            x402Version: 2,
            scheme: "exact",
            network: REFERENCE_NETWORK,
            extra: s.getExtra(REFERENCE_NETWORK),
          },
        ],
        signers: { [REFERENCE_NETWORK]: s.getSigners(REFERENCE_NETWORK) },
      };
    },
    verify: async (p, r) => (await referenceScheme(rpcUrl)).verify(p, r),
    settle: async (p, r) => {
      const s = await referenceScheme(rpcUrl);
      return serial(() => s.settle(p, r));
    },
  };
}
