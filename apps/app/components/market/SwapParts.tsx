"use client";
import type { SwapAsset } from "@eldia/stellar";
import { swapRoute } from "@eldia/stellar";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { getQuote } from "../../lib/eldia/api";
import {
  fetchPools,
  NAME,
  type PoolRow,
  pct,
  price,
  SLIPPAGE_CHOICES,
  SLIPPAGE_MAX,
  SLIPPAGE_WARN,
  swapSummary,
  units,
} from "../../lib/eldia/market";
import { Button, PendingLabel } from "../ui";

/** The pools, read every 15 seconds: reserves for price impact, figures for the tables. */
export function usePools() {
  return useQuery({
    queryKey: ["eldia", "market", "pools"],
    queryFn: fetchPools,
    refetchInterval: 15_000,
    staleTime: 10_000,
  });
}

/** Waits for typing to settle, so the router is asked once per amount rather than per key. */
export function useSettled<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return settled;
}

/** The router's quote for `amount` of `from` in `to`, once typing settles. Null while unknown. */
export function useQuote(from: SwapAsset, to: SwapAsset, amount: bigint) {
  const asked = useSettled(amount, 350);
  const q = useQuery({
    queryKey: ["eldia", "quote", from, to, asked.toString()],
    queryFn: async () => {
      const r = await getQuote(from, asked, to);
      if (!r.ok) throw new Error(r.message);
      return BigInt(r.value.amountOut);
    },
    enabled: asked > 0n,
    staleTime: 10_000,
  });
  return {
    quoted: asked === amount ? (q.data ?? null) : null,
    loading: amount > 0n && (asked !== amount || q.isFetching),
    error: q.error ? (q.error as Error).message : null,
  };
}

/** How far a price may move before the router refuses: the device's one setting. */
export function SlippagePicker({ bps, onChange }: { bps: bigint; onChange: (b: bigint) => void }) {
  const preset = (SLIPPAGE_CHOICES as readonly bigint[]).includes(bps);
  const [custom, setCustom] = useState(preset ? "" : pct(bps).replace("%", ""));
  return (
    <div>
      <div className="flex items-center justify-between gap-3 text-[12.5px]">
        <span className="text-muted">Maximum price move</span>
        <span className="font-semibold tabular-nums text-ink">{pct(bps)}</span>
      </div>
      <div className="mt-2 flex gap-1">
        {SLIPPAGE_CHOICES.map((c) => (
          <button
            key={c.toString()}
            type="button"
            aria-pressed={bps === c}
            onClick={() => {
              setCustom("");
              onChange(c);
            }}
            className={`h-8 flex-1 rounded-[8px] border text-[12.5px] font-semibold tabular-nums transition-colors ${
              bps === c
                ? "border-ink bg-ink text-white"
                : "border-line bg-card text-ink hover:bg-pill"
            }`}
          >
            {pct(c)}
          </button>
        ))}
        <label className="flex h-8 flex-1 items-center rounded-[8px] border border-line bg-card px-2 text-[12.5px]">
          <input
            aria-label="Your own maximum, in percent"
            inputMode="decimal"
            placeholder="Other"
            value={custom}
            onChange={(e) => {
              const v = e.target.value.replace(/[^\d.]/g, "").slice(0, 5);
              setCustom(v);
              const m = v.match(/^(\d{1,2})(?:\.(\d{0,2}))?$/);
              if (!m) return;
              const b = BigInt(m[1] ?? "0") * 100n + BigInt((m[2] ?? "").padEnd(2, "0") || "0");
              if (b >= 1n && b <= SLIPPAGE_MAX) onChange(b);
            }}
            className="w-full min-w-0 bg-transparent text-right font-semibold tabular-nums outline-none placeholder:font-normal placeholder:text-faint"
          />
          <span className="ml-0.5 text-muted">%</span>
        </label>
      </div>
      {bps > SLIPPAGE_WARN ? (
        <p className="mt-2 text-[12px] text-warn">
          A wide maximum lets the price move a long way against you before the swap is refused.
        </p>
      ) : bps < 50n ? (
        <p className="mt-2 text-[12px] text-muted">
          A narrow maximum may refuse the swap if the price moves while it is sent. Nothing is spent
          then.
        </p>
      ) : null}
    </div>
  );
}

function Row({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <dt className="text-muted">{term}</dt>
      <dd className="text-right font-medium tabular-nums text-ink">{children}</dd>
    </div>
  );
}

/**
 * The figures a swap is sent on: the rate, how far it moves the pools' price, the pools' fee, the
 * least it lands, and the route. Every one is from the router's quote and the pools' reserves.
 */
