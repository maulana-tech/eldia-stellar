"use client";
import { formatUsdc } from "@eldia/stellar";
import { useState } from "react";
import { useNav } from "../../hooks/useNav";
import { cardLink, issuedSeed } from "../../lib/device";
import type { agentReport } from "../../lib/eldia/agents";
import type { ActivityEntry, IssuedCard } from "../../lib/eldia/api";
import { paidBy } from "../../lib/eldia/overview";
import { CardGrid, LimitsTable } from "../home/OverviewBlocks";
import { Button, PageHeader, StatStrip } from "../ui";
import { Panel, SectionHead } from "../ui/DesktopSidebar";

type Report = ReturnType<typeof agentReport>;

const usdc = (v: bigint) => formatUsdc(v);
const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
const weekday = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" });

/** What a share of the largest one is, for the tiles' mini bars. BigInt in, a plain ratio out. */
function shares(values: bigint[]): number[] {
  // biome-ignore lint/complexity/useMathMinMax: these are bigints, which Math.max does not take.
  const top = values.reduce((m, v) => (v > m ? v : m), 0n);
  if (top === 0n) return values.map(() => 0);
  return values.map((v) => Number((v * 1000n) / top) / 1000);
}

/**
 * Agents on desktop, laid out as the dashboard is: four figures, how to run an agent on its card,
 * a tile per agent card with its latest payments, the table of their limits, what each service was
 * paid per day, and three panels. Every figure is read from the card policy and the transfer
 * events, so an agent cannot report its own spending. The phone keeps its own one-column screen.
 */
