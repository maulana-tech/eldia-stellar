"use client";
import { formatUsdc } from "@eldia/stellar";
import Link from "next/link";
import { CATEGORY_LABEL, useMerchants } from "../../hooks/useMerchants";
import { relativeTime } from "../../lib/activity/map";
import {
  type ActivityEntry,
  cardHref,
  explorerTx,
  type IssuedCard,
  spendable,
} from "../../lib/eldia/api";
import {
  type CardStatus,
  cardStatus,
  latestPayments,
  type Payee,
  paidBy,
} from "../../lib/eldia/overview";
import { periodLabel, spentShare } from "../../lib/eldia/rules";
import { useT } from "../../providers/LanguageProvider";
import { Bar, Ring } from "../ui/Meter";
import { Skeleton } from "../ui/Skeleton";

/**
 * The blocks of the desktop Overview below its figures: a tile per card, a table of how much of
 * each limit is used, a table of recent payments, and who the cards paid most. Each reads the same
 * account and transfer events as the rest of the app.
 */

const usdc = (v: bigint | string) => formatUsdc(typeof v === "bigint" ? v : BigInt(v));
const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
const cardKey = (c: Pick<IssuedCard, "account" | "ruleId">) => `${c.account ?? ""}#${c.ruleId}`;

const STATUS_PILL: Record<CardStatus, string> = {
  active: "bg-ok-soft text-ok",
  frozen: "bg-warn-soft text-warn",
  "used up": "bg-bad-soft text-bad",
};
const STATUS_TOP: Record<CardStatus, string> = {
  active: "var(--color-ok)",
  frozen: "var(--color-warn)",
  "used up": "var(--color-bad)",
};
const STATUS_WORD: Record<CardStatus, string> = {
  active: "Active",
  frozen: "Frozen",
  "used up": "Used up",
};

export function StatusPill({ status }: { status: CardStatus }) {
  const t = useT();
  return (
    <span
      className={`shrink-0 rounded-[6px] px-1.5 py-0.5 text-[10.5px] font-medium ${STATUS_PILL[status]}`}
    >
      {t(STATUS_WORD[status])}
    </span>
  );
}

/** Where a card may pay, as short tags: its categories, then its shops by name. */
function usePlaces() {
  const merchants = useMerchants();
  return (card: IssuedCard): string[] => [
    ...card.categories.map((c) => CATEGORY_LABEL[c] ?? c),
    ...card.merchants.map((a) => merchants.find((m) => m.address === a)?.name ?? short(a)),
  ];
}

function Tags({ items, empty }: { items: string[]; empty: string }) {
  const shown = items.slice(0, 3);
  return (
    <span className="flex min-w-0 flex-wrap gap-1">
      {shown.length === 0 ? (
        <span className="rounded-[4px] border border-line px-1 py-px text-[10px] text-muted">
          {empty}
        </span>
      ) : (
        shown.map((t) => (
          <span
            key={t}
            className="rounded-[4px] border border-line px-1 py-px text-[10px] text-muted"
          >
            {t}
          </span>
        ))
      )}
      {items.length > shown.length ? (
        <span className="px-0.5 text-[10px] text-muted">+{items.length - shown.length}</span>
      ) : null}
    </span>
  );
}

/** The card's face in miniature: its last four on the ink ground the card artwork uses. */
function CardChip({ card }: { card: IssuedCard }) {
  return (
    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[8px] bg-pill">
      <span className="grid h-[26px] w-[36px] place-items-center rounded-[4px] bg-ink text-[9px] font-semibold tracking-wide text-white">
        {card.number.slice(-4)}
      </span>
    </span>
  );
}

