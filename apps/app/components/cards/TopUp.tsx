"use client";
import type { SigningKey } from "@eldia/stellar";
import { formatUsdc, USDC_UNIT } from "@eldia/stellar";
import { useSignedCall } from "../../hooks/useSignedCall";
import type { IssuedCard } from "../../lib/eldia/api";
import { limitsCall, OWNER_RULE } from "../../lib/eldia/cards";
import { periodLabel } from "../../lib/eldia/rules";
import { Card, PendingLabel, TransactionStatus } from "../ui";

export const TOP_UPS = [10n, 25n, 50n] as const;

/** The limits after adding `add` whole USDC: everything else as it is. */
export function raised(card: IssuedCard, add: bigint) {
  return {
    perTx: BigInt(card.limits.perTx),
    period: BigInt(card.limits.period) + add * USDC_UNIT,
    periodSecs: card.limits.periodSecs,
    approvalAbove: BigInt(card.limits.approvalAbove),
  };
}

/**
 * One tap to give a card more: raises its limit by a round amount through `set_limits`, keeping
 * every other rule. On a card that never refills this is a top-up; on a weekly or monthly card it
 * raises every period from now on, which the line under the buttons says.
 */
export function TopUp({
  account,
  card,
  owner,
}: {
  account: string;
  card: IssuedCard;
  owner: SigningKey | null;
}) {
  const call = useSignedCall();
  const busy = call.phase === "signing" || call.phase === "confirming";
  const refills = card.limits.periodSecs > 0;
  return (
    <Card className="mb-4 px-5 py-3.5">
      <div className="text-[13.5px] font-semibold">Add to the limit</div>
      <div className="text-xs text-muted">
        {refills
          ? `Raises it ${periodLabel(card.limits.periodSecs)} from now on, until you change it.`
          : "Adds to what this card can still spend."}
      </div>
      <div className="mt-3 flex gap-2">
        {TOP_UPS.map((n) => (
          <button
            key={n.toString()}
            type="button"
            disabled={busy || !owner}
            onClick={() => {
              if (!owner) return;
              void call.run(
                limitsCall(account, card.ruleId, raised(card, n), card.policy),
                account,
                OWNER_RULE,
                [owner],
              );
            }}
            className="h-10 flex-1 rounded-[8px] border border-line-2 bg-card text-[13px] font-semibold transition-colors hover:bg-pill disabled:opacity-50"
          >
            +{n.toString()} USDC
          </button>
        ))}
      </div>
      {busy ? (
        <p className="mt-2 text-[12px] text-muted">
          <PendingLabel status={call.phase === "signing" ? "signing" : "confirming"} />
        </p>
      ) : null}
      {call.phase === "done" ? (
        <p className="mt-2 text-[12px] text-muted">
          Limit is now {formatUsdc(BigInt(card.limits.period))} USDC{" "}
          {periodLabel(card.limits.periodSecs)}.
        </p>
      ) : null}
      {call.phase === "failed" && call.error ? (
        <TransactionStatus status="failed" detail={call.error} className="mt-2" />
      ) : null}
    </Card>
  );
}
