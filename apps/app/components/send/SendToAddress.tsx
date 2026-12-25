"use client";
import { formatUsdc } from "@eldia/stellar";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useCardAccount } from "../../hooks/useCardAccount";
import { useOwnerKey } from "../../hooks/useOwnerKey";
import { useSignedCall } from "../../hooks/useSignedCall";
import { CONTRACTS } from "../../lib/eldia/api";
import { OWNER_RULE, paymentCall, transferCall } from "../../lib/eldia/cards";
import { loadPayees, type Payee, savePayee } from "../../lib/payees";
import { Segmented } from "../ui";
import { PayForm } from "./PayForm";

/** The owner sending from the account: signed by this device's key, under the owner's rule. */
export function SendToAddress() {
  const router = useRouter();
  const { account } = useCardAccount();
  const key = useOwnerKey();
  const call = useSignedCall();
  const eurc = account?.eurc ? BigInt(account.eurc.units) : 0n;
  // EURC is offered only to an account that holds some: otherwise the choice is noise.
  const [asset, setAsset] = useState<"USDC" | "EURC">("USDC");
  const sending = eurc > 0n ? asset : "USDC";
  const balance = account ? (sending === "EURC" ? eurc : BigInt(account.balance.units)) : null;
  const [payees, setPayees] = useState<Payee[]>([]);
  // Read after mount: storage is not there during the server render.
  useEffect(() => {
    const frame = requestAnimationFrame(() => setPayees(loadPayees()));
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <PayForm
      title="Send"
      available={balance}
      availableLabel={
        balance === null ? "Reading balance…" : `${formatUsdc(balance)} ${sending} in your account`
      }
      phase={call.phase}
      error={call.error}
      hash={call.hash}
      onRetry={call.reset}
      onDone={() => router.push("/home")}
      ready={Boolean(account && key)}
      payees={{ list: payees, save: (p) => setPayees(savePayee(p)) }}
      asset={sending}
      assetPicker={
        eurc > 0n ? (
          <Segmented
            className="mb-3"
            label="What to send"
            variant="period"
            options={["USDC", "EURC"] as const}
            value={sending}
            onChange={setAsset}
          />
        ) : null
      }
      onPay={async (to, amount) => {
        if (!account || !key) return;
        // USDC to a shop paid in XLM goes through merchant_pay, as from a card.
        const c =
          sending === "EURC"
            ? transferCall(account.address, to, amount, CONTRACTS.eurc_sac)
            : await paymentCall(account.address, to, amount);
        if (c) void call.run(c, account.address, OWNER_RULE, [key]);
      }}
    />
  );
}
