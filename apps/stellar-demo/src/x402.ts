// The facilitators the sample provider can use. The protocol itself (types, encoding, the card's
// payment, the structural checks) is `@eldia/stellar`'s `x402.ts`, shared with the API and the app.

import {
  checkShape,
  NETWORK_ID,
  type PaymentPayload,
  type Requirements,
  type Settled,
  transferIn,
  type Verified,
} from "@eldia/stellar";

export {
  checkShape,
  decode,
  encode,
  NETWORK_ID,
  type PaymentPayload,
  type PaymentRequired,
  payWithCard,
  type Requirements,
  type Resource,
  type Settled,
  transferIn,
  type Verified,
} from "@eldia/stellar";

export type Facilitator = {
  name: string;
  verify(p: PaymentPayload, req: Requirements): Promise<Verified>;
  settle(p: PaymentPayload, req: Requirements): Promise<Settled>;
};

/**
 * Any x402 facilitator over HTTP: `POST /verify` and `POST /settle` with the same body. A hosted one
 * that wants a key (Built on Stellar's does) gets it as a bearer token.
 */
export function remoteFacilitator(
  base: string,
  apiKey = process.env.FACILITATOR_API_KEY,
): Facilitator {
  const call = async <T>(path: string, p: PaymentPayload, req: Requirements) => {
    const res = await fetch(`${base.replace(/\/$/, "")}${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}),
      },
      body: JSON.stringify({ x402Version: 2, paymentPayload: p, paymentRequirements: req }),
    });
    return (await res.json()) as T;
  };
  return {
    name: base,
    verify: (p, req) => call<Verified>("/verify", p, req),
    settle: (p, req) => call<Settled>("/settle", p, req),
  };
}

/**
 * Eldia's relayer as the facilitator. It already pays fees for signed card calls and nothing else
 * (its allowlist takes a USDC transfer whose sender is a card account), so settling is handing it
 * the signed entries. A refusal comes back as the card policy's error name and is never sent.
 */
export function relayerFacilitator(api: string): Facilitator {
  return {
    name: `Eldia's relayer at ${api}`,
    verify: async (p, req) => checkShape(p, req),
    async settle(p, req) {
      const shape = checkShape(p, req);
      if (!shape.isValid) {
        return {
          success: false,
          transaction: "",
          network: NETWORK_ID,
          errorReason: shape.invalidReason,
        };
      }
      const t = transferIn(p.payload.transaction);
      if (!t) throw new Error("unreachable: checked above");
      const res = await fetch(`${api}/tx/submit`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          contract: t.contract,
          fn: t.fn,
          args: t.args.map((a) => a.toXDR("base64")),
          auth: t.auth.map((e) => e.toXDR("base64")),
        }),
      });
      const r = (await res.json().catch(() => null)) as Submitted | null;
      const payer = shape.payer;
      if (r && "ok" in r && r.ok) {
        return { success: true, transaction: r.hash, network: NETWORK_ID, payer };
      }
      const reason = whyNot(r, res.status);
      return { success: false, transaction: "", network: NETWORK_ID, payer, errorReason: reason };
    },
  };
}

type Submitted =
  | { ok: true; hash: string }
  | { ok: false; refused: { code: string } }
  | { error: string };

/** Why the relayer did not send it: the card policy's error name when the chain refused. */
function whyNot(r: Submitted | null, status: number): string {
  if (!r) return `HTTP ${status}`;
  if ("refused" in r) return r.refused.code;
  if ("error" in r) return r.error;
  return "failed";
}
