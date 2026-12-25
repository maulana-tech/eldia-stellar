"use client";
import { approveRequest, formatUsdc } from "@eldia/stellar";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useCardAccount } from "../../hooks/useCardAccount";
import { useMerchants } from "../../hooks/useMerchants";
import { useOwnerKey } from "../../hooks/useOwnerKey";
import { useWallet } from "../../hooks/useWallet";
import {
  type Approval,
  declineApproval,
  ELDIA_API_URL,
  eldiaApiEnabled,
  getApprovals,
} from "../../lib/eldia/api";
import { refusalText } from "../../lib/eldia/cards";
import { POLL_ACTIVE } from "../../lib/eldia/polling";
import { Button, Card, Panel, TransactionStatus } from "../ui";

/**
 * Payments from the account's cards that are waiting for the owner. Approving signs the payment's
 * digest with this device's key; the API puts that signature beside the card's and sends it, and
 * the card policy checks both on chain. Declining drops the request; nothing was ever sent.
 *
 * Renders nothing when nothing is waiting.
 */
export function Approvals({
  className = "",
  panel = false,
}: {
  className?: string;
  /** Desktop: render as a dashboard panel rather than a headed card. */
  panel?: boolean;
}) {
  const { address } = useWallet();
  const { account } = useCardAccount();
  const owner = useOwnerKey();
  const merchants = useMerchants();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey: ["eldia", "approvals", address ?? null],
    enabled: Boolean(address && eldiaApiEnabled()),
    refetchInterval: POLL_ACTIVE,
    queryFn: async () => {
      const r = await getApprovals(address as string);
      if (!r.ok) throw new Error(r.message);
      return r.value.approvals;
    },
  });
  const waiting = data ?? [];
  if (waiting.length === 0 && !error) return null;

  const cardName = (a: Approval) =>
    account?.cards.find((c) => c.ruleId === a.ruleId)?.name ?? "A card";
  const payee = (a: Approval) =>
    merchants.find((m) => m.address === a.to)?.name ?? `${a.to.slice(0, 4)}…${a.to.slice(-4)}`;

  const act = async (a: Approval, yes: boolean) => {
    if (!owner) return;
    setBusy(a.id);
    setError(null);
    if (yes) {
      const r = await approveRequest(ELDIA_API_URL, a.id, a.digest ?? "", owner);
      if (!r.ok) setError("refused" in r ? refusalText(r.refused) : r.error);
    } else {
      const r = await declineApproval(a.id);
      if (!r.ok) setError(r.message);
    }
    setBusy(null);
    void queryClient.invalidateQueries({ queryKey: ["eldia"] });
  };

  const rows = waiting.map((a, i) => (
    <div key={a.id} className={`py-3.5 ${i === 0 ? "" : "border-t border-line"}`}>
      <div className="text-[13.5px] font-semibold">
        {cardName(a)} wants to pay {formatUsdc(BigInt(a.amount))} USDC
      </div>
      <div className="mt-0.5 text-xs text-muted">To {payee(a)}</div>
      <div className="mt-3 flex gap-2.5">
        <Button
          size="md"
          className="flex-1"
          disabled={busy !== null || !owner}
          onClick={() => act(a, true)}
        >
          {busy === a.id ? "Sending…" : "Approve"}
        </Button>
        <Button
          size="md"
          variant="outline"
          className="flex-1"
          disabled={busy !== null}
          onClick={() => act(a, false)}
        >
          Decline
        </Button>
      </div>
    </div>
  ));
  const failure = error ? (
    <TransactionStatus status="failed" detail={error} className="mt-3" />
  ) : null;

  if (panel) {
    return (
      <Panel
        eyebrow="Waiting for you"
        sub="Card payments over their limit for approval. Nothing has moved yet."
        className={className}
      >
        <div className="px-5 pb-3">
          {rows}
          {failure}
        </div>
      </Panel>
    );
  }

  return (
    <div className={className}>
      <h2 className="mx-1 mb-2 text-sm font-medium text-muted lg:mx-0 lg:text-[14px] lg:font-semibold lg:text-ink">
        Waiting for you
      </h2>
      <Card className="px-5 py-1">{rows}</Card>
      {failure}
    </div>
  );
}
