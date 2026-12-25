"use client";
import { formatUsdc } from "@eldia/stellar";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AgentDailyChart, type Span, spanDays } from "../../../components/agents/AgentDailyChart";
import { AgentRunner } from "../../../components/agents/AgentRunner";
import { DesktopAgents } from "../../../components/agents/DesktopAgents";
import { Button, StatStrip } from "../../../components/ui";
import { Panel } from "../../../components/ui/DesktopSidebar";
import { SubHeader } from "../../../components/ui/SubHeader";
import { useCardAccount } from "../../../hooks/useCardAccount";
import { useIsDesktop } from "../../../hooks/useIsDesktop";
import { useMerchants } from "../../../hooks/useMerchants";
import { useNav } from "../../../hooks/useNav";
import { agentDaily, agentReport, isAgentCard } from "../../../lib/eldia/agents";
import { eldiaApiEnabled, getActivity } from "../../../lib/eldia/api";
import { POLL_IDLE } from "../../../lib/eldia/polling";

const weekday = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" });
const usdc = (v: bigint) => formatUsdc(v);
const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

/**
 * Every agent card on the account side by side: what each spent today and this week, what it has
 * left, and what each service was paid per day across all of them. The figures come from the
 * card policy's own records and the transfer events, so an agent cannot report its own spending.
 */
