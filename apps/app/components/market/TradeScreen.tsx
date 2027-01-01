"use client";
import { formatUsdc, lessBps, marketPool, parseUsdc } from "@eldia/stellar";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useCardAccount } from "../../hooks/useCardAccount";
import { useOwnerKey } from "../../hooks/useOwnerKey";
import { useSignedCall } from "../../hooks/useSignedCall";
import { quickAmount } from "../../lib/eldia/amount";
import { explorerTx } from "../../lib/eldia/api";
import { convertCall, OWNER_RULE } from "../../lib/eldia/cards";
import {
  changeBps,
  fetchCandles,
  fetchMarketReference,
  fetchMarketTrades,
  heldUnits,
  MARKETS,
  type Market,
  NAME,
  offMarketBps,
  type Prices,
  pct,
  price,
  type Range,
  units,
  usd,
  useSlippage,
} from "../../lib/eldia/market";
import { Button, TransactionStatus } from "../ui";
import { CoinBadge } from "../ui/CoinBadge";
import { cleanAmount } from "../ui/Keypad";
import { Seam } from "./FormParts";
import { HistoryLink } from "./HistoryLink";
import { MarketChart } from "./MarketChart";
import { SlippagePicker, SwapFigures, SwapReview, usePools, useQuote } from "./SwapParts";

const ago = (iso: string, now: number) => {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
};

/**
 * Trade: one market at a time, any asset a pool prices (`MARKETS`), in dollars. Its price over a range, the last day's
 * figures, a panel to buy or sell it against USDC, and everyone's trades in that pool under the
 * chart; the account's own are in Portfolio. Buying and selling are the same Soroswap swap as Swap, signed by
 * the owner; a card cannot reach the router.
 */
