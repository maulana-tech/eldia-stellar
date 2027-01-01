"use client";
import {
  AreaSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  createChart,
  HistogramSeries,
  type IChartApi,
  type ISeriesApi,
  LineType,
  type SeriesType,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  type Autoscale,
  atLeastSpan,
  type Candle,
  RANGE_LABEL,
  RANGES,
  type Range,
  usd,
} from "../../lib/eldia/market";

/**
 * One series over time, from the API's candles, drawn by TradingView's Lightweight Charts: the
 * price as candles (open, high, low, close, the volume under them) or a smooth area, the volume as bars,
 * or what a pool holds as an area. Drag to scroll, wheel or pinch to zoom, a crosshair with the
 * reading above, the arrow keys to step through it. The figures come from the pools' own events:
 * a quiet bucket carries the last close, drawn faint, and before the first event there is nothing.
 *
 * The library draws its attribution mark in the corner, which its licence asks for; leave it on.
 */

export type ChartKind = "candles" | "price" | "volume" | "liquidity";

const H = 260;

/** Plotting only: a base-unit figure to a float for the canvas, never for a figure shown. */
const num = (v: string | bigint) => Number(v) / 1e7;
const toUnits = (v: number) => BigInt(Math.round(v * 1e7));
const usdShort = (v: bigint) => usd(v, true);
const secs = (iso: string) => Math.floor(new Date(iso).getTime() / 1000) as UTCTimestamp;

/** The app's colours, read from its tokens: a canvas cannot take `var()`. */
function palette() {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return {
    ink: v("--color-ink", "#111111"),
    muted: v("--color-muted", "#6b6b6b"),
    faint: v("--color-faint", "#a6a6a6"),
    line: v("--color-line", "#e6e6e6"),
    pos: v("--color-pos", "#16a34a"),
    neg: v("--color-neg", "#c0453b"),
    accent: v("--color-accent", "#2563eb"),
    font: getComputedStyle(document.body).fontFamily,
  };
}

/** A hex colour at an opacity. Anything that is not a six-digit hex is returned as it is. */
function alpha(hex: string, a: number) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m?.[1]) return hex;
  const n = Number.parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

const short = (r: Range) => r === "1h" || r === "4h" || r === "1d";