export default function AgentsPage() {
  const nav = useNav();
  const { account } = useCardAccount();
  const merchants = useMerchants();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(frame);
  }, []);
  const activity = useQuery({
    queryKey: ["eldia", "activity", account?.address ?? null],
    enabled: Boolean(account && eldiaApiEnabled()),
    refetchInterval: POLL_IDLE,
    queryFn: async () => {
      const r = await getActivity(account?.address as string);
      if (!r.ok) throw new Error(r.message);
      return r.value.items;
    },
  });
  const r =
    account && activity.data && now !== null
      ? agentReport(account.cards, merchants, activity.data, now)
      : null;
  const [span, setSpan] = useState<Span>("7 days");
  const daily =
    account && activity.data && now !== null
      ? agentDaily(account.cards, merchants, activity.data, now, spanDays(span))
      : null;
  const isDesktop = useIsDesktop();
  const agentCards = (account?.cards ?? []).filter((c) => isAgentCard(c, merchants));
  const [runOn, setRunOn] = useState<string | null>(null);
  const idOf = (c: (typeof agentCards)[number]) => `${c.account ?? account?.address}.${c.ruleId}`;
  const running = agentCards.find((c) => idOf(c) === runOn) ?? agentCards[0] ?? null;

  // Desktop is a dashboard of the same figures; the phone keeps the one column below.
  if (isDesktop) {
    return (
      <DesktopAgents
        report={r}
        daily={daily}
        span={span}
        onSpan={setSpan}
        account={account?.address ?? ""}
        cards={agentCards}
        entries={activity.data ?? []}
        now={now}
        loading={!account}
      />
    );
  }

  return (
    <div className="flex flex-1 flex-col pb-8">
      <SubHeader title="Agents" />
      <p className="mx-1 lg:mx-0 mb-4 text-[13px] leading-snug text-muted">
        Cards that pay software services only. What they spent is read from Stellar, not from the
        agents.
      </p>

      <StatStrip
        loading={r === null}
        stats={[
          { label: "Agent cards", value: r ? String(r.agents.length) : null },
          { label: "Spent today", value: r ? `${usdc(r.today)} USDC` : null, hint: "UTC" },
          { label: "Spent this week", value: r ? `${usdc(r.week)} USDC` : null },
          {
            label: "Left now",
            value: r ? `${usdc(r.agents.reduce((s, a) => s + a.left, 0n))} USDC` : null,
            hint: "Before their limits stop them",
          },
        ]}
      />

      {r === null || r.agents.length > 0 ? (
        <div className="mt-6">
          <AgentDailyChart data={daily} span={span} onSpan={setSpan} />
        </div>
      ) : null}

      {r && r.agents.length === 0 ? (
        <div className="mt-6 rounded-card border border-line bg-card px-5 py-5 lg:flex lg:flex-col lg:items-center lg:py-12 lg:text-center">
          <p className="text-[13.5px]">No agent cards yet.</p>
          <p className="mt-1 text-[13px] text-muted">
            An AI agent card has a small daily limit and pays the software services you choose.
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
      ) : null}

      {r && r.agents.length > 0 ? (
        <div className="mt-6 flex flex-col gap-6">
          <Panel eyebrow="Each agent" sub="Today and this week, and what is left on the card.">
            <table className="w-full table-fixed text-[13px]">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-[0.1em] text-muted">
                  <th className="px-5 py-2.5 font-medium">Card</th>
                  <th className="w-[96px] py-2.5 text-right font-medium">Today</th>
                  <th className="hidden w-[110px] py-2.5 text-right font-medium lg:table-cell">
                    This week
                  </th>
                  <th className="w-[96px] px-5 py-2.5 text-right font-medium">Left</th>
                </tr>
              </thead>
              <tbody>
                {r.agents.map((a) => (
                  <tr key={a.href} className="border-t border-line">
                    <td className="px-5 py-3">
                      <Link href={a.href} className="block truncate font-semibold hover:underline">
                        {a.name}
                        {a.frozen ? (
                          <span className="ml-2 text-[12px] font-normal text-muted">Frozen</span>
                        ) : null}
                      </Link>
                      <span className="block truncate text-[12px] text-muted">
                        {a.topService ? `Mostly ${a.topService}` : "Nothing paid this week"}
                      </span>
                    </td>
                    <td className="py-3 text-right tabular-nums">{usdc(a.today)}</td>
                    <td className="hidden py-3 text-right tabular-nums lg:table-cell">
                      {usdc(a.week)}
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums">{usdc(a.left)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>

          {running && account ? (
            <Panel
              eyebrow="Run an agent"
              sub="From this phone, with the card's key alone. The network decides each payment."
            >
              <div className="flex flex-col gap-3 px-4 pb-4 pt-1">
                {agentCards.length > 1 ? (
                  <label className="flex items-center justify-between gap-3 rounded-[8px] border border-line bg-pill px-3 py-2.5 text-[13px]">
                    <span className="text-muted">Card</span>
                    <select
                      value={idOf(running)}
                      onChange={(e) => setRunOn(e.target.value)}
                      className="min-w-0 bg-transparent text-right font-semibold outline-none"
                    >
                      {agentCards.map((c) => (
                        <option key={idOf(c)} value={idOf(c)}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
                <AgentRunner
                  key={idOf(running)}
                  account={running.account ?? account.address}
                  card={running}
                />
              </div>
            </Panel>
          ) : null}

          <Panel
            eyebrow="By service, per day"
            sub="What each service was paid, across every agent, in USDC."
          >
            {r.services.length === 0 ? (
              <p className="px-5 py-4 text-[13px] text-muted">Nothing paid in the last week.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-[13px]">
                  <thead>
                    <tr className="text-left text-[11px] uppercase tracking-[0.1em] text-muted">
                      <th className="px-5 py-2.5 font-medium">Service</th>
                      {r.days.map((d) => (
                        <th key={d} className="py-2.5 text-right font-medium">
                          {weekday(d)}
                        </th>
                      ))}
                      <th className="px-5 py-2.5 text-right font-medium">Week</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.services.map((s) => (
                      <tr key={s.address} className="border-t border-line">
                        <td className="truncate px-5 py-3 font-semibold">
                          {s.name ?? short(s.address)}
                        </td>
                        {s.byDay.map((d) => (
                          <td
                            key={d.day}
                            className={`py-3 text-right tabular-nums ${d.total === 0n ? "text-faint" : ""}`}
                          >
                            {d.total === 0n ? "0" : usdc(d.total)}
                          </td>
                        ))}
                        <td className="px-5 py-3 text-right font-semibold tabular-nums">
                          {usdc(s.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      ) : null}
    </div>
  );
}
