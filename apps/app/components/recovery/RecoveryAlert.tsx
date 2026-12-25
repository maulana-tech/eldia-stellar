"use client";
import { useQuery } from "@tanstack/react-query";
import { useCardAccount } from "../../hooks/useCardAccount";
import { useOwnerKey } from "../../hooks/useOwnerKey";
import { useSignedCall } from "../../hooks/useSignedCall";
import { getRecovery } from "../../lib/eldia/api";
import { cancelRecoveryCall, OWNER_RULE } from "../../lib/eldia/cards";
import { Button, TransactionStatus } from "../ui";

export const whenReady = (readyAt: number) =>
  new Date(readyAt * 1000).toLocaleString(undefined, {
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

/**
 * The owner's warning that a recovery is under way. The whole point of the wait is that the owner
 * sees this and can stop it, so it sits at the top of Home and says plainly what will happen.
 */
export function RecoveryAlert({ className = "" }: { className?: string }) {
  const { account } = useCardAccount();
  const owner = useOwnerKey();
  const call = useSignedCall();
  const address = account?.address;
  const { data, refetch } = useQuery({
    queryKey: ["eldia", "recovery", address],
    queryFn: async () => {
      const r = await getRecovery(address ?? "");
      return r.ok ? r.value : null;
    },
    enabled: !!address,
    refetchInterval: 15_000,
  });
  const pending = data?.setup?.pending;
  if (!pending || !address) return null;

  const stop = async () => {
    const r = await call.run(
      cancelRecoveryCall(address),
      address,
      OWNER_RULE,
      owner ? [owner] : [],
    );
    // A pocket moving with the account is stopped too: each is its own account, signed on its own.
    if (r.ok) {
      for (const p of data?.pockets ?? []) {
        if (!p.pending) continue;
        await call.run(cancelRecoveryCall(p.address), p.address, OWNER_RULE, owner ? [owner] : []);
      }
      void refetch();
    }
  };

  return (
    <div className={`rounded-card border border-warn/40 bg-warn-soft px-5 py-4 ${className}`}>
      <div className="text-[14px] font-semibold text-warn">
        Your account is being moved to a new device
      </div>
      <p className="mt-1 text-[13px] leading-snug text-ink-2">
        Your trusted contacts started it. It can finish after {whenReady(pending.readyAt)}, and from
        then on only the new device can use this account. If you did not ask for this, stop it now.
      </p>
      <Button
        size="md"
        block={false}
        className="mt-3"
        onClick={stop}
        disabled={call.busy || !owner}
      >
        {call.busy ? "Stopping…" : "Stop it"}
      </Button>
      {call.phase === "failed" && call.error ? (
        <TransactionStatus status="failed" detail={call.error} className="mt-3" />
      ) : null}
    </div>
  );
}
