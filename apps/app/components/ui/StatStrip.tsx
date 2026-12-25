import type { CSSProperties } from "react";
import { cn } from "../../lib/utils";
import { Skeleton } from "./Skeleton";

/**
 * The four figures a cardholder opens the app for, in one band above everything else.
 *
 * This is the piece the desktop Overview was missing, and its absence was the expensive one. The
 * screen's entire subject is three numbers: what the limit is, what is left to spend, what is owed,
 * and not one of them was anywhere the eye lands first. Spendable was a figure inside a card
 * inside the left column; the balance owed lived in a sub-panel that only existed while it was
 * non-zero, so the answer to "do I owe anything" was the presence or absence of a box; the limit
 * was on another screen entirely. Every dashboard measured puts this band first: Aave gives it a
 * full-width panel above its columns, debank a summary row.
 *
 * On a phone it is one card divided by hairlines: four readings off one instrument. On desktop
 * the four stand apart as tiles, each with its own accent.
 *
 * A tile with `value === null` renders a dash, not a zero. Zero is a fact about the account,
 * "nothing is owed", and an unread contract is not that fact.
 */

export type Stat = {
  label: string;
  /** Already formatted. Null means not known yet, which is not the same as zero. */
  value: string | null;
  /** Small print under the figure: a unit, a qualifier, a reason it is what it is. */
  hint?: string;
  tone?: "ink" | "neg";
  /** Desktop only: a row of small bars beside the figure, each 0 to 1 (a card's share spent). */
  bars?: { label: string; share: number }[];
};

/** Each tile's accent on desktop, in order: blue, violet, amber, green, then round again. */
const ACCENTS = [
  "var(--color-accent)",
  "var(--color-violet)",
  "var(--color-warn)",
  "var(--color-ok)",
];

/**
 * On desktop the strip becomes four chamfered tiles side by side (`.slant` in globals.css), each
 * with its accent and its number, 01 to 04. The markup is the same at both widths, so each figure
 * is in the page once.
 */
export function StatStrip({
  stats,
  loading = false,
  className = "",
}: {
  stats: Stat[];
  loading?: boolean;
  className?: string;
}) {
  return (
    // Columns follow the number of tiles. `lg:grid-cols-4` was written when this always held four,
    // and a two-tile strip under it filled the first half of the card and left the second half
    // blank. Two tiles are two columns at every width.
    <div
      className={cn(
        "relative grid grid-cols-2 overflow-hidden rounded-card border border-line bg-card lg:gap-3 lg:overflow-visible lg:rounded-none lg:border-0 lg:bg-transparent",
        stats.length > 2 ? "lg:grid-cols-4" : "",
        className,
      )}
    >
      {stats.map((stat, i) => (
        <section
          key={stat.label}
          className={`slant group ${
            // Hairlines between tiles only on a phone, never around the strip: the card's own
            // border is the outer edge. Two columns means the divider pattern differs by row.
            i % 2 === 1 ? "border-l border-line" : ""
          } ${i >= 2 ? "border-t border-line" : ""} lg:border-0`}
          style={{ "--tile": ACCENTS[i % ACCENTS.length] } as CSSProperties}
        >
          <div className="slant-in">
            <span aria-hidden className="slant-bar hidden lg:block" />
            <span
              aria-hidden
              className="absolute right-4 top-3 hidden text-[10px] font-medium tracking-[0.2em] text-muted tabular-nums lg:block"
            >
              {String(i + 1).padStart(2, "0")}
            </span>
            <div className="flex items-end justify-between gap-3 px-6 py-[18px] lg:py-4">
              <div className="min-w-0">
                <div className="text-[13px] font-medium text-muted lg:text-[11px] lg:uppercase lg:tracking-[0.08em]">
                  {stat.label}
                </div>
                {loading ? (
                  <Skeleton className="mt-2.5 h-[22px] w-24 rounded lg:mt-3 lg:h-9" />
                ) : (
                  <div
                    className={`mt-1.5 truncate text-[22px] font-semibold leading-tight tracking-[-.01em] [font-variant-numeric:tabular-nums] lg:mt-2 lg:text-[32px] lg:tracking-[-.02em] ${
                      stat.tone === "neg" ? "text-neg" : ""
                    }`}
                  >
                    {stat.value ?? "—"}
                  </div>
                )}
                {stat.hint ? (
                  <div className="mt-1 truncate text-[12.5px] text-faint lg:text-[13px] lg:text-muted">
                    {stat.hint}
                  </div>
                ) : null}
              </div>
              {stat.bars && stat.bars.length > 0 && !loading ? (
                <div aria-hidden className="hidden h-14 shrink-0 items-end gap-1 lg:flex">
                  {stat.bars.slice(0, 8).map((b, _, shown) => (
                    <div
                      key={b.label}
                      title={b.label}
                      className="w-1.5 rounded-full"
                      style={{
                        // Against the tallest bar, so the shape reads even when every card has
                        // spent little of its limit.
                        height: `${Math.max(12, Math.round((b.share / Math.max(...shown.map((x) => x.share), 0.0001)) * 100))}%`,
                        background: b.share > 0 ? "var(--tile)" : "var(--color-line)",
                        boxShadow: b.share > 0 ? "0 0 10px var(--tile)" : undefined,
                      }}
                    />
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </section>
      ))}
    </div>
  );
}
