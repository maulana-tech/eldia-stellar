"use client";
import { formatUsdc } from "@eldia/stellar";
import { useEffect, useState } from "react";
import { useActivityEntries } from "../../hooks/useActivityEntries";
import { useCardAccount } from "../../hooks/useCardAccount";
import { relativeTime } from "../../lib/activity/map";
import { explorerTx, spendable } from "../../lib/eldia/api";
import { CardList } from "../cards/CardRow";
import { Panel, PanelAction, StatStrip } from "../ui";

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

/** Which form screens get the column beside them on desktop, and what goes in it. */
export function asideFor(path: string): "account" | "cards" | null {
  if (path === "/cards/new") return "cards";
  if (path === "/send" || path === "/withdraw" || path === "/contacts") {
    return "account";
  }
  return null;
}

/**
 * The column beside a form on desktop: the account's figures, then its cards (when issuing one)
 * or its latest payments (when moving money), so the screen says what the form will change.
 */
export function FlowAside({ kind }: { kind: "account" | "cards" }) {
  const { account, loading } = useCardAccount();
  const { entries, loading: entriesLoading } = useActivityEntries();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(frame);
  }, []);
  const cards = account?.cards ?? [];
  const recent = [...entries].sort((a, b) => b.ledger - a.ledger).slice(0, 6);

  return (
    <div className="flex flex-col gap-4">
      <AccountFigures />
      {kind === "cards" ? (
        <Panel
          eyebrow="Your cards"
          sub="Each spends from this account, only where and as much as you allow."
          action={<PanelAction href="/cards">All cards</PanelAction>}
        >
          <div className="px-4 py-1">
            <CardList cards={cards} loading={loading && !account} />
          </div>
        </Panel>
      ) : (
        <Panel
          eyebrow="Latest payments"
          sub="Money in and out, as the network recorded it."
          action={<PanelAction href="/portfolio?history=payments">All activity</PanelAction>}
        >
          {entriesLoading ? (
            <p className="px-4 py-6 text-center text-[12px] text-muted">Reading payments…</p>
          ) : recent.length === 0 ? (
            <p className="px-4 py-6 text-center text-[12px] text-muted">No payments yet.</p>
          ) : (
            <ul className="divide-y divide-line text-[13px]">
              {recent.map((e) => (
                <li key={e.id}>
                  <a
                    href={explorerTx(e.txHash)}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between gap-3 px-4 py-2.5 text-inherit no-underline hover:bg-surface-2"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        {e.internal
                          ? "Your own balance"
                          : (e.counterpartyName ?? short(e.counterparty))}
                      </span>
                      <span className="block text-[12px] text-muted">
                        {e.card?.name ?? "Account"}
                        {now !== null ? ` · ${relativeTime(Date.parse(e.at), now)}` : ""}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 font-medium tabular-nums ${e.direction === "in" ? "text-ok" : ""}`}
                    >
                      {e.direction === "in" ? "+" : "−"}
                      {formatUsdc(BigInt(e.amount))}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}
    </div>
  );
}

/**
 * The account's two figures, as tiles. Beside a form in `FlowAside`; above the form on a page that
 * stands alone in the middle (`centeredOnDesktop`), so it does not float in an empty page.
 */
export function AccountFigures({ className }: { className?: string }) {
  const { account, loading } = useCardAccount();
  const cards = account?.cards ?? [];
  const left = cards.reduce((s, c) => s + spendable(c), 0n);
  return (
    <div className={className}>
      <StatStrip
        loading={!account && loading}
        stats={[
          {
            label: "Account balance",
            value: account ? `${formatUsdc(BigInt(account.balance.units))} USDC` : null,
            hint: "What you can send now",
          },
          {
            label: "Left on cards",
            value: account ? `${formatUsdc(left)} USDC` : null,
            hint: `${cards.length} card${cards.length === 1 ? "" : "s"}`,
          },
        ]}
      />
    </div>
  );
}
