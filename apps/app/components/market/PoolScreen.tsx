"use client";
import type { PoolId, SwapAsset } from "@eldia/stellar";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { useCardAccount } from "../../hooks/useCardAccount";
import { explorerTx } from "../../lib/eldia/api";
import {
  changeBps,
  dollarsOf,
  fetchAccountMarket,
  fetchPoolActivity,
  fetchPoolSeries,
  NAME,
  ONE,
  POOL_NAME,
  POOL_QUOTE,
  type PoolRow,
  type Prices,
  pct,
  price,
  type Range,
  TWAP_WINDOWS,
  type TwapWindow,
  units,
  usd,
  yearlyFees,
} from "../../lib/eldia/market";
import { CoinBadge } from "../ui/CoinBadge";
import { DepthChart } from "./DepthChart";
import { HistoryLink } from "./HistoryLink";
import { type ChartKind, MarketChart } from "./MarketChart";
import { PairBadge } from "./PoolsScreen";
import { PositionForm, shareAfter } from "./PositionForm";
import { usePools } from "./SwapParts";
import { Table } from "./TradeScreen";

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

/** The pool's assets in the order of its name (USDC / XLM, XLM / EURC), as indexes into its own. */
const NAME_ORDER: Record<PoolId, [0 | 1, 0 | 1]> = { "usdc-xlm": [0, 1], "xlm-eurc": [1, 0] };
const FALLBACK_ASSETS: Record<PoolId, [SwapAsset, SwapAsset]> = {
  "usdc-xlm": ["usdc", "xlm"],
  "xlm-eurc": ["eurc", "xlm"],
};

/**
 * One pool, laid out as Shield lays out its pools: a bar with the pair and its figures, the chart
 * with the price over the range, what the pool holds of each asset, then who traded and added,
 * with the form and the pool's details beside it.
 *
 * Soroswap has one range, the whole price curve, so there is no range to choose and nothing to
 * collect: the pool's fee stays in the pool and is part of what a share withdraws.
 */
