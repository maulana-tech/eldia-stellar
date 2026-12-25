"use client";
import type { SigningKey } from "@eldia/stellar";
import { formatUsdc, USDC_UNIT } from "@eldia/stellar";
import { useSignedCall } from "../../hooks/useSignedCall";
import type { EldiaAccount, IssuedCard } from "../../lib/eldia/api";
import { OWNER_RULE, transferCall } from "../../lib/eldia/cards";
import { Card, PendingLabel, TransactionStatus } from "../ui";

export const POCKET_MOVES = [5n, 10n, 25n] as const;

/**
 * A card's own balance: what it can spend, whatever its limit says, because it is all the card's
 * account holds. Money goes in from the main account and back again with ordinary transfers, both
 * signed by the owner's key, which owns both accounts.
 */
export function PocketMoney({
  main,
  pocket,
  card,
  owner,
}: {
  main: EldiaAccount;
  pocket: string;
  card: IssuedCard;
  owner: SigningKey | null;
}) {
  const call = useSignedCall();
  const busy = call.phase === "signing" || call.phase === "confirming";
  const held = BigInt(card.pocket?.balance.units ?? "0");
  const free = BigInt(main.balance.units);
  const move = (from: string, to: string, amount: bigint) => {
    if (!owner) return;
    void call.run(transferCall(from, to, amount), from, OWNER_RULE, [owner]);
  };
  const button =
    "h-10 flex-1 rounded-[8px] border border-line-2 bg-card text-[13px] font-semibold transition-colors hover:bg-pill disabled:opacity-50";
  return (
    <Card className="mb-4 px-5 py-3.5">
      <div className="flex items-baseline justify-between gap-3">
        <div className="text-[13.5px] font-semibold">Its own balance</div>
        <div className="text-[13.5px] font-semibold tabular-nums">{formatUsdc(held)} USDC</div>
      </div>
      <div className="text-xs text-muted">
        {card.name} spends only this, kept apart from your account. Move money in or back.
      </div>
      <div className="mt-3 flex gap-2">
        {POCKET_MOVES.map((n) => (
          <button
            key={n.toString()}
            type="button"
            disabled={busy || !owner || free < n * USDC_UNIT}
            onClick={() => move(main.address, pocket, n * USDC_UNIT)}
            className={button}
          >
            Move {n.toString()} in
          </button>
        ))}
      </div>
      <button
        type="button"
        disabled={busy || !owner || held === 0n}
        onClick={() => move(pocket, main.address, held)}
        className={`${button} mt-2 w-full`}
      >
        Move all back
      </button>
      {busy ? (
        <p className="mt-2 text-[12px] text-muted">
          <PendingLabel status={call.phase === "signing" ? "signing" : "confirming"} />
        </p>
      ) : null}
      {call.phase === "failed" && call.error ? (
        <TransactionStatus status="failed" detail={call.error} className="mt-2" />
      ) : null}
    </Card>
  );
}
