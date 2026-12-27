"use client";
import { useEffect, useState } from "react";

const DAY = 86_400_000;
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
/** How far ahead a first day can be chosen: the API takes up to a year. */
const MAX_AHEAD_DAYS = 365;

/** Local midnight of a date, as ms. */
export const startOfDay = (ms: number) => {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

/** When a first day after today is paid: 09:00 that morning, local time. */
export const payTimeOn = (day: number) => day + 9 * 3_600_000;

const sameDay = (a: number, b: number) => startOfDay(a) === startOfDay(b);
const monthLabel = (y: number, m: number) =>
  new Date(y, m, 1).toLocaleString("en-GB", { month: "long", year: "numeric" });
export const dayLabel = (ms: number) =>
  new Date(ms).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short" });

/**
 * The first payment's day, on a month's calendar. Today means at once, as before; a later day is
 * sent to the API as `startsAt` and signed with the order. The days after it that the order would
 * pay (every `periodSecs` from the first) are marked, so the owner sees what the choice means
 * before confirming it. A day before today cannot be picked.
 *
 * The clock is read after mount, never while rendering, so the server's HTML carries no date.
 */
export function FirstDayPicker({
  value,
  onChange,
  periodSecs,
}: {
  /** Local midnight of the chosen day, or null for today. */
  value: number | null;
  onChange: (day: number | null) => void;
  periodSecs: number;
}) {
  const [today, setToday] = useState<number | null>(null);
  const [view, setView] = useState<{ y: number; m: number } | null>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const t = startOfDay(Date.now());
      setToday(t);
      const d = new Date(t);
      setView({ y: d.getFullYear(), m: d.getMonth() });
    });
    return () => cancelAnimationFrame(id);
  }, []);

  if (today === null || view === null) {
    return <div className="h-[340px]" aria-hidden />;
  }

  const first = value ?? today;
  const periodMs = periodSecs * 1000;
  const lastDay = today + MAX_AHEAD_DAYS * DAY;
  // Monday-first grid: the leading days of the previous month fill the first row.
  const firstOfMonth = new Date(view.y, view.m, 1);
  const lead = (firstOfMonth.getDay() + 6) % 7;
  const daysIn = new Date(view.y, view.m + 1, 0).getDate();
  const cells = Math.ceil((lead + daysIn) / 7) * 7;
  const days = Array.from({ length: cells }, (_, i) =>
    new Date(view.y, view.m, 1 - lead + i).getTime(),
  );
  // A payment day after the first: the first plus a whole number of periods (the 30-day month too).
  const isLater = (d: number) => {
    if (d <= first) return false;
    const n = Math.round((d - first) / periodMs);
    return n >= 1 && Math.abs(first + n * periodMs - d) < DAY / 2;
  };
  const atStart = view.y === new Date(today).getFullYear() && view.m === new Date(today).getMonth();
  const atEnd = new Date(view.y, view.m + 1, 1).getTime() > lastDay;
  const move = (by: number) => {
    const d = new Date(view.y, view.m + by, 1);
    setView({ y: d.getFullYear(), m: d.getMonth() });
  };

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <button
          type="button"
          aria-label="Previous month"
          disabled={atStart}
          onClick={() => move(-1)}
          className="grid h-8 w-8 place-items-center rounded-[8px] border border-line bg-card text-ink disabled:opacity-30"
        >
          <Chevron d="M15 6l-6 6 6 6" />
        </button>
        <h3 className="text-[14px] font-semibold" aria-live="polite">
          {monthLabel(view.y, view.m)}
        </h3>
        <button
          type="button"
          aria-label="Next month"
          disabled={atEnd}
          onClick={() => move(1)}
          className="grid h-8 w-8 place-items-center rounded-[8px] border border-line bg-card text-ink disabled:opacity-30"
        >
          <Chevron d="M9 6l6 6-6 6" />
        </button>
      </div>
      <div className="grid grid-cols-7 text-center text-[11.5px] font-medium text-muted">
        {WEEKDAYS.map((w) => (
          <div key={w} className="py-1.5">
            {w}
          </div>
        ))}
      </div>
      <fieldset className="m-0 grid grid-cols-7 gap-1 border-0 p-0">
        <legend className="sr-only">First payment</legend>
        {days.map((d) => {
          const inMonth = new Date(d).getMonth() === view.m;
          const past = d < today;
          const tooFar = d > lastDay;
          const chosen = sameDay(d, first);
          const later = !chosen && isLater(d);
          const isToday = sameDay(d, today);
          return (
            <button
              key={d}
              type="button"
              disabled={past || tooFar}
              aria-pressed={chosen}
              aria-label={`${dayLabel(d)}${isToday ? ", today" : ""}${later ? ", paid again" : ""}`}
              onClick={() => onChange(sameDay(d, today) ? null : startOfDay(d))}
              className={`relative grid h-10 place-items-center rounded-[8px] text-[13px] tabular-nums transition-colors ${
                chosen
                  ? "bg-ink font-semibold text-white"
                  : later
                    ? "bg-accent/12 font-semibold text-accent hover:bg-accent/20"
                    : past || tooFar
                      ? "text-faint"
                      : inMonth
                        ? "text-ink hover:bg-pill"
                        : "text-muted hover:bg-pill"
              }`}
            >
              {new Date(d).getDate()}
              {isToday && !chosen ? (
                <span className="absolute bottom-1.5 h-1 w-1 rounded-full bg-ink" aria-hidden />
              ) : null}
            </button>
          );
        })}
      </fieldset>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-[3px] bg-ink" aria-hidden /> First payment
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-[3px] bg-accent/25" aria-hidden /> Paid again
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-1 w-1 rounded-full bg-ink" aria-hidden /> Today
        </span>
      </div>
    </div>
  );
}

function Chevron({ d }: { d: string }) {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={d} />
    </svg>
  );
}
