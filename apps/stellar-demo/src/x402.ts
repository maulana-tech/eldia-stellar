// x402 version 2 on Stellar, the "exact" scheme, as the spec writes it (coinbase/x402,
// specs/schemes/exact/scheme_exact_stellar.md and specs/transports-v2/http.md).
//
// A server answers 402 with its requirements, base64 JSON in `PAYMENT-REQUIRED`. The client
// builds a transaction with one `transfer(from, payTo, amount)` and signs only its auth entries;
// it sends that transaction, base64 JSON in `PAYMENT-SIGNATURE`. A facilitator checks it and
// sends it with its own account as the source, so the payer never pays a fee. The answer carries
// the settlement in `PAYMENT-RESPONSE`.
//
// The payer here is a card: its auth entries are signed with the card key for the card's rule, and
// the account's `__check_auth` runs `card_policy` when the transaction is simulated and again when
// it is applied. Whatever the facilitator is, a card past its limit cannot be settled.

import { type Ed25519, i128, NETWORK, scAddr, signEntries, TESTNET } from "@eldia/stellar";
import {
  Account,
  Keypair,
  Operation,
  scValToNative,
  Transaction,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk";

export const NETWORK_ID = "stellar:testnet";

export type Requirements = {
  scheme: "exact";
  network: string;
  amount: string;
  asset: string;
  payTo: string;
  maxTimeoutSeconds: number;
  extra: { areFeesSponsored: boolean };
};
export type Resource = { url: string; description: string; mimeType: string };
export type PaymentRequired = {
  x402Version: 2;
  error?: string;
  resource: Resource;
  accepts: Requirements[];
};
export type PaymentPayload = {
  x402Version: 2;
  resource?: Resource;
  accepted: Requirements;
  payload: { transaction: string };
};
export type Verified = { isValid: boolean; invalidReason?: string; payer?: string };
export type Settled = {
  success: boolean;
  transaction: string;
  network: string;
  payer?: string;
  errorReason?: string;
};

export const encode = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64");
export function decode<T>(header: string | null): T | null {
  if (!header) return null;
  try {
    return JSON.parse(Buffer.from(header, "base64").toString("utf8")) as T;
  } catch {
    return null;
  }
}

/** The one call a payment may be: what the transaction says, or null when it is anything else. */
export function transferIn(txXdr: string): {
  contract: string;
  fn: string;
  args: xdr.ScVal[];
  auth: xdr.SorobanAuthorizationEntry[];
} | null {
  let tx: Transaction;
  try {
    const parsed = TransactionBuilder.fromXDR(txXdr, NETWORK.passphrase);
    if (!(parsed instanceof Transaction)) return null;
    tx = parsed;
  } catch {
    return null;
  }
  if (tx.operations.length !== 1) return null;
  const op = tx.operations[0];
  if (op?.type !== "invokeHostFunction") return null;
  if (op.func.type !== "hostFunctionTypeInvokeContract") return null;
  const call = op.func.invokeContract;
  return {
    // Through ScVal, which the SDK turns into the C… form.
    contract: String(scValToNative(xdr.ScVal.scvAddress(call.contractAddress))),
    fn: call.functionName.toString(),
    args: call.args,
    auth: op.auth ?? [],
  };
}

/**
 * A card's payment for `req`: the transfer prepared by the relayer (record mode, so it only learns
 * which auth entries to sign), the entries signed with the card key, and a transaction holding
 * them. The transaction's source is a throwaway key: a facilitator replaces it with its own.
 */
export async function payWithCard(
  api: string,
  card: { account: string; ruleId: number; key: Ed25519 },
  req: Requirements,
  resource: Resource,
): Promise<{ ok: true; payment: PaymentPayload } | { ok: false; error: string }> {
  const args = [scAddr(card.account), scAddr(req.payTo), i128(BigInt(req.amount))];
  const res = await fetch(`${api}/tx/prepare`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      contract: req.asset,
      fn: "transfer",
      args: args.map((a) => a.toXDR("base64")),
    }),
  });
  const p = (await res.json().catch(() => null)) as
    | { ok: true; entries: string[]; latestLedger: number }
    | { ok: false; refused: { code: string } }
    | { error: string }
    | null;
  if (!p) return { ok: false, error: `prepare: HTTP ${res.status}` };
  if ("error" in p) return { ok: false, error: p.error };
  if (!p.ok) return { ok: false, error: p.refused.code };
  // The spec caps the signature's life at the requirement's timeout, about 5 s a ledger.
  const ledgers = Math.ceil(req.maxTimeoutSeconds / 5);
  const { entries } = await signEntries(
    p.entries.map((e) => xdr.SorobanAuthorizationEntry.fromXDR(e, "base64")),
    {
      account: card.account,
      ruleId: card.ruleId,
      keys: [card.key],
      verifier: TESTNET.verifier_ed25519,
    },
    p.latestLedger + ledgers,
    NETWORK.passphrase,
  );
  const tx = new TransactionBuilder(new Account(Keypair.random().publicKey(), "0"), {
    fee: "1",
    networkPassphrase: NETWORK.passphrase,
  })
    .addOperation(
      Operation.invokeContractFunction({
        contract: req.asset,
        function: "transfer",
        args,
        auth: entries,
      }),
    )
    .setTimeout(req.maxTimeoutSeconds)
    .build();
  return {
    ok: true,
    payment: { x402Version: 2, resource, accepted: req, payload: { transaction: tx.toXDR() } },
  };
}

export type Facilitator = {
  name: string;
  verify(p: PaymentPayload, req: Requirements): Promise<Verified>;
  settle(p: PaymentPayload, req: Requirements): Promise<Settled>;
};

/** Any x402 facilitator over HTTP: `POST /verify` and `POST /settle` with the same body. */
export function remoteFacilitator(base: string): Facilitator {
  const call = async <T>(path: string, p: PaymentPayload, req: Requirements) => {
    const res = await fetch(`${base.replace(/\/$/, "")}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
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

/** The spec's structural checks: one transfer of exactly the amount, of the asset, to payTo. */
export function checkShape(p: PaymentPayload, req: Requirements): Verified {
  if (p.x402Version !== 2) return { isValid: false, invalidReason: "invalid_x402_version" };
  const a = p.accepted;
  if (
    a.scheme !== req.scheme ||
    a.network !== req.network ||
    a.asset !== req.asset ||
    a.payTo !== req.payTo ||
    a.amount !== req.amount
  ) {
    return { isValid: false, invalidReason: "accepted_does_not_match_requirements" };
  }
  const t = transferIn(p.payload.transaction);
  if (!t || t.contract !== req.asset || t.fn !== "transfer" || t.args.length !== 3) {
    return { isValid: false, invalidReason: "invalid_exact_stellar_payload_wrong_operation" };
  }
  const [from, to, amount] = t.args.map((v) => scValToNative(v));
  if (String(to) !== req.payTo || BigInt(amount as bigint) !== BigInt(req.amount)) {
    return {
      isValid: false,
      invalidReason: "invalid_exact_stellar_payload_wrong_transfer",
      payer: String(from),
    };
  }
  if (t.auth.length === 0)
    return { isValid: false, invalidReason: "invalid_exact_stellar_payload_unsigned" };
  return { isValid: true, payer: String(from) };
}