export function DesktopAgents({
  report,
  account,
  cards,
  entries,
  now,
  loading,
}: {
  report: Report | null;
  /** The main account: a card without its own `account` lives there. */
  account: string;
  cards: IssuedCard[];
  entries: readonly ActivityEntry[];
  now: number | null;
  loading: boolean;
}) {
  const nav = useNav();
  const r = report;
  const agentEntries = entries.filter((e) => cards.some((c) => paidBy(c, e)));
  const frozen = cards.filter((c) => c.frozen).length;
  const todayShares = r ? shares(r.agents.map((a) => a.today)) : [];

  return (
    <div className="flex flex-col pb-8">
      <PageHeader
        title="Agents"
        description="Cards that pay software services only. What they spent is read from Stellar, not from the agents."
        action={
          <Button size="sm" block={false} onClick={() => nav.forward("/cards/new")}>
            New card
          </Button>
        }
      />

      <StatStrip
        className="mt-5"
        loading={r === null}
        stats={[
          {
            label: "Agent cards",
            value: r ? String(r.agents.length) : null,
            hint: r ? `${frozen} frozen` : undefined,
          },
          {
            label: "Spent today",
            value: r ? `${usdc(r.today)} USDC` : null,
            hint: "Since midnight, UTC",
            bars: r?.agents.map((a, i) => ({ label: a.name, share: todayShares[i] ?? 0 })),
          },
          {
            label: "Spent this week",
            value: r ? `${usdc(r.week)} USDC` : null,
            hint: "The last seven days",
          },
          {
            label: "Left now",
            value: r ? `${usdc(r.agents.reduce((s, a) => s + a.left, 0n))} USDC` : null,
            hint: "Before their limits stop them",
          },
        ]}
      />

      <RunBox account={account} cards={cards} />

      <SectionHead
        className="mt-8"
        title="Agents"
        sub="Each agent card, what it spent and its latest payments"
        href="/cards"
        link="All cards"
      />
      <div className="mt-3">
        <CardGrid
          cards={cards}
          entries={entries}
          loading={loading}
          now={now}
          empty={
            <div className="flex flex-col items-center py-6 text-center">
              <p className="text-[13.5px]">No agent cards yet.</p>
              <p className="mt-1 text-[13px] text-muted">
                An AI agent card has a small daily limit and pays one software service.
              </p>
              <div className="mt-4">
                <Button
                  block={false}
                  size="sm"
                  variant="outline"
                  onClick={() => nav.forward("/cards/new")}
                >
                  New card
                </Button>
              </div>
            </div>
          }
        />
      </div>

      {cards.length > 0 ? (
        <>
          <SectionHead className="mt-8" title="Limits" href="/cards" link="Open cards" />
          <div className="mt-3">
            <LimitsTable cards={cards} entries={entries} now={now} />
          </div>

          <SectionHead
            className="mt-8"
            title="By service, per day"
            sub="What each service was paid, across every agent, in USDC"
          />
          <div className="mt-3">
            <ServiceTable report={r} />
          </div>
        </>
      ) : null}

      <div className="mt-8 grid grid-cols-3 gap-4">
        <Panel eyebrow="Paid most" sub="Services the agents paid this week">
          {r && r.services.length > 0 ? (
            <ul className="divide-y divide-line text-[12px]">
              {r.services.slice(0, 5).map((s) => (
                <li key={s.address} className="flex items-center justify-between gap-2 px-4 py-2">
                  <span className="truncate font-medium">{s.name ?? short(s.address)}</span>
                  <span className="shrink-0 tabular-nums">{usdc(s.total)} USDC</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-6 text-center text-[12px] text-muted">Nothing paid this week.</p>
          )}
        </Panel>
        <Panel eyebrow="Latest agent payments" sub="Newest first, as the network recorded them">
          {agentEntries.length > 0 ? (
            <ul className="divide-y divide-line text-[12px]">
              {[...agentEntries]
                .sort((a, b) => b.ledger - a.ledger)
                .slice(0, 5)
                .map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-2 px-4 py-2">
                    <span className="min-w-0 truncate">
                      <span className="font-medium">
                        {e.counterpartyName ?? short(e.counterparty)}
                      </span>
                      <span className="text-muted"> · {e.card?.name ?? "Card"}</span>
                    </span>
                    <span className="shrink-0 tabular-nums">−{usdc(BigInt(e.amount))}</span>
                  </li>
                ))}
            </ul>
          ) : (
            <p className="px-4 py-6 text-center text-[12px] text-muted">No agent payments yet.</p>
          )}
        </Panel>
        <Panel eyebrow="How an agent pays" sub="The same for every agent card">
          <ol className="list-decimal space-y-2 px-4 py-3 pl-8 text-[12.5px] leading-snug">
            <li>The agent asks a paid service, which answers 402 with its price.</li>
            <li>It pays from its card, signed with the card key alone.</li>
            <li>The network checks the card&apos;s limit and service, then settles or refuses.</li>
            <li>Past its limit, every payment is refused, whatever the agent&apos;s code says.</li>
          </ol>
        </Panel>
      </div>
    </div>
  );
}

/**
 * How to run the sample agent on one of these cards. The command carries the card's link, which is
 * the card key itself: it is shown masked and only copied whole when the owner presses Copy.
 */
function RunBox({ account, cards }: { account: string; cards: IssuedCard[] }) {
  const [pick, setPick] = useState(0);
  const [copied, setCopied] = useState(false);
  const card = cards[pick] ?? cards[0] ?? null;
  const home = card?.account ?? account;
  const seed = card ? issuedSeed(home, card.ruleId) : null;
  const link =
    card && seed && typeof window !== "undefined"
      ? cardLink(window.location.origin, {
          account: home,
          ruleId: card.ruleId,
          seed,
          name: card.name,
        })
      : null;
  const shown = `CARD_LINK='${link ? `${link.split("#")[0]}#…` : "<the agent card's link>"}' bun run --cwd apps/stellar-demo agent`;

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(
        `CARD_LINK='${link}' bun run --cwd apps/stellar-demo agent`,
      );
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section className="mt-3 rounded-card border border-line bg-card px-5 py-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[13.5px] font-medium text-ink">Run an agent on its card</h2>
        {cards.length > 1 ? (
          // biome-ignore lint/a11y/useSemanticElements: a row of toggle buttons, as in Segmented; a fieldset brings a legend this does not have
          <div role="group" aria-label="Agent card" className="flex gap-1">
            {cards.map((c, i) => (
              <button
                key={`${c.account ?? ""}-${c.ruleId}`}
                type="button"
                aria-pressed={i === pick}
                onClick={() => setPick(i)}
                className={`h-7 rounded-[8px] border px-2.5 text-[12px] font-medium ${
                  i === pick
                    ? "border-ink bg-ink text-white"
                    : "border-line text-muted hover:text-ink"
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <div className="mt-3 flex items-stretch gap-2">
        <code className="flex min-w-0 flex-1 items-center truncate rounded-[8px] border border-line bg-pill px-3 py-2.5 font-mono text-[12px] text-pill-ink">
          {shown}
        </code>
        <Button size="sm" block={false} onClick={copy} disabled={!link}>
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <p className="mt-2 text-[12px] text-muted">
        {card && !link
          ? "This browser did not issue this card, so it does not hold its link."
          : "The agent holds this card key only, never the account's. The link is the key: share it only with the agent."}
      </p>
    </section>
  );
}

function ServiceTable({ report }: { report: Report | null }) {
  if (!report || report.services.length === 0) {
    return (
      <div className="rounded-card border border-line bg-card px-5 py-6 text-center text-[13px] text-muted">
        Nothing paid in the last week.
      </div>
    );
  }
  return (
    <div className="overflow-x-auto rounded-card border border-line bg-card">
      <table className="w-full min-w-[760px] text-[14px]">
        <thead className="border-b border-line text-left text-[11px] uppercase tracking-[0.06em] text-muted">
          <tr>
            <th className="px-4 py-3 font-medium">Service</th>
            {report.days.map((d) => (
              <th key={d} className="px-2 py-3 text-right font-medium">
                {weekday(d)}
              </th>
            ))}
            <th className="px-4 py-3 text-right font-medium">Week</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {report.services.map((s) => (
            <tr key={s.address} className="hover:bg-surface-2">
              <td className="truncate px-4 py-3 font-medium">{s.name ?? short(s.address)}</td>
              {s.byDay.map((d) => (
                <td
                  key={d.day}
                  className={`px-2 py-3 text-right tabular-nums ${d.total === 0n ? "text-faint" : ""}`}
                >
                  {d.total === 0n ? "0" : usdc(d.total)}
                </td>
              ))}
              <td className="px-4 py-3 text-right font-semibold tabular-nums">{usdc(s.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
