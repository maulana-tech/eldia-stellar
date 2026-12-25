"use client";
import { formatUsdc } from "@eldia/stellar";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useWallet } from "../../hooks/useWallet";
import { eldiaApiEnabled, getActivity } from "../../lib/eldia/api";
import { POLL_IDLE } from "../../lib/eldia/polling";
import { cardSpending } from "../../lib/eldia/spending";
import { Card } from "../ui";

const weekday = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" });

/**
 * Where one card's money went this week: a bar per day and the payees it paid. For an agent card
 * this is its spending report, per service and per day. Read from the account's transfer events,
 * which the card policy's own `card_spent` events tie to the card.
 */
export function CardSpending({ ruleId, account }: { ruleId: number; account?: string }) {
  const { address, hydrated } = useWallet();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(frame);
  }, []);
  // The same query as the activity list, so both read one cached copy.
  const q = useQuery({
    queryKey: ["eldia", "activity", address ?? null],
    enabled: Boolean(hydrated && address && eldiaApiEnabled()),
    refetchInterval: POLL_IDLE,
    queryFn: async () => {
      const r = await getActivity(address as string);
      if (!r.ok) throw new Error(r.message);
      return r.value.items;
    },
  });
  if (now === null || !q.data) return null;
  const s = cardSpending(q.data, ruleId, now, account);
  // biome-ignore lint/complexity/useMathMinMax: these are bigints, which Math.max does not take.
  const peak = s.byDay.reduce((m, d) => (d.total > m ? d.total : m), 0n);

  return (
    <>
      <h2 className="mx-1 mb-2 text-sm font-medium text-muted lg:mx-0 lg:text-[14px] lg:font-semibold lg:text-ink">
        This week
      </h2>
      <Card className="mb-4 px-5 py-4">
        {s.total === 0n ? (
          <p className="text-[13px] text-muted">No payments from this card in the last week.</p>
        ) : (
          <>
            <div
              className="flex h-24 items-end gap-2"
              role="img"
              aria-label={`Spent by day: ${s.byDay.map((d) => `${weekday(d.day)} ${formatUsdc(d.total)}`).join(", ")}`}
            >
              {s.byDay.map((d) => (
                <div
                  key={d.day}
                  className="flex h-full flex-1 flex-col items-center justify-end gap-1"
                >
                  <div
                    className={`w-full rounded-[4px] ${d.total > 0n ? "bg-ink" : "bg-line"}`}
                    style={{
                      height:
                        d.total > 0n && peak > 0n
                          ? `${Math.max(6, Number((d.total * 100n) / peak))}%`
                          : "2px",
                    }}
                  />
                  <span className="text-[10.5px] text-muted">{weekday(d.day)}</span>
                </div>
              ))}
            </div>
            <div className="mt-4 border-t border-line pt-1">
              {s.byPayee.map((p) => (
                <div
                  key={p.address}
                  className="flex items-center justify-between gap-3 border-b border-line py-2.5 text-[13px] last:border-b-0"
                >
                  <span className="min-w-0 truncate font-semibold">
                    {p.name ?? `${p.address.slice(0, 4)}…${p.address.slice(-4)}`}
                    <span className="ml-2 font-normal text-muted">
                      {p.count} {p.count === 1 ? "payment" : "payments"}
                    </span>
                  </span>
                  <span className="shrink-0 tabular-nums">{formatUsdc(p.total)} USDC</span>
                </div>
              ))}
            </div>
          </>
        )}
      </Card>
    </>
  );
}
