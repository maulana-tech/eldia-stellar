"use client";
import { formatUsdc } from "@eldia/stellar";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { CATEGORY_LABEL, useMerchants } from "../../hooks/useMerchants";
import { appOrigin } from "../../lib/basePath";
import { otherHoldings } from "../../lib/eldia/amount";
import { explorerTx, getAccount, getActivity, spendable } from "../../lib/eldia/api";
import { POLL_IDLE } from "../../lib/eldia/polling";
import { ruleLines } from "../../lib/eldia/rules";
import { flowSummary } from "../../lib/eldia/spending";
import { activityCsv } from "../../lib/report";
import { CopyButton, StatStrip } from "../ui";
import { Panel, PanelAction } from "../ui/DesktopSidebar";

/**
 * One account, read only, straight from the chain: balance, each card's limits and spending, the
 * week's payments with their hashes, and a CSV of them. No names from the identity check and no
 * card numbers. Shown to the owner inside the app (`/reports`) and to whoever the owner sends the
 * link to (`/report#<account>`).
 */
export function ReportView({ address }: { address: string }) {
  const merchants = useMerchants();
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(frame);
  }, []);

  const account = useQuery({
    queryKey: ["eldia", "report", "account", address],
    queryFn: async () => {
      const r = await getAccount(address);
      if (!r.ok) throw new Error(r.message);
      return r.value;
    },
    refetchInterval: POLL_IDLE,
  });
  const activity = useQuery({
    queryKey: ["eldia", "report", "activity", address],
    queryFn: async () => {
      const r = await getActivity(address);
      if (!r.ok) throw new Error(r.message);
      return r.value.items;
    },
    refetchInterval: POLL_IDLE,
  });

  const url = address && typeof window !== "undefined" ? `${appOrigin()}/report#${address}` : "";
  const name = (a: string) => merchants.find((m) => m.address === a)?.name ?? `${a.slice(0, 4)}…`;
  const a = account.data;
  const items = activity.data ?? [];

  const download = () => {
    const blob = new Blob([activityCsv(items)], { type: "text/csv" });
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = href;
    link.download = `eldia-${address.slice(0, 8)}.csv`;
    link.click();
    URL.revokeObjectURL(href);
  };

  const summary = now === null || !activity.data ? null : flowSummary(items, now);
  const cards = a?.cards ?? [];
  const frozen = cards.filter((c) => c.frozen).length;

  return (
    <>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
        <p className="mx-1 text-[13px] leading-snug text-muted lg:mx-0 lg:max-w-[420px]">
          Read only, straight from Stellar. Anyone with this link can see it. Nobody can spend with
          it.
        </p>
        <div className="flex min-w-0 items-center gap-2 rounded-[8px] bg-pill px-3 py-2 lg:w-[520px]">
          <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-pill-ink">{url}</code>
          <CopyButton value={url} />
        </div>
      </div>

      <StatStrip
        className="mt-4"
        stats={[
          {
            label: "Balance",
            value: a ? `${formatUsdc(BigInt(a.balance.units))} USDC` : null,
            hint: otherHoldings(a) ?? "In the account, on Stellar",
          },
          {
            label: "In, last 7 days",
            value: summary ? `${formatUsdc(summary.inWeek)} USDC` : null,
            hint: summary
              ? `${summary.paymentsIn} ${summary.paymentsIn === 1 ? "payment" : "payments"}`
              : undefined,
          },
          {
            label: "Out, last 7 days",
            value: summary ? `${formatUsdc(summary.outWeek)} USDC` : null,
            hint: "By the account and its cards",
          },
          {
            label: "Cards",
            value: a ? String(cards.length) : null,
            hint: frozen > 0 ? `${frozen} frozen` : "Each with its own limits",
          },
        ]}
      />

      <div className="mt-6 flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start">
        <Panel eyebrow="Cards and their limits" sub="What each card may spend, and has.">
          {a && cards.length === 0 ? (
            <p className="px-5 py-4 text-[13px] text-muted">No cards.</p>
          ) : null}
          {cards.map((c) => (
            <div
              key={`${c.account ?? ""}#${c.ruleId}`}
              className="border-t border-line px-5 py-4 first:border-t-0"
            >
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[14px] font-semibold">
                  {c.name}
                  {c.frozen ? <span className="ml-2 text-[12px] text-muted">Frozen</span> : null}
                </span>
                <span className="text-[13px] tabular-nums text-muted">
                  {formatUsdc(BigInt(c.spent))} spent · {formatUsdc(spendable(c))} left
                </span>
              </div>
              <ul className="mt-2 text-[12.5px] leading-relaxed text-muted">
                {ruleLines(c, {
                  merchant: name,
                  category: (k) => CATEGORY_LABEL[k] ?? k,
                }).map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </div>
          ))}
        </Panel>

        <Panel
          eyebrow="Last seven days"
          sub="Every payment in and out, each with its transaction."
          action={
            items.length > 0 ? <PanelAction onClick={download}>Download CSV</PanelAction> : null
          }
        >
          {activity.isLoading ? (
            <p className="px-5 py-4 text-[13px] text-muted">Reading from Stellar…</p>
          ) : items.length === 0 ? (
            <p className="px-5 py-4 text-[13px] text-muted">Nothing in or out in the last week.</p>
          ) : (
            <table className="w-full table-fixed text-[13px]">
              <thead className="hidden lg:table-header-group">
                <tr className="text-left text-[11px] uppercase tracking-[0.1em] text-muted">
                  <th className="w-[132px] px-5 py-2.5 font-medium">When</th>
                  <th className="py-2.5 font-medium">Who</th>
                  <th className="w-[110px] py-2.5 font-medium">Card</th>
                  <th className="w-[140px] px-5 py-2.5 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                {items.map((e) => (
                  <tr key={e.id} className="border-t border-line">
                    <td className="hidden whitespace-nowrap px-5 py-3 text-muted lg:table-cell">
                      {now
                        ? new Date(e.at).toLocaleString("en-GB", {
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : ""}
                    </td>
                    <td className="py-3 pl-5 lg:pl-0">
                      <a
                        href={explorerTx(e.txHash)}
                        target="_blank"
                        rel="noreferrer"
                        className="block truncate font-semibold hover:underline"
                      >
                        {e.counterpartyName ??
                          `${e.counterparty.slice(0, 4)}…${e.counterparty.slice(-4)}`}
                      </a>
                      <span className="block text-[12px] text-muted lg:hidden">
                        {e.card ? `${e.card.name ?? "A card"} · ` : ""}
                        {now ? new Date(e.at).toLocaleString("en-GB") : ""}
                      </span>
                    </td>
                    <td className="hidden truncate py-3 pr-3 text-muted lg:table-cell">
                      {e.card ? (e.card.name ?? "A card") : "Account"}
                    </td>
                    <td
                      className={`w-[130px] whitespace-nowrap px-5 py-3 text-right font-semibold tabular-nums ${
                        e.direction === "in" ? "text-pos" : ""
                      }`}
                    >
                      {e.direction === "in" ? "+" : "-"}
                      {formatUsdc(BigInt(e.amount))} {e.asset ?? "USDC"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
      </div>
    </>
  );
}