export function TradeScreen() {
  const [market, setMarket] = useState<Market>("xlm");
  const [range, setRange] = useState<Range>("1d");
  const [source, setSource] = useState<"pool" | "market">("pool");
  const { account } = useCardAccount();
  const pools = usePools();

  const candles = useQuery({
    queryKey: ["eldia", "market", "candles", market, range],
    queryFn: () => fetchCandles(market, range),
    refetchInterval: 30_000,
  });
  const reference = useQuery({
    queryKey: ["eldia", "market", "reference", market, range],
    queryFn: () => fetchMarketReference(market, range),
    refetchInterval: 60_000,
    enabled: source === "market",
  });
  const shown = source === "market" ? reference : candles;
  const day = useQuery({
    queryKey: ["eldia", "market", "candles", market, "1d"],
    queryFn: () => fetchCandles(market, "1d"),
    refetchInterval: 30_000,
  });
  const trades = useQuery({
    queryKey: ["eldia", "market", "trades", market],
    queryFn: () => fetchMarketTrades(market, 40),
    refetchInterval: 15_000,
  });

  const pts = day.data?.points ?? [];
  const first = pts[0];
  const high = pts.reduce<bigint | null>(
    (m, c) => (m === null || BigInt(c.high) > m ? BigInt(c.high) : m),
    null,
  );
  const low = pts.reduce<bigint | null>(
    (m, c) => (m === null || BigInt(c.low) < m ? BigInt(c.low) : m),
    null,
  );
  const vol = pts.reduce((a, c) => a + BigInt(c.volumeUsd), 0n);
  const now = pools.data?.prices[market] ?? null;
  const change = first && now !== null ? changeBps(BigInt(first.open), BigInt(now)) : null;
  const [clock] = useState(() => Date.now());

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-8 gap-y-3 rounded-card border border-line bg-card px-4 py-3">
        <PairPicker market={market} onChange={setMarket} prices={pools.data?.prices} />
        <div className="grid min-w-0 flex-1 grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-5">
          <Figure label="Price" value={now === null ? "…" : `$${price(now)}`} big />
          <Figure
            label="24h change"
            value={change === null ? "…" : `${change > 0n ? "+" : ""}${pct(change)}`}
            tone={change === null || change === 0n ? undefined : change > 0n ? "pos" : "neg"}
          />
          <Figure label="24h high" value={high === null ? "…" : `$${price(high)}`} />
          <Figure label="24h low" value={low === null ? "…" : `$${price(low)}`} />
          <Figure label="24h volume" value={day.data ? usd(vol, true) : "…"} />
        </div>
      </div>

      <MarketRate pool={now} reference={pools.data?.reference?.prices[market]} />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <section className="rounded-card border border-line bg-card p-4">
            <SourceTabs source={source} onChange={setSource} />
            <MarketChart
              points={shown.data?.points}
              kind="candles"
              priceOnly={source === "market"}
              range={range}
              onRange={setRange}
              format={(v) => `$${price(v)}`}
              loading={shown.isLoading}
              label={`${NAME[market]} ${source === "market" ? "market" : "pool"} price in dollars`}
              height={420}
            />
            {source === "market" ? (
              <p className="mt-3 text-[12px] text-muted">
                {NAME[market]}&apos;s price on the market, from the Reflector oracle every five
                minutes. A trade here pays the pool&apos;s price, not this one.
              </p>
            ) : null}
          </section>

          <section className="rounded-card border border-line bg-card">
            <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
              <h2 className="text-[14px] font-semibold">Trade history</h2>
              <HistoryLink />
            </div>
            {trades.data?.trades.some((t) => t.testTrader) ? (
              <p className="border-b border-line px-4 py-2.5 text-[12px] text-muted">
                Trades marked Test trader are Eldia&apos;s own swaps on testnet, so this market
                moves. They are real swaps in the pool, at its price.
              </p>
            ) : null}
            <Table
              head={["", "Price", NAME[market], "Value", "When"]}
              empty={trades.isLoading ? "Reading the pool" : "No trades in this pool yet"}
              rows={(trades.data?.trades ?? []).map((t, n) => ({
                // One transaction can swap in the same pool more than once.
                key: `${t.tx}-${n}`,
                href: explorerTx(t.tx),
                cells: [
                  <span key="s" className="flex items-center gap-1.5 font-medium">
                    <span className={t.side === "buy" ? "text-pos" : "text-neg"}>
                      {t.side === "buy" ? "Buy" : "Sell"}
                    </span>
                    <span className="text-muted">
                      {t.side === "buy" ? `USDC → ${NAME[market]}` : `${NAME[market]} → USDC`}
                    </span>
                    {t.testTrader ? (
                      <span className="rounded-[8px] bg-pill px-1.5 py-0.5 text-[11px] font-medium text-pill-ink">
                        Test trader
                      </span>
                    ) : null}
                  </span>,
                  t.priceUsd === null ? (
                    "…"
                  ) : (
                    <span key="p">
                      ${price(t.priceUsd)} <span className="text-muted">per {NAME[market]}</span>
                    </span>
                  ),
                  units(t.baseAmount, 2),
                  usd(t.valueUsd),
                  ago(t.at, clock),
                ],
              }))}
            />
          </section>
        </div>

        <div className="flex flex-col gap-4">
          {/* A new pair starts a new order: a finished one otherwise relabels its sale as the new pair's. */}
          <OrderPanel key={market} market={market} pools={pools.data?.pools} account={account} />
          <AccountCard market={market} account={account} />
        </div>
      </div>
    </div>
  );
}

function Figure({
  label,
  value,
  big,
  tone,
}: {
  label: string;
  value: string;
  big?: boolean;
  tone?: "pos" | "neg";
}) {
  return (
    <div className="min-w-0">
      <div className="text-[11.5px] text-muted">{label}</div>
      <div
        className={`tabular-nums font-semibold ${big ? "text-[18px]" : "text-[14px]"} ${
          tone === "pos" ? "text-pos" : tone === "neg" ? "text-neg" : "text-ink"
        }`}
      >
        {value}
      </div>
    </div>
  );
}