/** One card: who holds it, its status, what it spent of its limit, and its last three payments. */
function CardTile({
  card,
  entries,
  now,
  places,
}: {
  card: IssuedCard;
  entries: readonly ActivityEntry[];
  now: number | null;
  places: string[];
}) {
  const t = useT();
  const status = cardStatus(card);
  const recent = latestPayments(card, entries);
  const last = recent[0];
  return (
    <li>
      <Link
        href={cardHref(card)}
        className="group relative flex h-full flex-col overflow-hidden rounded-[var(--radius-card)] border border-line bg-card p-4 text-inherit no-underline transition hover:-translate-y-0.5 hover:border-line-2"
      >
        <span
          aria-hidden
          className="absolute inset-x-0 top-0 h-0.5"
          style={{ background: STATUS_TOP[status] }}
        />
        <div className="flex items-start gap-3">
          <CardChip card={card} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-medium">{card.name}</span>
              <StatusPill status={status} />
            </div>
            <div className="truncate text-[12px] text-muted">
              {card.pocket ? t("Its own balance") : `•••• ${card.number.slice(-4)}`}
            </div>
          </div>
        </div>
        <div className="mt-4 flex items-baseline gap-1.5">
          <span className="text-[24px] font-semibold tabular-nums">{usdc(card.spent)}</span>
          <span className="text-[12px] text-muted">
            {t("spent of {limit} {period}", {
              limit: usdc(card.limits.period),
              period: t(periodLabel(card.limits.periodSecs)),
            })}
          </span>
        </div>
        <ul className="mt-3 space-y-1.5 border-t border-line pt-3 text-[12px]">
          {recent.length ? (
            recent.map((e) => (
              <li key={e.id} className="flex items-center gap-2">
                <span className="size-1.5 shrink-0 rounded-full bg-accent" />
                <span className="shrink-0 font-medium tabular-nums">{usdc(e.amount)}</span>
                <span className="truncate text-muted">
                  {e.counterpartyName ?? short(e.counterparty)}
                </span>
              </li>
            ))
          ) : (
            <li className="text-muted">{t("No payments this week")}</li>
          )}
        </ul>
        <div className="mt-auto flex items-center justify-between gap-2 pt-4 text-[10px] text-muted">
          <Tags items={places} empty={t("Anywhere")} />
          <span className="shrink-0">
            {last && now !== null ? relativeTime(Date.parse(last.at), now, t) : ""}
          </span>
        </div>
      </Link>
    </li>
  );
}

export function CardGrid({
  cards,
  entries,
  loading,
  now,
  empty,
}: {
  cards: IssuedCard[];
  entries: readonly ActivityEntry[];
  loading: boolean;
  now: number | null;
  /** What to show when there are no cards: a line and the way to make one. */
  empty: React.ReactNode;
}) {
  const places = usePlaces();
  if (loading) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[220px] rounded-[var(--radius-card)]" />
        ))}
      </div>
    );
  }
  if (cards.length === 0) {
    return (
      <div className="rounded-[var(--radius-card)] border border-line bg-card px-5 py-6">
        {empty}
      </div>
    );
  }
  return (
    <ul className={`grid gap-3 sm:grid-cols-2 ${gridColumns(cards.length)}`}>
      {cards.map((c) => (
        <CardTile key={cardKey(c)} card={c} entries={entries} now={now} places={places(c)} />
      ))}
    </ul>
  );
}

/**
 * As many columns as there are cards, up to three (four on a wide screen). A fixed four left two
 * cards in the left half of the row with nothing beside them.
 */
function gridColumns(count: number): string {
  if (count <= 2) return "lg:grid-cols-2";
  if (count === 3) return "lg:grid-cols-3";
  return "lg:grid-cols-3 xl:grid-cols-4";
}

const TH = "px-4 py-3 font-medium";