export function PoolScreen({ id }: { id: PoolId }) {
  const pools = usePools();
  const { account } = useCardAccount();
  const [kind, setKind] = useState<ChartKind | "depth">("price");
  const [range, setRange] = useState<Range>("7d");
  const series = useQuery({
    queryKey: ["eldia", "market", "series", id, range],
    queryFn: () => fetchPoolSeries(id, range),
    refetchInterval: 30_000,
  });
  const mine = useQuery({
    queryKey: ["eldia", "market", "account", account?.address ?? null],
    queryFn: () => fetchAccountMarket(account?.address as string),
    enabled: Boolean(account?.address),
    refetchInterval: 30_000,
  });
  const pool = pools.data?.pools.find((p) => p.id === id);
  const prices = pools.data?.prices;
  const position = mine.data?.positions.find((p) => p.pool === id);
  const { base, quote } = POOL_QUOTE[id];
  const quoteFmt = (v: bigint) => `${price(v)} ${NAME[quote]}`;

  // The price over the range shown: from the first candle's open to the last close.
  const pts = series.data?.points ?? [];
  const first = pts[0];
  const last = pts[pts.length - 1];
  const change = first && last ? changeBps(BigInt(first.open), BigInt(last.close)) : null;
  const now = pool?.price ? BigInt(pool.price) : null;
  const nowUsd =
    now !== null && prices?.[quote] ? (now * BigInt(prices[quote] as string)) / ONE : null;

  return (
    <div className="flex flex-col gap-4">
      <Link href="/pools" className="w-fit text-[13px] text-muted hover:text-ink">
        <span aria-hidden>←</span> All pools
      </Link>

      <section className="grid rounded-card border border-line bg-card lg:grid-cols-[minmax(0,1.4fr)_repeat(4,minmax(0,1fr))]">
        <div className="flex items-center gap-3 border-b border-line px-4 py-4 lg:border-b-0 lg:border-r">
          <PairBadge pool={id} size={30} />
          <div className="min-w-0">
            <h1 className="text-[20px] font-semibold leading-tight">{POOL_NAME[id]}</h1>
            <div className="mt-1 flex flex-wrap gap-1.5 text-[11.5px] font-medium">
              <span className="rounded-[8px] border border-line px-1.5 py-0.5">
                {pool ? pct(BigInt(pool.feeBps)) : "0.30%"}
              </span>
              <span className="rounded-[8px] border border-line px-1.5 py-0.5 text-muted">
                Soroswap, testnet
              </span>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 lg:contents">
          {(
            [
              ["Held", pool ? usd(pool.tvlUsd) : "…"],
              ["Yearly fees", pool ? yearlyFees(pool) : "…"],
              ["24h volume", pool ? usd(pool.volume24hUsd) : "…"],
              ["24h fees", pool?.fees24hUsd !== undefined ? usd(pool.fees24hUsd) : "…"],
            ] as const
          ).map(([l, v], i) => (
            <div
              key={l}
              className={`px-4 py-4 ${i % 2 === 0 ? "border-r border-line" : ""} ${
                i < 2 ? "border-b border-line lg:border-b-0" : ""
              } lg:border-r lg:last:border-r-0`}
            >
              <div className="text-[12px] text-muted">{l}</div>
              <div
                className={`mt-1 text-[20px] font-semibold tabular-nums ${
                  l === "Yearly fees" && pool?.aprBps && yearlyFees(pool).endsWith("%")
                    ? "text-pos"
                    : ""
                }`}
              >
                {v}
              </div>
            </div>
          ))}
        </div>
      </section>

      {id === "xlm-eurc" ? (
        <p className="rounded-card border border-warn/30 bg-warn-soft px-4 py-2.5 text-[12.5px] text-warn">
          A small testnet pool that anyone can trade. Its EURC price is often far from a euro, and
          what a share is worth moves with it.
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[auto_1fr] lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <section className="rounded-card border border-line bg-card p-4">
            <div className="mb-3 flex gap-1" role="tablist" aria-label="Chart">
              {(
                [
                  ["price", "Price"],
                  ["volume", "Volume"],
                  ["liquidity", "Held"],
                  ["depth", "Depth"],
                ] as const
              ).map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={kind === k}
                  onClick={() => setKind(k)}
                  className={`h-8 rounded-[8px] px-3 text-[13px] font-semibold ${
                    kind === k ? "bg-pill text-ink" : "text-muted hover:text-ink"
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
            <p className="mb-3 text-[18px] font-semibold tabular-nums">
              1 {NAME[base]} = {now === null ? "…" : quoteFmt(now)}
              {quote !== "usdc" && nowUsd !== null ? (
                <span className="ml-1.5 text-muted">(${price(nowUsd)})</span>
              ) : null}
              {change !== null ? (
                <span className={`ml-2 text-[14px] ${change < 0n ? "text-neg" : "text-pos"}`}>
                  {change >= 0n ? "+" : ""}
                  {pct(change)}
                </span>
              ) : null}
            </p>
            {kind === "depth" ? (
              <DepthChart id={id} pool={pool} prices={prices} />
            ) : (
              <MarketChart
                points={series.data?.points}
                kind={kind}
                range={range}
                onRange={setRange}
                format={kind === "price" ? quoteFmt : (v) => usd(v, true)}
                loading={series.isLoading}
                label={
                  kind === "price"
                    ? `${NAME[base]} price in ${NAME[quote]}`
                    : kind === "volume"
                      ? "Volume in dollars"
                      : "Held in the pool, in dollars"
                }
              />
            )}
          </section>

          <Holdings id={id} pool={pool} prices={prices} />
        </div>

        <div className="flex flex-col gap-4 lg:row-span-2">
          <PositionForm
            id={id}
            pool={pool}
            account={account}
            shares={BigInt(position?.shares ?? "0")}
          />
          <PoolDetails id={id} pool={pool} />
        </div>
        <div className="min-w-0 lg:col-start-1">
          <ActivityTabs
            id={id}
            pool={pool}
            position={position}
            account={account?.address ?? null}
          />
        </div>
      </div>
    </div>
  );
}

/** What the pool holds of each asset, in dollars and as a share of the whole. */
function Holdings({
  id,
  pool,
  prices,
}: {
  id: PoolId;
  pool: PoolRow | undefined;
  prices: Prices | undefined;
}) {
  const assets = pool?.assets ?? FALLBACK_ASSETS[id];
  const values = assets.map((a, i) =>
    pool && prices ? dollarsOf(a, BigInt(pool.reserves[i] ?? "0"), prices) : null,
  );
  const total = values.every((v) => v !== null) ? values.reduce((s, v) => s + (v ?? 0n), 0n) : null;
  return (
    <section className="grid grid-cols-2 rounded-card border border-line bg-card" aria-label="Held">
      {NAME_ORDER[id].map((i, k) => {
        const a = assets[i];
        const v = values[i] ?? null;
        return (
          <div key={a} className={`px-4 py-4 ${k === 0 ? "border-r border-line" : ""}`}>
            <div className="flex items-center gap-2 text-[13px] font-medium text-muted">
              <CoinBadge token={NAME[a]} size={20} />
              {NAME[a]}
            </div>
            <div className="mt-2 truncate text-[22px] font-semibold tabular-nums">
              {pool ? units(pool.reserves[i] ?? "0", 4) : "…"}
            </div>
            <div className="mt-0.5 text-[12.5px] text-muted tabular-nums">
              {usd(v)}
              {total && total > 0n && v !== null ? ` · ${pct((v * 10_000n) / total)}` : ""}
            </div>
          </div>
        );
      })}
    </section>
  );
}

/** The pool's own record: its average price over a window, its last trade, its swaps and fees. */
function PoolDetails({ id, pool }: { id: PoolId; pool: PoolRow | undefined }) {
  const [win, setWin] = useState<TwapWindow>("24h");
  const { base, quote } = POOL_QUOTE[id];
  const assets = pool?.assets ?? FALLBACK_ASSETS[id];
  const avg = pool?.twaps?.[win] ?? (win === "24h" ? (pool?.twap24h ?? null) : null);
  const last = pool?.lastTrade;
  return (
    <section className="rounded-card border border-line bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[14px] font-semibold">Pool details</h2>
        <fieldset className="m-0 flex gap-0.5 border-0 p-0">
          <legend className="sr-only">Average over</legend>
          {TWAP_WINDOWS.map((w) => (
            <button
              key={w}
              type="button"
              aria-pressed={w === win}
              onClick={() => setWin(w)}
              className={`h-7 rounded-[8px] px-2 text-[12px] font-semibold ${
                w === win ? "bg-ink text-white" : "text-muted hover:bg-pill hover:text-ink"
              }`}
            >
              {w}
            </button>
          ))}
        </fieldset>
      </div>
      <dl className="mt-3 divide-y divide-line text-[13px]">
        <div className="flex items-start justify-between gap-3 py-2">
          <dt className="text-muted">Average price, {win}</dt>
          <dd className="text-right font-semibold tabular-nums">
            {avg ? price(avg) : pool ? "Nothing yet" : "…"}
            <span className="block text-[11.5px] font-normal text-muted">
              {NAME[quote]} per {NAME[base]}
            </span>
          </dd>
        </div>
        <div className="flex justify-between gap-3 py-2">
          <dt className="text-muted">Last trade</dt>
          <dd className="text-right tabular-nums">
            {last ? (
              <a
                href={explorerTx(last.tx)}
                target="_blank"
                rel="noreferrer"
                className="hover:underline"
              >
                {when(last.at)}
              </a>
            ) : pool ? (
              "None yet"
            ) : (
              "…"
            )}
          </dd>
        </div>
        <div className="flex justify-between gap-3 py-2">
          <dt className="text-muted">Swaps</dt>
          <dd className="text-right tabular-nums">
            {pool ? `${(pool.swapsAll ?? pool.swaps7d).toLocaleString("en-GB")} read` : "…"}
            <span className="block text-[11.5px] text-muted">
              {pool ? `${pool.swaps7d.toLocaleString("en-GB")} in 7 days` : ""}
            </span>
          </dd>
        </div>
        <div className="flex items-start justify-between gap-3 py-2">
          <dt className="text-muted">LP fees, 7 days</dt>
          <dd className="text-right tabular-nums">
            {pool?.lpFees7d
              ? NAME_ORDER[id].map((i) => (
                  <span key={i} className="block">
                    {units(pool.lpFees7d?.[i] ?? "0", 4)} {NAME[assets[i]]}
                  </span>
                ))
              : pool
                ? usd(pool.fees7dUsd)
                : "…"}
          </dd>
        </div>
        <div className="flex justify-between gap-3 py-2">
          <dt className="text-muted">Pool fee</dt>
          <dd className="text-right">0.30% of every swap, kept in the pool</dd>
        </div>
      </dl>
    </section>
  );
}

type ActivityTab = "pool" | "position";

/** The pool's latest activity by anyone, the account's position, and its own adds and withdrawals. */
function ActivityTabs({
  id,
  pool,
  position,
  account,
}: {
  id: PoolId;
  pool: PoolRow | undefined;
  position:
    | { shares: string; totalSupply: string; amounts: [string, string]; valueUsd: string | null }
    | undefined;
  account: string | null;
}) {
  const [tab, setTab] = useState<ActivityTab>("pool");
  const activity = useQuery({
    queryKey: ["eldia", "market", "activity", id],
    queryFn: () => fetchPoolActivity(id, 50),
    refetchInterval: 30_000,
  });
  const assets = pool?.assets ?? FALLBACK_ASSETS[id];
  const [i0, i1] = NAME_ORDER[id];
  const kindLabel = {
    buy: `Bought ${NAME[POOL_QUOTE[id].base]}`,
    sell: `Sold ${NAME[POOL_QUOTE[id].base]}`,
    add: "Added",
    withdraw: "Withdrew",
  } as const;
  return (
    <section className="rounded-card border border-line bg-card">
      <div className="flex items-center gap-1 border-b border-line px-3 pt-2">
        <div className="flex gap-1" role="tablist" aria-label="Activity">
          {(
            [
              ["pool", "Recent activity"],
              ["position", "Your position"],
            ] as const
          ).map(([k, l]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={`-mb-px h-10 border-b-2 px-3 text-[13px] font-semibold ${
                tab === k ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink"
              }`}
            >
              {l}
            </button>
          ))}
        </div>
        <HistoryLink className="ml-auto hidden pb-2 sm:block" />
      </div>
      {tab === "pool" ? (
        <Table
          head={["", NAME[assets[i0]], NAME[assets[i1]], "Value", "When"]}
          empty={activity.isLoading ? "Reading the pool" : "Nothing in this pool yet"}
          rows={(activity.data?.activity ?? []).map((a) => ({
            key: `${a.tx}-${a.kind}`,
            href: explorerTx(a.tx),
            cells: [
              <span
                key="k"
                className={a.kind === "buy" || a.kind === "add" ? "text-pos" : "text-neg"}
              >
                {kindLabel[a.kind]}
                {a.to === account ? <span className="ml-1.5 text-muted">(you)</span> : null}
              </span>,
              units(a.amounts[i0], 4),
              units(a.amounts[i1], 4),
              usd(a.valueUsd),
              when(a.at),
            ],
          }))}
        />
      ) : (
        <PositionBody pool={pool} position={position} order={NAME_ORDER[id]} />
      )}
    </section>
  );
}

function PositionBody({
  pool,
  position,
  order,
}: {
  pool: PoolRow | undefined;
  position:
    | { shares: string; totalSupply: string; amounts: [string, string]; valueUsd: string | null }
    | undefined;
  order: [0 | 1, 0 | 1];
}) {
  const shares = BigInt(position?.shares ?? "0");
  const supply = BigInt(position?.totalSupply ?? "0");
  if (!position)
    return <p className="px-4 py-8 text-center text-[13px] text-muted">Reading the account</p>;
  if (shares === 0n)
    return (
      <p className="px-4 py-8 text-center text-[13px] text-muted">
        No share in this pool yet. Add both assets at the pool&apos;s price with the form.
      </p>
    );
  return (
    <div className="px-4 py-3">
      <dl className="grid grid-cols-2 gap-3 text-[13px] sm:grid-cols-4">
        <div>
          <dt className="text-muted">Worth</dt>
          <dd className="mt-0.5 text-[16px] font-semibold tabular-nums">
            {usd(position.valueUsd)}
          </dd>
        </div>
        {order.map((i) => (
          <div key={i}>
            <dt className="text-muted">{pool ? NAME[pool.assets[i]] : "…"}</dt>
            <dd className="mt-0.5 text-[16px] font-semibold tabular-nums">
              {units(position.amounts[i] ?? "0", 4)}
            </dd>
          </div>
        ))}
        <div>
          <dt className="text-muted">Share of the pool</dt>
          <dd className="mt-0.5 text-[16px] font-semibold tabular-nums">
            {shareAfter(shares, supply)}
          </dd>
        </div>
      </dl>
      <p className="mt-3 text-[12px] text-muted">
        The pool&apos;s fees stay in the pool, so they are already in what this share withdraws.
      </p>
    </div>
  );
}
