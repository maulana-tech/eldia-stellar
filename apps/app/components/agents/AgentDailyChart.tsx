"use client";
import { formatUsdc } from "@eldia/stellar";
import { useState } from "react";
import type { AgentDaily } from "../../lib/eldia/agents";
import { Segmented } from "../ui";

/** One colour per agent card, in the order the cards are listed. Five, then they repeat. */
const COLOURS = ["#111316", "#2f6bff", "#8b5cf6", "#b45309", "#0a7d3e"];
export const SPANS = ["7 days", "30 days"] as const;
export type Span = (typeof SPANS)[number];
export const spanDays = (s: Span) => (s === "7 days" ? 7 : 30);

const usdc = (v: bigint) => formatUsdc(v);
/** BigInt in, a plain share for a CSS height out. */
const share = (v: bigint, of: bigint) => (of === 0n ? 0 : Number((v * 10_000n) / of) / 100);
const dayLabel = (day: string, short: boolean) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString(
    "en-GB",
    short
      ? { weekday: "short", timeZone: "UTC" }
      : { day: "numeric", month: "short", timeZone: "UTC" },
  );

/**
 * What the agent cards spent per day, stacked by card, with the day's total on top of each column
 * and, when cards refill daily, a line at their limits added together: no day can go above it,
 * because the network refuses the payment that would. Hover or focus a column for its split.
 */
export function AgentDailyChart({
  data,
  span,
  onSpan,
}: {
  data: AgentDaily | null;
  span: Span;
  onSpan: (s: Span) => void;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const week = data ? data.days.length <= 7 : true;
  const scale = data
    ? data.dailyLimit !== null && data.dailyLimit > data.peak
      ? data.dailyLimit
      : data.peak
    : 0n;
  const picked = data && hover !== null ? hover : data ? data.days.length - 1 : null;
  const spent = data ? data.totals.reduce((s, v) => s + v, 0n) : 0n;

  return (
    <section className="rounded-card border border-line bg-card">
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-4">
        <div>
          <h2 className="text-[13.5px] font-medium text-ink">Spent per day</h2>
          <p className="mt-0.5 text-[12.5px] text-muted">
            {data
              ? `${usdc(spent)} USDC across every agent card, in the last ${data.days.length} days (UTC)`
              : "Reading the network"}
          </p>
        </div>
        <Segmented
          options={SPANS}
          value={span}
          onChange={onSpan}
          label="Period"
          variant="period"
          fluid={false}
        />
      </div>

      {data === null ? (
        <div className="mx-5 my-5 h-[180px] animate-pulse rounded-[8px] bg-pill" />
      ) : data.series.length === 0 ? (
        <p className="px-5 py-10 text-center text-[13px] text-muted">No agent cards yet.</p>
      ) : (
        <>
          <div className="relative mx-5 mt-5 h-[180px]">
            {data.dailyLimit !== null && scale > 0n ? (
              <div
                className="pointer-events-none absolute inset-x-0 border-t border-dashed border-line-2"
                style={{ bottom: `${share(data.dailyLimit, scale)}%` }}
              >
                <span className="absolute -top-[18px] right-0 bg-card pl-1 text-[11px] text-muted">
                  Daily limits together, {usdc(data.dailyLimit)}
                </span>
              </div>
            ) : null}
            <div className={`absolute inset-0 flex items-end ${week ? "gap-3" : "gap-[3px]"}`}>
              {data.days.map((day, i) => {
                const total = data.totals[i];
                return (
                  <button
                    key={day}
                    type="button"
                    aria-label={`${dayLabel(day, false)}: ${usdc(total)} USDC`}
                    onMouseEnter={() => setHover(i)}
                    onMouseLeave={() => setHover(null)}
                    onFocus={() => setHover(i)}
                    onBlur={() => setHover(null)}
                    className="group relative flex h-full min-w-0 flex-1 flex-col justify-end outline-none"
                  >
                    {week && total > 0n ? (
                      <span className="mb-1 text-center text-[11px] tabular-nums text-muted">
                        {usdc(total)}
                      </span>
                    ) : null}
                    <span
                      className={`flex w-full flex-col-reverse overflow-hidden rounded-t-[4px] ${
                        picked === i ? "opacity-100" : hover === null ? "opacity-100" : "opacity-45"
                      } ${total === 0n ? "border-b border-line-2" : ""}`}
                      style={{ height: `${share(total, scale)}%` }}
                    >
                      {data.series.map((s, k) =>
                        s.byDay[i].total > 0n ? (
                          <span
                            key={s.key}
                            className="block w-full"
                            style={{
                              height: `${share(s.byDay[i].total, total)}%`,
                              background: COLOURS[k % COLOURS.length],
                            }}
                          />
                        ) : null,
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className={`mx-5 mt-2 flex ${week ? "gap-3" : "gap-[3px]"}`}>
            {data.days.map((day, i) => (
              <span
                key={day}
                className={`min-w-0 flex-1 text-center text-[11px] ${
                  picked === i ? "font-medium text-ink" : "text-muted"
                }`}
              >
                {week
                  ? dayLabel(day, true)
                  : i % 5 === (data.days.length - 1) % 5
                    ? dayLabel(day, false).split(" ")[0]
                    : ""}
              </span>
            ))}
          </div>

          {picked !== null ? (
            <div className="mt-4 border-t border-line px-5 py-3">
              <p className="text-[12px] text-muted">
                {dayLabel(data.days[picked], false)}
                {picked === data.days.length - 1 ? ", today" : ""}
              </p>
              <ul className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1.5 text-[12.5px] sm:grid-cols-2 lg:grid-cols-3">
                {data.series.map((s, k) => (
                  <li key={s.key} className="flex items-center justify-between gap-3">
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ background: COLOURS[k % COLOURS.length] }}
                      />
                      <span className="truncate">{s.name}</span>
                    </span>
                    <span className="shrink-0 tabular-nums">{usdc(s.byDay[picked].total)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