/** Each card's limit: how much is used, what is left, where it pays, and when it last paid. */
export function LimitsTable({
  cards,
  entries,
  now,
}: {
  cards: IssuedCard[];
  entries: readonly ActivityEntry[];
  now: number | null;
}) {
  const t = useT();
  const places = usePlaces();
  return (
    <div className="overflow-x-auto rounded-[var(--radius-card)] border border-line bg-card">
      <table className="w-full min-w-[860px] text-[14px]">
        <thead className="border-b border-line text-left text-[11px] uppercase tracking-[0.06em] text-muted">
          <tr>
            <th className={TH}>{t("Card")}</th>
            <th className={TH}>{t("Used")}</th>
            <th className={TH}>{t("Spent")}</th>
            <th className={`${TH} text-right`}>{t("Left")}</th>
            <th className={TH}>{t("Only at")}</th>
            <th className={TH}>{t("Status")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {cards.map((c) => {
            const share = spentShare(c);
            const last = entries.find((e) => paidBy(c, e));
            return (
              <tr key={cardKey(c)} className="hover:bg-surface-2">
                <td className="px-4 py-3">
                  <Link
                    href={cardHref(c)}
                    className="flex items-center gap-3 text-inherit no-underline"
                  >
                    <CardChip card={c} />
                    <div className="min-w-0">
                      <div className="truncate font-medium">{c.name}</div>
                      <div className="text-[12px] text-muted">
                        •••• {c.number.slice(-4)} ·{" "}
                        {t("last paid {when}", {
                          when:
                            last && now !== null
                              ? relativeTime(Date.parse(last.at), now, t)
                              : t("never"),
                        })}
                      </div>
                    </div>
                  </Link>
                </td>
                <td className="px-4 py-3">
                  <Ring share={share} label={`${Math.round(share * 100)}% of the limit used`} />
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <Bar share={share} />
                    <span className="whitespace-nowrap text-right text-[13px] tabular-nums">
                      {usdc(c.spent)}/{usdc(c.limits.period)}
                    </span>
                  </div>
                </td>
                <td className="px-4 py-3 text-right tabular-nums">{usdc(spendable(c))}</td>
                <td className="max-w-56 px-4 py-3">
                  <Tags items={places(c)} empty={t("Anywhere")} />
                </td>
                <td className="px-4 py-3">
                  <StatusPill status={cardStatus(c)} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** The latest money in and out, one row each, newest first, each linked to the network's record. */
export function PaymentsTable({
  entries,
  now,
  loading,
  limit = 8,
}: {
  entries: readonly ActivityEntry[];
  now: number | null;
  loading: boolean;
  limit?: number;
}) {
  const t = useT();
  const rows = [...entries].sort((a, b) => b.ledger - a.ledger).slice(0, limit);
  return (
    <div className="overflow-x-auto rounded-[var(--radius-card)] border border-line bg-card">
      <table className="w-full min-w-[760px] text-[14px]">
        <thead className="border-b border-line text-left text-[11px] uppercase tracking-[0.06em] text-muted">
          <tr>
            <th className={TH}>{t("Who")}</th>
            <th className={TH}>{t("Card")}</th>
            <th className={TH}>{t("When")}</th>
            <th className={`${TH} text-right`}>{t("Amount")}</th>
            <th className={`${TH} text-right`}>{t("Record")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {loading ? (
            <tr>
              <td colSpan={5} className="px-4 py-6 text-center text-[13px] text-muted">
                Reading payments…
              </td>
            </tr>
          ) : rows.length === 0 ? (
            <tr>
              <td colSpan={5} className="px-4 py-6 text-center text-[13px] text-muted">
                Money in and out, and every card payment, shows here once it is on chain.
              </td>
            </tr>
          ) : (
            rows.map((e) => (
              <tr key={e.id} className="hover:bg-surface-2">
                <td className="px-4 py-3 font-medium">
                  {e.internal
                    ? t("Your own balance")
                    : (e.counterpartyName ?? short(e.counterparty))}
                </td>
                <td className="px-4 py-3 text-muted">{e.card?.name ?? "Account"}</td>
                <td className="px-4 py-3 text-muted">
                  {now !== null ? relativeTime(Date.parse(e.at), now, t) : ""}
                </td>
                <td
                  className={`px-4 py-3 text-right font-medium tabular-nums ${e.direction === "in" ? "text-ok" : ""}`}
                >
                  {e.direction === "in" ? "+" : "−"}
                  {usdc(e.amount)} {e.asset ?? "USDC"}
                </td>
                <td className="px-4 py-3 text-right">
                  <a
                    href={explorerTx(e.txHash)}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[12px] text-muted hover:text-ink hover:underline"
                  >
                    {e.txHash.slice(0, 8)}
                  </a>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

/** Who the cards paid most, in this week's events. */
export function PayeeList({ payees }: { payees: Payee[] }) {
  const t = useT();
  if (payees.length === 0) {
    return (
      <p className="px-4 py-6 text-center text-[12px] text-muted">{t("No card payments yet.")}</p>
    );
  }
  return (
    <ul className="divide-y divide-line text-[12px]">
      {payees.map((p) => (
        <li key={p.address} className="flex items-center justify-between gap-2 px-4 py-2">
          <span className="truncate font-medium">{p.name ?? short(p.address)}</span>
          <span className="shrink-0 text-muted tabular-nums">
            {p.count}× · <span className="text-ink">{usdc(p.total)} USDC</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
