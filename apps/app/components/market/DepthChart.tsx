"use client";
import { depthAt, type PoolId } from "@eldia/stellar";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  dollarsOf,
  NAME,
  ONE,
  POOL_QUOTE,
  type PoolRow,
  type Prices,
  pct,
  price,
  units,
  usd,
} from "../../lib/eldia/market";

/**
 * How deep the pool is: for each move of its price, up to `span` either way, what it takes to get
 * there. Right of the middle the price goes up, by buying the base asset out of the pool; left it
 * goes down, by selling it in. The height is that trade in dollars. Worked out from the reserves
 * now with `depthAt`, so it is what the curve says, not an order book: a Soroswap pool has none.
 */

const SPANS = [1_000n, 2_500n, 5_000n] as const;
const STEPS = 40;
const H = 260;
const PAD = { top: 12, right: 76, bottom: 24, left: 8 };

/** Plotting only: base units to a float for a coordinate, never for a figure shown. */
const num = (v: bigint) => Number(v) / 1e7;

type Point = { move: bigint; level: bigint; base: bigint; quote: bigint; usd: bigint | null };

export function DepthChart({
  id,
  pool,
  prices,
}: {
  id: PoolId;
  pool: PoolRow | undefined;
  prices: Prices | undefined;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  const [span, setSpan] = useState<bigint>(2_500n);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setW(Math.max(240, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { base, quote } = POOL_QUOTE[id];
  const points = useMemo<Point[]>(() => {
    if (!pool) return [];
    const bi = pool.assets.indexOf(base);
    const rb = BigInt(pool.reserves[bi] ?? "0");
    const rq = BigInt(pool.reserves[1 - bi] ?? "0");
    if (rb <= 0n || rq <= 0n) return [];
    const p = (rq * ONE) / rb;
    const out: Point[] = [];
    for (let k = -STEPS; k <= STEPS; k++) {
      const move = (span * BigInt(k)) / BigInt(STEPS);
      const d = depthAt(rb, rq, move);
      out.push({
        move,
        level: (p * (10_000n + move)) / 10_000n,
        base: d.base,
        quote: d.quote,
        usd: prices ? dollarsOf(quote, d.quote, prices) : null,
      });
    }
    return out;
  }, [pool, base, quote, prices, span]);

  const top = points.reduce((m, pt) => (pt.usd !== null && pt.usd > m ? pt.usd : m), 0n);
  const iw = w - PAD.left - PAD.right;
  const ih = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (i / (points.length - 1 || 1)) * iw;
  const y = (v: bigint | null) =>
    PAD.top + ih - (top > 0n && v !== null ? (num(v) / num(top)) * ih : 0);
  const mid = STEPS;
  const side = (from: number, to: number) => {
    const seg = points.slice(from, to + 1);
    if (seg.length < 2) return { line: "", area: "" };
    const line = seg
      .map((pt, k) => `${k === 0 ? "M" : "L"}${x(from + k).toFixed(1)},${y(pt.usd).toFixed(1)}`)
      .join("");
    const area = `${line}L${x(to).toFixed(1)},${PAD.top + ih}L${x(from).toFixed(1)},${PAD.top + ih}Z`;
    return { line, area };
  };
  const down = side(0, mid);
  const up = side(mid, points.length - 1);

  const picked = hover ?? null;
  const pt = picked !== null ? points[picked] : undefined;
  const ticks = [0n, top / 3n, (top * 2n) / 3n, top];

  const onMove = (clientX: number) => {
    const el = wrap.current;
    if (!el || points.length === 0) return;
    const r = el.getBoundingClientRect();
    const t = (clientX - r.left - PAD.left) / iw;
    setHover(Math.min(points.length - 1, Math.max(0, Math.round(t * (points.length - 1)))));
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 text-[12.5px] text-muted tabular-nums" aria-live="polite">
          {pt && pt.move !== 0n ? (
            <span className="text-ink">
              <span className={`font-semibold ${pt.move > 0n ? "text-pos" : "text-neg"}`}>
                {pt.move > 0n ? "+" : "−"}
                {pct(pt.move > 0n ? pt.move : -pt.move)}
              </span>{" "}
              to {price(pt.level)} {NAME[quote]}:{" "}
              {pt.move > 0n
                ? `buy ${units(pt.base, 2)} ${NAME[base]} for ${units(pt.quote, 2)} ${NAME[quote]}`
                : `sell ${units(pt.base, 2)} ${NAME[base]} for ${units(pt.quote, 2)} ${NAME[quote]}`}
              {pt.usd !== null && quote !== "usdc" ? ` (${usd(pt.usd)})` : ""}
            </span>
          ) : pool ? (
            `What it takes to move the price of ${NAME[base]}, either way`
          ) : (
            "Reading the pool"
          )}
        </div>
        <fieldset className="m-0 flex gap-0.5 border-0 p-0">
          <legend className="sr-only">How far</legend>
          {SPANS.map((s) => (
            <button
              key={s.toString()}
              type="button"
              aria-pressed={s === span}
              onClick={() => {
                setHover(null);
                setSpan(s);
              }}
              className={`h-7 rounded-[8px] px-2 text-[12px] font-semibold transition-colors ${
                s === span ? "bg-ink text-white" : "text-muted hover:bg-pill hover:text-ink"
              }`}
            >
              ±{pct(s).replace(".00", "")}
            </button>
          ))}
        </fieldset>
      </div>
      <div
        ref={wrap}
        className="relative outline-none focus-visible:ring-2 focus-visible:ring-ink/20"
        role="img"
        aria-label={`Depth of the pool: what it takes to move the price of ${NAME[base]} by up to ${pct(span)} either way`}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: the arrow keys move the reading.
        tabIndex={0}
        onPointerMove={(e) => onMove(e.clientX)}
        onPointerLeave={() => setHover(null)}
        onKeyDown={(e) => {
          if (!points.length) return;
          const cur = hover ?? mid;
          if (e.key === "ArrowLeft") setHover(Math.max(0, cur - 1));
          else if (e.key === "ArrowRight") setHover(Math.min(points.length - 1, cur + 1));
          else return;
          e.preventDefault();
        }}
      >
        <svg width={w} height={H} className="block" aria-hidden="true">
          {top > 0n
            ? ticks.map((t) => (
                <g key={t.toString()}>
                  <line
                    x1={PAD.left}
                    x2={w - PAD.right}
                    y1={y(t)}
                    y2={y(t)}
                    stroke="var(--color-line)"
                    strokeWidth={1}
                  />
                  <text x={w - PAD.right + 8} y={y(t) + 4} fontSize={11} fill="var(--color-muted)">
                    {usd(t, true)}
                  </text>
                </g>
              ))
            : null}
          <path d={down.area} fill="var(--color-neg)" opacity={0.14} />
          <path d={down.line} fill="none" stroke="var(--color-neg)" strokeWidth={2} />
          <path d={up.area} fill="var(--color-pos)" opacity={0.14} />
          <path d={up.line} fill="none" stroke="var(--color-pos)" strokeWidth={2} />
          {points.length ? (
            <line
              x1={x(mid)}
              x2={x(mid)}
              y1={PAD.top}
              y2={PAD.top + ih}
              stroke="var(--color-ink)"
              strokeOpacity={0.35}
              strokeDasharray="3 3"
            />
          ) : null}
          {pt ? (
            <g>
              <line
                x1={x(picked as number)}
                x2={x(picked as number)}
                y1={PAD.top}
                y2={PAD.top + ih}
                stroke="var(--color-ink)"
                strokeOpacity={0.25}
              />
              <circle
                cx={x(picked as number)}
                cy={y(pt.usd)}
                r={4}
                fill={pt.move < 0n ? "var(--color-neg)" : "var(--color-pos)"}
                stroke="var(--color-card)"
                strokeWidth={2}
              />
            </g>
          ) : null}
          {points.length
            ? (
                [
                  [0, "start"],
                  [mid, "middle"],
                  [points.length - 1, "end"],
                ] as const
              ).map(([i, anchor]) => (
                <text
                  key={anchor}
                  x={x(i)}
                  y={H - 6}
                  fontSize={11}
                  fill="var(--color-muted)"
                  textAnchor={anchor}
                >
                  {price(points[i]?.level ?? 0n)}
                  {i === mid ? ` ${NAME[quote]} now` : ""}
                </text>
              ))
            : null}
        </svg>
      </div>
      <p className="mt-2 text-[12px] text-muted">
        Worked out from what the pool holds now. A Soroswap pool has no order book: every trade
        moves the price along the same curve, and its fee is in the side paid in.
      </p>
    </div>
  );
}
