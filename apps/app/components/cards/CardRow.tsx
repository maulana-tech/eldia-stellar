"use client";
import { formatUsdc } from "@eldia/stellar";
import Link from "next/link";
import { cardHref, type IssuedCard, spendable } from "../../lib/eldia/api";
import { periodLabel, spentShare } from "../../lib/eldia/rules";

/** One card the account issued: name, last four, what is left, and a bar of what is spent. */
export function CardRow({ card, first }: { card: IssuedCard; first: boolean }) {
  const share = spentShare(card);
  return (
    <Link
      href={cardHref(card)}
      className={`block py-3.5 text-inherit no-underline ${first ? "" : "border-t border-line"}`}
    >
      <div className="flex items-center gap-[13px]">
        <span className="grid h-9 w-12 shrink-0 place-items-center rounded-[7px] bg-ink text-[10px] font-semibold tracking-wide text-white">
          {card.number.slice(-4)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 truncate text-[13.5px] font-semibold">{card.name}</div>
            {card.frozen ? (
              <span className="shrink-0 rounded-[4px] bg-warn-soft px-2 py-0.5 text-[11px] font-semibold text-warn">
                Frozen
              </span>
            ) : (
              <span className="shrink-0 text-xs font-semibold tabular-nums">
                {formatUsdc(spendable(card))} left
              </span>
            )}
          </div>
          <div className="mt-0.5 text-xs text-muted tabular-nums">
            {formatUsdc(BigInt(card.spent))} of {formatUsdc(BigInt(card.limits.period))} USDC{" "}
            {periodLabel(card.limits.periodSecs)}
          </div>
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-line">
            <div className="h-full rounded-full bg-ink" style={{ width: `${share * 100}%` }} />
          </div>
        </div>
      </div>
    </Link>
  );
}

export function CardList({ cards, loading }: { cards: IssuedCard[]; loading: boolean }) {
  if (loading) {
    return <div className="py-6 text-center text-[13px] text-muted">Reading your cards…</div>;
  }
  if (cards.length === 0) {
    return (
      <div className="py-6 text-center">
        <div className="text-[13.5px] font-semibold">No cards yet</div>
        <div className="mt-1 text-xs text-muted">
          A card spends from this account, only where and as much as you allow.
        </div>
      </div>
    );
  }
  return (
    <div>
      {cards.map((c, i) => (
        <CardRow key={`${c.account ?? ""}#${c.ruleId}`} card={c} first={i === 0} />
      ))}
    </div>
  );
}