export function Table({
  head,
  rows,
  empty,
}: {
  head: string[];
  rows: { key: string; href?: string; cells: React.ReactNode[] }[];
  empty: string;
}) {
  if (rows.length === 0)
    return <p className="px-4 py-8 text-center text-[13px] text-muted">{empty}</p>;
  return (
    <div className="max-h-[420px] overflow-auto">
      <table className="w-full text-[13px]">
        <thead className="sticky top-0 bg-card">
          <tr className="text-left text-[12px] text-muted">
            {head.map((h, i) => (
              <th
                key={h}
                className={`whitespace-nowrap px-3 py-2 font-medium sm:px-4 ${i > 0 ? "text-right" : ""}`}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => (
            <tr key={r.key} className="tabular-nums">
              {r.cells.map((c, i) => (
                <td
                  // biome-ignore lint/suspicious/noArrayIndexKey: cells are positional.
                  key={i}
                  className={`whitespace-nowrap px-3 py-2 sm:px-4 ${i > 0 ? "text-right" : ""}`}
                >
                  {i === r.cells.length - 1 && r.href ? (
                    <a
                      href={r.href}
                      target="_blank"
                      rel="noreferrer"
                      className="text-muted hover:text-ink hover:underline"
                    >
                      {c}
                    </a>
                  ) : (
                    c
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Buy or sell the market's asset against USDC: an amount, the figures, a review, then the swap. */
function OrderPanel({
  market,
  pools,
  account,
}: {
  market: Market;
  pools: Parameters<typeof SwapFigures>[0]["pools"];
  account: ReturnType<typeof useCardAccount>["account"];
}) {
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [amount, setAmount] = useState("0");
  const [step, setStep] = useState<"form" | "review">("form");
  const [slippage, setSlippage] = useSlippage();
  const [tuning, setTuning] = useState(false);
  const key = useOwnerKey();
  const call = useSignedCall();
  const from = side === "buy" ? "usdc" : market;
  const to = side === "buy" ? market : "usdc";
  const held = heldUnits(account, from);
  const entered = parseUsdc(amount === "" || amount === "." ? "0" : amount) ?? 0n;
  const { quoted, loading } = useQuote(from, to, entered);
  const tooMuch = held !== null && entered > held;
  const verb = `${side === "buy" ? "Buy" : "Sell"} ${NAME[market]}`;

  const reset = (s: "buy" | "sell") => {
    call.reset();
    setStep("form");
    setAmount("0");
    setSide(s);
  };

  if (call.phase === "done") {
    return (
      <div className="flex flex-col">
        <div className="flex flex-col items-center py-8">
          <TransactionStatus
            status="confirmed"
            size="large"
            href={call.hash ? explorerTx(call.hash) : undefined}
          />
          <p className="mt-4 text-center text-[13px] text-muted">
            {side === "buy" ? "Bought" : "Sold"} {NAME[market]} for {formatUsdc(entered)}{" "}
            {NAME[from]}.
          </p>
        </div>
        <Button size="md" onClick={() => reset(side)}>
          New order
        </Button>
      </div>
    );
  }

  if (step === "review") {
    return (
      <div className="flex flex-col">
        <SwapReview
          title={`Review ${side}`}
          verb={side === "buy" ? "buy" : "sell"}
          from={from}
          to={to}
          amountIn={entered}
          slippageBps={slippage}
          pools={pools}
          phase={call.phase}
          error={
            call.phase === "failed" && call.error ? (
              <TransactionStatus status="failed" detail={call.error} className="mt-3" />
            ) : null
          }
          onBack={() => {
            call.reset();
            setStep("form");
          }}
          onConfirm={(q) => {
            if (!account || !key) return;
            void call.run(
              convertCall(
                account.address,
                from,
                to,
                entered,
                lessBps(q, slippage),
                Math.floor(Date.now() / 1000),
              ),
              account.address,
              OWNER_RULE,
              [key],
            );
          }}
        />
      </div>
    );
  }

  const typed = (
    <input
      aria-label={`Amount in ${NAME[from]}`}
      value={amount === "0" ? "" : amount}
      onChange={(e) => {
        if (call.phase === "failed") call.reset();
        setAmount(cleanAmount(e.target.value));
      }}
      placeholder="0"
      inputMode="decimal"
      autoComplete="off"
      className="w-full min-w-0 bg-transparent text-[34px] font-semibold leading-none tracking-[-.02em] tabular-nums text-ink outline-none placeholder:text-faint"
    />
  );
  const got = (
    <output
      aria-live="polite"
      className={`block text-[34px] font-semibold leading-none tracking-[-.02em] tabular-nums ${
        entered <= 0n || loading ? "text-faint" : "text-ink"
      }`}
    >
      {entered <= 0n ? "0.00" : quoted === null ? "…" : formatUsdc(quoted, 4)}
    </output>
  );
  const quick = (
    <div className="mt-3 grid grid-cols-4 gap-1">
      {(
        [
          ["25%", 0.25],
          ["50%", 0.5],
          ["75%", 0.75],
          ["Max", 1],
        ] as const
      ).map(([l, share]) => (
        <button
          key={l}
          type="button"
          onClick={() => setAmount(quickAmount(held ?? 0n, share, 7))}
          disabled={held === null}
          className="h-8 rounded-[8px] text-[12.5px] font-semibold text-ink hover:bg-card disabled:opacity-40"
        >
          {l}
        </button>
      ))}
    </div>
  );
  const balance = (
    <p className="mt-2 text-[12px] text-muted tabular-nums">
      {held === null ? "Reading balance…" : `${formatUsdc(held)} ${NAME[from]} in your account`}
    </p>
  );
  return (
    <section className="rounded-card border border-line bg-card p-3">
      <SideTabs side={side} market={market} onChange={reset} />

      {/* The market's asset on top, as Shield has it: bought, or sold. */}
      <div className="mt-3 rounded-card bg-pill px-5 pb-4 pt-4 text-center">
        <div className="text-[13px] font-medium text-muted">
          {side === "buy" ? "You are buying" : "You are selling"}
        </div>
        <div className="mt-2 flex items-baseline justify-center gap-2">
          <div className="max-w-[70%] [&_input]:w-auto [&_input]:min-w-[2ch] [&_input]:text-center [&_input]:[field-sizing:content] [&_output]:text-center">
            {side === "buy" ? got : typed}
          </div>
          <span className="text-[22px] font-semibold text-muted">{NAME[market]}</span>
        </div>
        {side === "sell" ? (
          <>
            {quick}
            {balance}
          </>
        ) : null}
      </div>
      <Seam icon="down" label={side === "buy" ? "Paid with" : "Paid out in"} />
      <div className="rounded-card bg-pill px-5 pb-4 pt-4">
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-2.5">
            <CoinBadge token="USDC" size={30} />
            <span>
              <span className="block text-[14px] font-semibold text-ink">USDC</span>
              <span className="block text-[12px] text-muted">
                {side === "buy" ? "You pay" : "You receive"}
              </span>
            </span>
          </span>
          <div className="max-w-[60%] text-right [&_input]:text-right [&_input]:text-[26px] [&_output]:text-[26px]">
            {side === "buy" ? typed : got}
          </div>
        </div>
        {side === "buy" ? (
          <>
            {quick}
            {balance}
          </>
        ) : null}
      </div>

      {tooMuch ? (
        <p className="mt-3 px-1 text-[12px] text-neg">
          That is more than the {NAME[from]} in your account.
        </p>
      ) : null}

      <div className="mt-3 px-1">
        <div className="flex items-center justify-between gap-3 py-2 text-[13px]">
          <span className="text-muted">Maximum price move</span>
          <button
            type="button"
            aria-expanded={tuning}
            onClick={() => setTuning((t) => !t)}
            className="flex items-center gap-1.5 font-semibold tabular-nums text-ink"
          >
            {pct(slippage)}
            <svg
              aria-hidden="true"
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M16 4v4M10 10v4M18 16v4" />
            </svg>
          </button>
        </div>
        {tuning ? (
          <div className="pb-3">
            <SlippagePicker bps={slippage} onChange={setSlippage} />
          </div>
        ) : null}
        <div className="border-t border-line pt-1">
          <SwapFigures
            from={from}
            to={to}
            amountIn={entered}
            quoted={loading ? null : quoted}
            slippageBps={slippage}
            pools={pools}
          />
        </div>
      </div>

      <div className="mt-3">
        <Button
          disabled={!account || !key || entered <= 0n || tooMuch || quoted === null}
          onClick={() => setStep("review")}
        >
          {entered > 0n ? `${verb} for ${formatUsdc(entered)} ${NAME[from]}` : verb}
        </Button>
      </div>
      <p className="mt-3 px-1 text-[12px] text-muted">
        Only you can trade from the account. A card cannot.
      </p>
    </section>
  );
}

/** Buy or sell, each in its own colour when chosen, as Shield marks them. */
/** Which price the chart draws: the pool's, which a trade pays, or the market's, from Reflector. */
function SourceTabs({
  source,
  onChange,
}: {
  source: "pool" | "market";
  onChange: (s: "pool" | "market") => void;
}) {
  return (
    <div
      className="mb-3 inline-flex gap-0.5 rounded-[8px] bg-pill p-0.5"
      role="tablist"
      aria-label="Price"
    >
      {(
        [
          ["pool", "Pool price"],
          ["market", "Market price"],
        ] as const
      ).map(([s, label]) => (
        <button
          key={s}
          type="button"
          role="tab"
          aria-selected={source === s}
          onClick={() => onChange(s)}
          className={`h-7 rounded-[8px] px-3 text-[12px] font-semibold transition-colors ${
            source === s ? "bg-card text-ink" : "text-muted hover:text-ink"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function SideTabs({
  side,
  market,
  onChange,
}: {
  side: "buy" | "sell";
  market: Market;
  onChange: (s: "buy" | "sell") => void;
}) {
  return (
    <div
      className="grid grid-cols-2 gap-1 rounded-[8px] border border-line p-1"
      role="tablist"
      aria-label="Buy or sell"
    >
      {(["buy", "sell"] as const).map((s) => (
        <button
          key={s}
          type="button"
          role="tab"
          aria-selected={side === s}
          onClick={() => onChange(s)}
          className={`h-10 rounded-[8px] text-[14px] font-semibold transition-colors ${
            side === s
              ? s === "buy"
                ? "bg-pos/12 text-pos"
                : "bg-neg/12 text-neg"
              : "text-muted hover:text-ink"
          }`}
        >
          {s === "buy" ? "Buy" : "Sell"} {NAME[market]}
        </button>
      ))}
    </div>
  );
}

/** The two assets of this market in the account, under the order panel. */
function AccountCard({
  market,
  account,
}: {
  market: Market;
  account: ReturnType<typeof useCardAccount>["account"];
}) {
  const rows = (["usdc", market] as const).map((a) => ({ a, held: heldUnits(account, a) }));
  return (
    <section className="rounded-card border border-line bg-card">
      <h2 className="px-4 pb-2 pt-3.5 text-[14px] font-semibold">Account</h2>
      <table className="w-full text-[13px]">
        <thead>
          <tr className="text-[12px] text-muted">
            <th className="px-4 py-1.5 text-left font-medium">Asset</th>
            <th className="px-4 py-1.5 text-right font-medium">Balance</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line border-t border-line">
          {rows.map(({ a, held }) => (
            <tr key={a}>
              <td className="px-4 py-2.5">
                <span className="flex items-center gap-2 font-medium">
                  <CoinBadge token={NAME[a]} size={20} />
                  {NAME[a]}
                </span>
              </td>
              <td className="px-4 py-2.5 text-right tabular-nums">
                {held === null ? "…" : `${formatUsdc(held, 4)} ${NAME[a]}`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/**
 * The market, as Shield's pair button: both coins, the pair, its fee, and a list to switch to the
 * others, each with its price. An asset priced in another (EURC in XLM) goes through that one, and
 * says so.
 */
function PairPicker({
  market,
  onChange,
  prices,
}: {
  market: Market;
  onChange: (m: Market) => void;
  prices?: Prices;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  const fee = (m: Market) => {
    const { quote } = marketPool(m);
    return quote === "usdc" ? "0.30% fee" : `Through ${NAME[quote]}, 0.30% a pool`;
  };
  const coins = (m: Market) => (
    <span className="flex shrink-0">
      <CoinBadge token={NAME[m]} size={30} />
      <span className="-ml-2.5 rounded-full ring-2 ring-card">
        <CoinBadge token="USDC" size={30} />
      </span>
    </span>
  );
  return (
    <div ref={wrap} className="relative">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-3 rounded-[8px] px-1.5 py-1 hover:bg-pill"
      >
        {coins(market)}
        <span className="text-left">
          <span className="block text-[17px] font-semibold leading-tight">{NAME[market]}/USD</span>
          <span className="block text-[12px] text-muted">{fee(market)}</span>
        </span>
        <svg
          aria-hidden="true"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          className={`text-muted transition-transform ${open ? "rotate-180" : ""}`}
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open ? (
        <div className="absolute left-0 top-[calc(100%+8px)] z-40 w-[300px] rounded-card border border-line bg-card p-1.5">
          <div className="px-2.5 pb-1.5 pt-1 text-[12px] text-muted">Switch pair</div>
          <ul aria-label="Pair" className="max-h-[360px] overflow-y-auto">
            {MARKETS.map((m) => (
              <li key={m}>
                <button
                  type="button"
                  aria-current={m === market ? "true" : undefined}
                  onClick={() => {
                    onChange(m);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center gap-3 rounded-[8px] px-2.5 py-2 text-left ${
                    m === market ? "bg-pill" : "hover:bg-pill"
                  }`}
                >
                  {coins(m)}
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-semibold">{NAME[m]}/USD</span>
                    <span className="block text-[12px] text-muted">{fee(m)}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-[13px] font-medium tabular-nums">
                      {prices?.[m] == null ? "…" : `$${price(prices[m] as string)}`}
                    </span>
                    {m === market ? (
                      <span className="block text-[11.5px] text-muted">Active</span>
                    ) : null}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/**
 * The market's price from Reflector's oracle beside the pool's, and how far apart they are. A
 * testnet pool is priced by whoever traded it last and nobody trades it back, so this is how a
 * reader learns the pool's price is not the world's. The wording is Lana's.
 */
function MarketRate({ pool, reference }: { pool: string | null; reference?: string | null }) {
  const off = offMarketBps(pool, reference);
  if (reference == null || off === null) return null;
  const far = off > 500n || off < -500n;
  const way = off > 0n ? "above" : "below";
  return (
    <p
      className={`rounded-card border px-4 py-2.5 text-[12.5px] ${
        far ? "border-warn/30 bg-warn-soft text-warn" : "border-line bg-card text-muted"
      }`}
    >
      Market price ${price(reference)}, from the Reflector oracle.{" "}
      {off === 0n
        ? "This pool trades at it."
        : `This testnet pool is ${pct(off < 0n ? -off : off)} ${way} it${
            far ? ", because nobody on testnet trades it back to the market" : ""
          }. A trade here pays the pool's price.`}
    </p>
  );
}
