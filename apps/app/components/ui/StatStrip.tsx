import type { CSSProperties } from "react";
import { cn } from "../../lib/utils";
import { FlushBadge } from "./FlushBadge";
import { Skeleton } from "./Skeleton";
import { WaveText } from "./WaveText";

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

/** "12.50 USDC" → the figure and its unit, so the unit can sit smaller beside it. */
function splitUnit(value: string): [string, string | null] {
  const m = value.match(/^(.*\S)\s+([A-Za-z]{2,5})$/);
  return m ? [m[1] ?? value, m[2] ?? null] : [value, null];
}

/** Rows in a tile's dot columns: a share of the tallest column, in filled dots. */
const DOT_ROWS = 5;

/**
 * On desktop the strip becomes tiles side by side (`.stat-tile` in globals.css): white, a large
 * radius, the label as a dark badge flush with the left edge, the figure in the dot-matrix face
 * (it changes in a wave), the tile's number top right, and the hint under a hairline. Bars become
 * columns of dots in the tile's accent. The markup is the same at both widths, so each figure is in
 * the page once.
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
        "relative grid grid-cols-2 overflow-hidden rounded-card border border-line bg-card lg:gap-4 lg:overflow-visible lg:rounded-none lg:border-0 lg:bg-transparent",
        stats.length > 2 ? "lg:grid-cols-4" : "",
        className,
      )}
    >
      {stats.map((stat, i) => {
        const [figure, unit] = stat.value === null ? ["—", null] : splitUnit(stat.value);
        return (
          <section
            key={stat.label}
            className={`stat-tile group ${
              // Hairlines between tiles only on a phone, never around the strip: the card's own
              // border is the outer edge. Two columns means the divider pattern differs by row.
              i % 2 === 1 ? "border-l border-line" : ""
            } ${i >= 2 ? "border-t border-line" : ""} lg:border-0`}
            style={{ "--tile": ACCENTS[i % ACCENTS.length] } as CSSProperties}
          >
            <div className="flex h-full flex-col px-6 py-[18px] lg:px-6 lg:pb-5 lg:pt-6">
              <div className="flex items-center justify-between gap-3">
                <FlushBadge className="text-[13px] font-medium text-muted lg:-ml-6 lg:py-1 lg:pl-6 lg:pr-4 lg:text-[11px] lg:uppercase lg:tracking-[0.1em] lg:text-white">
                  {stat.label}
                </FlushBadge>
                <span
                  aria-hidden
                  className="hidden size-9 shrink-0 place-items-center rounded-[12px] border border-line bg-white text-[10px] font-medium tracking-[0.12em] text-muted tabular-nums transition-colors group-hover:border-ink group-hover:bg-ink group-hover:text-white lg:grid"
                >
                  {String(i + 1).padStart(2, "0")}
                </span>
              </div>
              <div className="flex items-end justify-between gap-3 lg:mb-4 lg:mt-5 lg:min-h-[42px]">
                {loading ? (
                  <Skeleton className="mt-2.5 h-[22px] w-24 rounded lg:mt-0 lg:h-10" />
                ) : (
                  <div
                    className={`mt-1.5 flex min-w-0 items-baseline gap-[0.28em] truncate lg:gap-1.5 text-[22px] font-semibold leading-tight tracking-[-.01em] [font-variant-numeric:tabular-nums] lg:mt-0 lg:font-dot lg:text-[38px] lg:font-black lg:leading-none lg:tracking-[0.02em] ${
                      stat.tone === "neg" ? "text-neg" : ""
                    }`}
                  >
                    <span className="truncate">
                      <WaveText text={figure} />
                    </span>
                    {unit ? (
                      <span className="lg:text-[22px] lg:font-extrabold lg:text-muted">{` ${unit}`}</span>
                    ) : null}
                  </div>
                )}
                {stat.bars && stat.bars.length > 0 && !loading ? (
                  <DotColumns bars={stat.bars} />
                ) : null}
              </div>
              {stat.hint ? (
                <div className="mt-1 truncate text-[12.5px] text-faint lg:mt-auto lg:border-t lg:border-line lg:pt-3 lg:text-[12.5px] lg:text-muted">
                  {stat.hint}
                </div>
              ) : null}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/** A tile's bars as columns of dots: each column's filled dots are its share of the tallest. */
function DotColumns({ bars }: { bars: { label: string; share: number }[] }) {
  const shown = bars.slice(0, 8);
  const top = Math.max(...shown.map((b) => b.share), 0.0001);
  return (
    <div aria-hidden className="hidden shrink-0 items-end gap-1.5 lg:flex">
      {shown.map((b) => {
        const filled = b.share > 0 ? Math.max(1, Math.round((b.share / top) * DOT_ROWS)) : 0;
        return (
          <div key={b.label} title={b.label} className="flex flex-col-reverse gap-[3px]">
            {Array.from({ length: DOT_ROWS }, (_, row) => (
              <span
                // biome-ignore lint/suspicious/noArrayIndexKey: fixed rows of one column
                key={row}
                className="size-1.5 rounded-full"
                style={{ background: row < filled ? "var(--tile)" : "var(--color-line)" }}
              />
            ))}
          </div>
        );
      })}
    </div>
  );
}
