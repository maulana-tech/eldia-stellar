"use client";
import { formatUsdc } from "@eldia/stellar";
import { useState } from "react";
import { useSignedCall } from "../../hooks/useSignedCall";
import type { OwnerKey } from "../../lib/device";
import type { IssuedCard } from "../../lib/eldia/api";
import { limitsCall, OWNER_RULE } from "../../lib/eldia/cards";
import { PERIODS } from "../../lib/eldia/rules";
import { toUnits } from "../../lib/eldia/templates";
import { Button, PendingLabel, Segmented, TransactionStatus } from "../ui";

const PERIOD_OPTIONS = ["A day", "A week", "A month", "In total"] as const;
type PeriodOption = (typeof PERIOD_OPTIONS)[number];
const PERIOD_SECS: Record<PeriodOption, number> = {
  "A day": PERIODS[0]?.secs ?? 86_400,
  "A week": PERIODS[1]?.secs ?? 604_800,
  "A month": PERIODS[2]?.secs ?? 2_592_000,
  "In total": 0,
};
const optionFor = (secs: number): PeriodOption =>
  (Object.entries(PERIOD_SECS).find(([, s]) => s === secs)?.[0] as PeriodOption) ?? "A week";
/** Base units back to what a person would type: no trailing zeros, empty for none. */
const typed = (units: string) =>
  BigInt(units) === 0n ? "" : formatUsdc(BigInt(units), 7).replace(/\.?0+$/, "");

const input =
  "w-full rounded-[8px] border border-line bg-card px-4 py-3 text-[14px] tabular-nums outline-none placeholder:text-faint focus:border-ink";

/**
 * Change a card's amounts in place, through `card_policy.set_limits`, signed by the owner. The card
 * keeps its key, its places and what it already spent this period. The approval threshold is only
 * offered on a card issued with an approver: the policy refuses one with nobody to approve.
 */
export function EditLimits({
  account,
  card,
  owner,
  onDone,
}: {
  account: string;
  card: IssuedCard;
  owner: OwnerKey | null;
  onDone: () => void;
}) {
  const call = useSignedCall();
  const [limit, setLimit] = useState(typed(card.limits.period));
  const [perTx, setPerTx] = useState(typed(card.limits.perTx));
  const [approval, setApproval] = useState(typed(card.limits.approvalAbove));
  const [period, setPeriod] = useState<PeriodOption>(optionFor(card.limits.periodSecs));
  const hasApprover = BigInt(card.limits.approvalAbove) > 0n;

  const problem =
    toUnits(limit) <= 0n
      ? "Set how much the card can spend."
      : toUnits(perTx) > toUnits(limit)
        ? "One payment cannot be more than the whole limit."
        : null;
  const busy = call.phase === "signing" || call.phase === "confirming";

  return (
    <div className="px-5 pb-4 pt-1">
      <div className="text-[16px] font-semibold">Limits for {card.name}</div>
      <p className="mt-1 text-[13px] text-muted">
        What it already spent this period still counts toward the new limit.
      </p>

      <label className="mt-4 block text-[12.5px] font-medium text-muted" htmlFor="limit">
        How much it can spend (USDC)
      </label>
      <input
        id="limit"
        className={`${input} mt-1.5`}
        inputMode="decimal"
        value={limit}
        onChange={(e) => setLimit(e.target.value)}
      />
      <Segmented
        options={PERIOD_OPTIONS}
        value={period}
        onChange={setPeriod}
        label="Budget period"
        variant="period"
        className="mt-2"
      />

      <label className="mt-4 block text-[12.5px] font-medium text-muted" htmlFor="per-tx">
        Most in one payment (optional)
      </label>
      <input
        id="per-tx"
        className={`${input} mt-1.5`}
        inputMode="decimal"
        value={perTx}
        placeholder="No cap"
        onChange={(e) => setPerTx(e.target.value)}
      />

      {hasApprover ? (
        <>
          <label className="mt-4 block text-[12.5px] font-medium text-muted" htmlFor="approval">
            Needs your approval above
          </label>
          <input
            id="approval"
            className={`${input} mt-1.5`}
            inputMode="decimal"
            value={approval}
            placeholder="Never"
            onChange={(e) => setApproval(e.target.value)}
          />
        </>
      ) : null}

      {call.phase === "failed" && call.error ? (
        <TransactionStatus status="failed" detail={call.error} className="mt-3" />
      ) : null}
      <Button
        className="mt-5"
        disabled={busy || !owner || problem !== null}
        onClick={async () => {
          if (!owner) return;
          const r = await call.run(
            limitsCall(
              account,
              card.ruleId,
              {
                perTx: toUnits(perTx),
                period: toUnits(limit),
                periodSecs: PERIOD_SECS[period],
                approvalAbove: hasApprover ? toUnits(approval) : 0n,
              },
              card.policy,
            ),
            account,
            OWNER_RULE,
            [owner],
          );
          if (r.ok) onDone();
        }}
      >
        {busy ? <PendingLabel status="confirming" /> : (problem ?? "Save limits")}
      </Button>
    </div>
  );
}
