"use client";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useCardAccount } from "../../hooks/useCardAccount";
import {
  fetchAccountMarket,
  NAME,
  POOL_ASSETS,
  POOL_NAME,
  POOL_NAME_ORDER,
  type PoolRow,
  pct,
  SMALL_POOL_USD,
  usd,
  yearlyFees,
} from "../../lib/eldia/market";
import { CoinBadge } from "../ui/CoinBadge";
import { usePools } from "./SwapParts";

type SortKey = "tvl" | "apr" | "volume24h" | "volume7d" | "fees7d";
const SORTS: [SortKey, string][] = [
  ["tvl", "Held"],
  ["apr", "Yearly fees"],
  ["volume24h", "24h volume"],
  ["volume7d", "7d volume"],
  ["fees7d", "7d fees"],
];
const sortValue = (p: PoolRow, k: SortKey) =>
  BigInt(
    k === "tvl"
      ? p.tvlUsd
      : k === "apr"
        ? BigInt(p.tvlUsd) < SMALL_POOL_USD
          ? "-2"
          : (p.aprBps ?? "-1")
        : k === "volume24h"
          ? p.volume24hUsd
          : k === "volume7d"
            ? p.volume7dUsd
            : p.fees7dUsd,
  );

/** Two coin badges overlapped: a pool's pair. */
export function PairBadge({ pool, size = 22 }: { pool: PoolRow["id"]; size?: number }) {
  const [i, j] = POOL_NAME_ORDER[pool];
  const a = POOL_ASSETS[pool][i];
  const b = POOL_ASSETS[pool][j];
  return (
    <span className="flex shrink-0 items-center">
      <CoinBadge token={NAME[a]} size={size} />
      <span className="-ml-2 rounded-full ring-2 ring-card">
        <CoinBadge token={NAME[b]} size={size} />
      </span>
    </span>
  );
}

/**
 * The pools Eldia trades through: what they hold together, a week of volume and fees, and a table
 * of the two with search and sort. A row opens the pool. The yearly figure is the last week's fees,
 * a year at that pace, over what the pool holds: what has been, not a promise.
 */
export function PoolsScreen() {
  const pools = usePools();
  const { account } = useCardAccount();
  const mine = useQuery({
    queryKey: ["eldia", "market", "account", account?.address ?? null],
    queryFn: () => fetchAccountMarket(account?.address as string),
    enabled: Boolean(account?.address),
    refetchInterval: 30_000,
  });
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<SortKey>("tvl");

  const rows = useMemo(() => {
    const list = (pools.data?.pools ?? []).filter((p) =>
      POOL_NAME[p.id]
        .toLowerCase()
        .replace(/\s/g, "")
        .includes(q.toLowerCase().replace(/[\s/]/g, "")),
    );
    return list.sort((a, b) => {
      const d = sortValue(b, sort) - sortValue(a, sort);
      return d > 0n ? 1 : d < 0n ? -1 : 0;
    });
  }, [pools.data, q, sort]);
  const t = pools.data?.totals;
  const held = (mine.data?.positions ?? []).filter((p) => BigInt(p.shares) > 0n);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Held in the pools" value={t ? usd(t.tvlUsd, true) : "…"} />
        <Tile label="24h volume" value={t ? usd(t.volume24hUsd, true) : "…"} />
        <Tile label="7d volume" value={t ? usd(t.volume7dUsd, true) : "…"} />
        <Tile label="7d fees" value={t ? usd(t.fees7dUsd, true) : "…"} />
      </div>

      {held.length ? (
        <section className="rounded-card border border-line bg-card">
          <h2 className="border-b border-line px-4 py-3 text-[14px] font-semibold">
            Your positions
          </h2>
          <ul className="divide-y divide-line">
            {held.map((p) => (
              <li key={p.pool}>
                <Link
                  href={`/pools/${p.pool}`}
                  className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-pill/60"
                >
                  <span className="flex items-center gap-2.5 text-[14px] font-semibold">
                    <PairBadge pool={p.pool} />
                    {POOL_NAME[p.pool]}
                  </span>
                  <span className="text-[14px] font-semibold tabular-nums">{usd(p.valueUsd)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="rounded-card border border-line bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <h2 className="text-[14px] font-semibold">Pools</h2>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              aria-label="Search pools"
              placeholder="Search pools"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="h-9 w-44 rounded-[8px] border border-line bg-card px-3 text-[13px] outline-none placeholder:text-faint focus:border-ink/40"
            />
            <label className="flex h-9 items-center gap-1.5 rounded-[8px] border border-line px-2 text-[13px]">
              <span className="text-muted">Sort</span>
              <select
                aria-label="Sort pools by"
                value={sort}
                onChange={(e) => setSort(e.target.value as SortKey)}
                className="bg-transparent font-semibold outline-none"
              >
                {SORTS.map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
        {rows.length === 0 ? (
          <p className="px-4 py-8 text-center text-[13px] text-muted">
            {pools.isLoading
              ? "Reading the pools"
              : pools.error
                ? "The pools could not be read"
                : "No pool matches"}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-[13px]">
              <thead>
                <tr className="text-left text-[12px] text-muted">
                  <th className="px-4 py-2 font-medium">Pool</th>
                  <th className="px-4 py-2 text-right font-medium">Held</th>
                  <th className="px-4 py-2 text-right font-medium">Yearly fees</th>
                  <th className="px-4 py-2 text-right font-medium">24h volume</th>
                  <th className="px-4 py-2 text-right font-medium">7d volume</th>
                  <th className="px-4 py-2 text-right font-medium">7d fees</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((p) => (
                  <tr key={p.id} className="tabular-nums hover:bg-pill/60">
                    <td className="px-4 py-3">
                      <Link href={`/pools/${p.id}`} className="flex items-center gap-2.5">
                        <PairBadge pool={p.id} />
                        <span>
                          <span className="block text-[14px] font-semibold">{POOL_NAME[p.id]}</span>
                          <span className="block text-[12px] text-muted">
                            {pct(BigInt(p.feeBps))} fee
                          </span>
                        </span>
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-right">{usd(p.tvlUsd, true)}</td>
                    <td className="px-4 py-3 text-right">{yearlyFees(p)}</td>
                    <td className="px-4 py-3 text-right">{usd(p.volume24hUsd, true)}</td>
                    <td className="px-4 py-3 text-right">{usd(p.volume7dUsd, true)}</td>
                    <td className="px-4 py-3 text-right">{usd(p.fees7dUsd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="border-t border-line px-4 py-2.5 text-[12px] text-muted">
          Soroswap pools on Stellar testnet, valued in dollars by their own prices. Yearly fees is
          the last seven days of fees at that pace for a year, over what the pool holds. It is what
          has been, not a promise, and a pool holding under $50,000 shows none.
        </p>
      </section>
    </div>
  );
}

export function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-card border border-line bg-card px-4 py-3">
      <div className="text-[12px] text-muted">{label}</div>
      <div className="mt-1 text-[20px] font-semibold tabular-nums">{value}</div>
      {hint ? <div className="mt-0.5 text-[11.5px] text-muted">{hint}</div> : null}
    </div>
  );
}