export function SwapFigures({
  from,
  to,
  amountIn,
  quoted,
  slippageBps,
  pools,
  inverted,
  onInvert,
}: {
  from: SwapAsset;
  to: SwapAsset;
  amountIn: bigint;
  quoted: bigint | null;
  slippageBps: bigint;
  pools: PoolRow[] | undefined;
  inverted?: boolean;
  onInvert?: () => void;
}) {
  const s = swapSummary(from, to, amountIn, quoted, slippageBps, pools);
  const rate =
    s.rate === null
      ? "…"
      : inverted
        ? `1 ${NAME[to]} = ${price((10_000_000n * 10_000_000n) / (s.rate > 0n ? s.rate : 1n))} ${NAME[from]}`
        : `1 ${NAME[from]} = ${price(s.rate)} ${NAME[to]}`;
  const impactHigh = s.impactBps !== null && s.impactBps >= 100n;
  return (
    <dl className="text-[13px]">
      <Row term="Price">
        {onInvert ? (
          <button
            type="button"
            onClick={onInvert}
            className="inline-flex items-center gap-1 hover:underline"
            aria-label="Turn the rate round"
          >
            {rate}
            <svg
              aria-hidden
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3" />
            </svg>
          </button>
        ) : (
          rate
        )}
      </Row>
      <Row term="Price impact">
        <span className={impactHigh ? "text-neg" : undefined}>
          {s.impactBps === null ? "…" : s.impactBps < 1n ? "Under 0.01%" : pct(s.impactBps)}
        </span>
      </Row>
      <Row term={`Pool fee (${pct(s.feeBps)})`}>
        {amountIn > 0n ? `${units(s.fee, 4)} ${NAME[from]}` : "…"}
      </Row>
      <Row term="You receive at least">
        {s.minOut === null ? "…" : `${units(s.minOut, 4)} ${NAME[to]}`}
      </Row>
      <Row term="Route">
        {swapRoute(from, to)
          .map((a) => NAME[a])
          .join(" to ")}
      </Row>
      <Row term="Network fee">Paid by Eldia</Row>
    </dl>
  );
}

const QUOTE_SECS = 30;

/**
 * The review before a swap is sent: what goes in, what comes out, the figures, and a quote that
 * holds for thirty seconds. After that the button reads the price again; if it moved, the screen
 * says so and the person confirms the new figures, never the old ones.
 */
export function SwapReview({
  title,
  verb,
  from,
  to,
  amountIn,
  slippageBps,
  pools,
  phase,
  error,
  onConfirm,
  onBack,
}: {
  title: string;
  verb: string;
  from: SwapAsset;
  to: SwapAsset;
  amountIn: bigint;
  slippageBps: bigint;
  pools: PoolRow[] | undefined;
  phase: "idle" | "signing" | "confirming" | "done" | "failed";
  error: React.ReactNode;
  onConfirm: (quoted: bigint) => void;
  onBack: () => void;
}) {
  const [quoted, setQuoted] = useState<bigint | null>(null);
  const [at, setAt] = useState(0);
  const [now, setNow] = useState(0);
  const [changed, setChanged] = useState(false);
  const [reading, setReading] = useState(false);
  const busy = phase === "signing" || phase === "confirming";

  const read = async () => {
    setReading(true);
    const r = await getQuote(from, amountIn, to);
    setReading(false);
    if (!r.ok) return;
    const q = BigInt(r.value.amountOut);
    setChanged(quoted !== null && q !== quoted);
    setQuoted(q);
    setAt(Date.now());
    setNow(Date.now());
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: read once when the review opens.
  useEffect(() => {
    const f = requestAnimationFrame(() => void read());
    return () => cancelAnimationFrame(f);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read once, when the review opens.
  }, []);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);

  const left = quoted === null ? 0 : Math.max(0, QUOTE_SECS - (now - at) / 1000);
  const expired = quoted !== null && left === 0;

  return (
    <div className="flex flex-col">
      <h2 className="text-[17px] font-semibold">{title}</h2>
      <div className="mt-4 divide-y divide-line rounded-card border border-line bg-card">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <span className="text-[12.5px] text-muted">You pay</span>
          <span className="text-[18px] font-semibold tabular-nums">
            {units(amountIn, 4)} {NAME[from]}
          </span>
        </div>
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <span className="text-[12.5px] text-muted">You get about</span>
          <span className="text-[18px] font-semibold tabular-nums">
            {quoted === null ? "…" : `${units(quoted, 4)} ${NAME[to]}`}
          </span>
        </div>
        <div className="px-4 py-2">
          <SwapFigures
            from={from}
            to={to}
            amountIn={amountIn}
            quoted={quoted}
            slippageBps={slippageBps}
            pools={pools}
          />
          <div className="flex items-center justify-between gap-3 py-1.5 text-[13px]">
            <span className="text-muted">Maximum price move</span>
            <span className="font-medium tabular-nums">{pct(slippageBps)}</span>
          </div>
        </div>
      </div>

      <div className="mt-3 h-1 overflow-hidden rounded-full bg-pill" aria-hidden>
        <div
          className="h-full bg-ink/60 transition-[width] duration-200 ease-linear"
          style={{ width: `${(left / QUOTE_SECS) * 100}%` }}
        />
      </div>
      <p className="mt-1.5 text-[12px] text-muted" aria-live="polite">
        {quoted === null
          ? "Reading the price"
          : expired
            ? "The price may have moved. Read it again before you confirm."
            : `This price holds for ${Math.ceil(left)} seconds.`}
      </p>
      {changed ? (
        <p className="mt-2 text-[12.5px] text-warn">
          The price changed. Check the new amounts before you confirm.
        </p>
      ) : null}
      {error}

      <div className="mt-4 flex gap-2">
        <Button variant="outline" onClick={onBack} disabled={busy} className="flex-1">
          Back
        </Button>
        {expired ? (
          <Button className="flex-[2]" onClick={() => void read()} disabled={reading}>
            {reading ? "Reading the price…" : "Read the price again"}
          </Button>
        ) : (
          <Button
            className="flex-[2]"
            disabled={busy || quoted === null}
            onClick={() => quoted !== null && onConfirm(quoted)}
          >
            {phase === "signing" ? (
              <PendingLabel status="signing" />
            ) : phase === "confirming" ? (
              <PendingLabel status="confirming" />
            ) : (
              `Confirm and ${verb.toLowerCase()}`
            )}
          </Button>
        )}
      </div>
    </div>
  );
}