export function MarketChart({
  points,
  kind,
  range,
  onRange,
  format,
  loading,
  label,
  ranges = RANGES,
  height = H,
  priceOnly = false,
}: {
  points: Candle[] | undefined;
  kind: ChartKind;
  range: Range;
  onRange: (r: Range) => void;
  /** A base-unit figure as the axis and the reading print it. */
  format: (v: bigint) => string;
  loading: boolean;
  /** What the chart shows, for screen readers: "XLM price in dollars". */
  label: string;
  ranges?: readonly Range[];
  /** The plot's height in pixels; Trade's is taller, as Shield's is. */
  height?: number;
  /** Candles with no volume under them: the market's own price, which has no trades here. */
  priceOnly?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  const main = useRef<ISeriesApi<SeriesType> | null>(null);
  const vol = useRef<ISeriesApi<"Histogram"> | null>(null);
  const formatRef = useRef(format);
  const indexRef = useRef(new Map<number, number>());
  const [hover, setHover] = useState<number | null>(null);

  const data = useMemo(() => points ?? [], [points]);
  const index = useMemo(() => new Map(data.map((c, i) => [secs(c.t) as number, i])), [data]);

  useEffect(() => {
    formatRef.current = format;
    indexRef.current = index;
  });

  // The chart and its series, made again when the kind changes.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const p = palette();
    const cross = { color: alpha(p.ink, 0.3), labelBackgroundColor: p.ink };
    const c = createChart(el, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: p.muted,
        fontFamily: p.font,
        fontSize: 11,
        attributionLogo: true,
      },
      grid: { vertLines: { visible: false }, horzLines: { color: p.line } },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false, timeVisible: true, secondsVisible: false },
      crosshair: { mode: CrosshairMode.Normal, vertLine: cross, horzLine: cross },
      localization: {
        locale: "en-GB",
        priceFormatter: (v: number) => formatRef.current(toUnits(v)),
        timeFormatter: (t: Time) =>
          new Date((t as number) * 1000).toLocaleString("en-GB", {
            day: "numeric",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
          }),
      },
    });
    chart.current = c;
    if (kind === "candles") {
      main.current = c.addSeries(CandlestickSeries, {
        upColor: p.pos,
        downColor: p.neg,
        wickUpColor: p.pos,
        wickDownColor: p.neg,
        borderVisible: false,
        priceLineColor: p.muted,
        autoscaleInfoProvider: (fitted: () => Autoscale) => atLeastSpan(fitted()),
      });
      main.current
        .priceScale()
        .applyOptions({ scaleMargins: { top: 0.08, bottom: priceOnly ? 0.08 : 0.24 } });
      if (!priceOnly) {
        vol.current = c.addSeries(HistogramSeries, {
          priceScaleId: "volume",
          priceFormat: { type: "volume" },
          lastValueVisible: false,
          priceLineVisible: false,
        });
        vol.current.priceScale().applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
      }
    } else if (kind === "price") {
      // As Shield draws a pool's price: a smooth line with the area under it.
      main.current = c.addSeries(AreaSeries, {
        lineColor: p.accent,
        lineWidth: 2,
        lineType: LineType.Curved,
        topColor: alpha(p.accent, 0.22),
        bottomColor: alpha(p.accent, 0),
        priceLineVisible: false,
        autoscaleInfoProvider: (fitted: () => Autoscale) => atLeastSpan(fitted()),
      });
      main.current.priceScale().applyOptions({ scaleMargins: { top: 0.12, bottom: 0.08 } });
    } else if (kind === "volume") {
      main.current = c.addSeries(HistogramSeries, { color: p.accent, priceLineVisible: false });
    } else {
      main.current = c.addSeries(AreaSeries, {
        lineColor: p.accent,
        lineWidth: 2,
        topColor: alpha(p.accent, 0.18),
        bottomColor: alpha(p.accent, 0.02),
      });
    }
    c.subscribeCrosshairMove((param) => {
      const i = param.time === undefined ? undefined : indexRef.current.get(param.time as number);
      setHover(i ?? null);
    });
    return () => {
      c.remove();
      chart.current = null;
      main.current = null;
      vol.current = null;
    };
  }, [kind, priceOnly]);

  // The figures, set whenever they or the chart change.
  useEffect(() => {
    const s = main.current;
    const c = chart.current;
    if (!s || !c) return;
    const p = palette();
    c.applyOptions({ timeScale: { timeVisible: short(range) } });
    if (kind === "candles") {
      s.setData(
        data.map((d) => {
          // A bucket nobody traded in is drawn faint; the market's price always moved.
          const quiet = !priceOnly && BigInt(d.volumeUsd) === 0n;
          return {
            time: secs(d.t),
            open: num(d.open),
            high: num(d.high),
            low: num(d.low),
            close: num(d.close),
            ...(quiet ? { color: p.faint, wickColor: p.faint } : {}),
          };
        }),
      );
      vol.current?.setData(
        data.map((d) => ({
          time: secs(d.t),
          value: num(d.volumeUsd),
          color: alpha(BigInt(d.close) < BigInt(d.open) ? p.neg : p.pos, 0.3),
        })),
      );
    } else {
      s.setData(
        data.map((d) => ({
          time: secs(d.t),
          value: num(
            kind === "price" ? d.close : kind === "volume" ? d.volumeUsd : (d.tvlUsd ?? "0"),
          ),
        })),
      );
    }
    c.timeScale().fitContent();
  }, [data, kind, range, priceOnly]);

  const value = (c: Candle) =>
    BigInt(kind === "volume" ? c.volumeUsd : kind === "liquidity" ? (c.tvlUsd ?? "0") : c.close);
  const picked = hover ?? (data.length ? data.length - 1 : null);
  const pc = picked !== null ? data[picked] : undefined;
  const last = data[data.length - 1];

  /** The arrow keys move the crosshair, as the pointer does. */
  const step = (by: number) => {
    const c = chart.current;
    const s = main.current;
    if (!c || !s || data.length === 0) return;
    const i = Math.min(data.length - 1, Math.max(0, (hover ?? data.length - 1) + by));
    const d = data[i];
    if (!d) return;
    c.setCrosshairPosition(num(value(d)), secs(d.t), s);
    setHover(i);
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 text-[12.5px] text-muted tabular-nums" aria-live="polite">
          {pc ? (
            <>
              {kind === "candles" ? (
                <span className="text-ink">
                  {(
                    [
                      ["O", pc.open],
                      ["H", pc.high],
                      ["L", pc.low],
                      ["C", pc.close],
                    ] as const
                  ).map(([k, v]) => (
                    <span key={k} className="mr-2">
                      <span className="text-muted">{k}</span>{" "}
                      <span
                        className={`font-semibold ${
                          BigInt(pc.close) < BigInt(pc.open) ? "text-neg" : "text-pos"
                        }`}
                      >
                        {format(BigInt(v))}
                      </span>
                    </span>
                  ))}
                  {priceOnly ? null : (
                    <>
                      <span className="text-muted">Vol</span>{" "}
                      <span className="font-semibold">{usdShort(BigInt(pc.volumeUsd))}</span>
                    </>
                  )}
                </span>
              ) : (
                <span className="font-semibold text-ink">{format(value(pc))}</span>
              )}
              <span className="ml-2">
                {new Date(pc.t).toLocaleString("en-GB", {
                  day: "numeric",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            </>
          ) : loading ? (
            "Reading the pools"
          ) : (
            "Nothing traded in this range yet"
          )}
        </div>
        <fieldset className="m-0 flex gap-0.5 border-0 p-0">
          <legend className="sr-only">Range</legend>
          {ranges.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={r === range}
              onClick={() => {
                setHover(null);
                onRange(r);
              }}
              className={`h-7 rounded-[8px] px-2 text-[12px] font-semibold transition-colors ${
                r === range ? "bg-ink text-white" : "text-muted hover:bg-pill hover:text-ink"
              }`}
            >
              {RANGE_LABEL[r]}
            </button>
          ))}
        </fieldset>
      </div>
      <div
        className="relative outline-none focus-visible:ring-2 focus-visible:ring-ink/20"
        role="img"
        aria-label={`${label}, ${RANGE_LABEL[range]}${last ? `, latest ${format(value(last))}` : ""}`}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: the arrow keys move the reading.
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") step(-1);
          else if (e.key === "ArrowRight") step(1);
          else return;
          e.preventDefault();
        }}
        onBlur={() => {
          chart.current?.clearCrosshairPosition();
          setHover(null);
        }}
      >
        <div ref={box} style={{ height }} />
        {loading && !points ? (
          <div className="absolute inset-0 animate-pulse rounded-[8px] bg-pill/60" aria-hidden />
        ) : null}
      </div>
      <div className="mt-2 flex justify-end">
        <button
          type="button"
          onClick={() => chart.current?.timeScale().fitContent()}
          className="flex h-7 items-center gap-1.5 rounded-[8px] px-2 text-[12px] font-medium text-muted hover:bg-pill hover:text-ink"
        >
          <svg
            aria-hidden="true"
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5" />
          </svg>
          Reset view
        </button>
      </div>
    </div>
  );
}
