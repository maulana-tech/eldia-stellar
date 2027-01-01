"use client";
import type { SwapAsset } from "@eldia/stellar";
import { SWAP_ASSETS } from "@eldia/stellar";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useCardAccount } from "../../hooks/useCardAccount";
import { explorerTx } from "../../lib/eldia/api";
import {
  dollarsOf,
  fetchAccountMarket,
  heldUnits,
  holdingPrices,
  NAME,
  ONE,
  POOL_ASSETS,
  POOL_NAME,
  pct,
  price,
  toCsv,
  units,
  usd,
} from "../../lib/eldia/market";
import { PaymentsHistory } from "../activity/PaymentsHistory";
import { CoinBadge } from "../ui/CoinBadge";
import { PairBadge, Tile } from "./PoolsScreen";
import { usePools } from "./SwapParts";
import { Table } from "./TradeScreen";

type Filter = "all" | "swaps" | "pools";

/** One line of the account's history: a swap (Swap, or a buy or sell on Trade) or a pool move. */
type Row = {
  key: string;
  tx: string;
  at: string;
  kind: "swap" | "add" | "withdraw";
  what: string;
  paid: string;
  got: string;
  /** The same, to the last base unit, for the CSV. */
  paidFull: string;
  gotFull: string;
  price: string;
  where: string;
  valueUsd: string | null;
};

/** Every base unit, without grouping: for a file, not a screen. */
const full = (v: string) => units(v, 7).replace(/,/g, "");

const POOL_ASSETS_FALLBACK = POOL_ASSETS;

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

/**
 * What the account holds, in dollars at the pools' prices: each asset, the money on cards with a
 * balance of their own, and each pool share, then the account's whole history, in two tabs.
 * Payments is what the cards paid and money in and out (Home's Activity drawer, moved here, Lana's
 * choice). Swaps and pools is one list: every swap (from Swap, and every buy and sell on Trade) and every deposit into a pool
 * or withdrawal from one. Trade, Swap and the pools keep no list of their own and point here. It
 * comes from the pools' own events, so a swap made outside Eldia that paid this account is in it.
 */
export function PortfolioScreen() {
  const { account } = useCardAccount();
  const pools = usePools();
  const market = useQuery({
    queryKey: ["eldia", "market", "account", account?.address ?? null],
    queryFn: () => fetchAccountMarket(account?.address as string),
    enabled: Boolean(account?.address),
    refetchInterval: 30_000,
  });
  const [filter, setFilter] = useState<Filter>("all");
  const asked = useSearchParams().get("history");
  const [view, setView] = useState<"payments" | "markets">(
    asked === "markets" ? "markets" : "payments",
  );
  const poolPrices = market.data?.prices ?? pools.data?.prices;
  const held = poolPrices ? holdingPrices(poolPrices, pools.data?.reference) : null;
  const prices = held?.prices;
  const eurcAtMarket = held?.atMarket.includes("eurc") ?? false;

  const assets = SWAP_ASSETS.map((a) => {
    const amount = heldUnits(account, a);
    return {
      asset: a,
      amount,
      value: amount !== null && prices ? dollarsOf(a, amount, prices) : null,
    };
  });
  const pocketUsdc = (account?.pockets ?? []).reduce((s, p) => s + BigInt(p.balance.units), 0n);
  const positions = (market.data?.positions ?? []).filter((p) => BigInt(p.shares) > 0n);
  const inPools = positions.reduce((s, p) => s + BigInt(p.valueUsd ?? "0"), 0n);
  const inAccount = assets.every((a) => a.value !== null)
    ? assets.reduce((s, a) => s + (a.value ?? 0n), 0n)
    : null;
  const total = inAccount !== null && market.data ? inAccount + pocketUsdc + inPools : null;

  const history = useMemo<Row[]>(() => {
    const swaps: Row[] = (market.data?.trades ?? []).map((t) => ({
      key: `s-${t.tx}`,
      tx: t.tx,
      at: t.at,
      kind: "swap",
      what: `${NAME[t.from]} to ${NAME[t.to]}`,
      paid: `${units(t.amountIn, 4)} ${NAME[t.from]}`,
      got: `${units(t.amountOut, 4)} ${NAME[t.to]}`,
      paidFull: `${full(t.amountIn)} ${NAME[t.from]}`,
      gotFull: `${full(t.amountOut)} ${NAME[t.to]}`,
      price:
        BigInt(t.amountIn) > 0n
          ? `${price((BigInt(t.amountOut) * ONE) / BigInt(t.amountIn))} ${NAME[t.to]}`
          : "",
      where: t.hops > 1 ? "Through XLM" : "Direct",
      valueUsd: t.valueUsd,
    }));
    const moves: Row[] = (market.data?.liquidity ?? []).map((m) => {
      const assets =
        pools.data?.pools.find((p) => p.id === m.pool)?.assets ?? POOL_ASSETS_FALLBACK[m.pool];
      const both = `${units(m.amounts[0], 2)} ${NAME[assets[0]]} + ${units(m.amounts[1], 2)} ${NAME[assets[1]]}`;
      const share = "Pool share";
      const bothFull = `${full(m.amounts[0])} ${NAME[assets[0]]} + ${full(m.amounts[1])} ${NAME[assets[1]]}`;
      const shareFull = `${full(m.shares)} shares of ${POOL_NAME[m.pool]}`;
      return {
        key: `l-${m.tx}`,
        tx: m.tx,
        at: m.at,
        kind: m.kind === "deposit" ? "add" : "withdraw",
        what: m.kind === "deposit" ? "Added" : "Withdrew",
        paid: m.kind === "deposit" ? both : share,
        got: m.kind === "deposit" ? share : both,
        paidFull: m.kind === "deposit" ? bothFull : shareFull,
        gotFull: m.kind === "deposit" ? shareFull : bothFull,
        price: "",
        where: POOL_NAME[m.pool],
        valueUsd: null,
      };
    });
    return [...swaps, ...moves]
      .filter((r) =>
        filter === "all" ? true : filter === "swaps" ? r.kind === "swap" : r.kind !== "swap",
      )
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  }, [market.data, pools.data, filter]);

  const exportCsv = () => {
    const rows: (string | number)[][] = [
      ["time", "type", "paid", "got", "price", "route_or_pool", "value_usd", "transaction"],
      ...history.map((r) => [
        r.at,
        r.kind === "swap" ? "swap" : r.kind === "add" ? "pool deposit" : "pool withdrawal",
        r.paidFull,
        r.gotFull,
        r.price,
        r.where,
        r.valueUsd === null ? "" : units(r.valueUsd, 2).replace(/,/g, ""),
        r.tx,
      ]),
    ];
    const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "eldia-history.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile
          label="Total"
          value={total === null ? "…" : usd(total)}
          hint={
            eurcAtMarket
              ? "At the pools' prices now, EURC at the euro's"
              : "At the pools' prices now"
          }
        />
        <Tile label="In the account" value={inAccount === null ? "…" : usd(inAccount)} />
        <Tile
          label="On cards with their own balance"
          value={account ? usd(pocketUsdc) : "…"}
          hint={`${account?.pockets?.length ?? 0} cards`}
        />
        <Tile
          label="In pools"
          value={market.data ? usd(inPools) : "…"}
          hint={`${positions.length} positions`}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <section className="rounded-card border border-line bg-card">
            <h2 className="border-b border-line px-4 py-3 text-[14px] font-semibold">Assets</h2>
            <ul className="divide-y divide-line">
              {assets.map(({ asset, amount, value }) => (
                <AssetRow
                  key={asset}
                  asset={asset}
                  amount={amount}
                  value={value}
                  price={prices?.[asset] ?? null}
                  share={total && total > 0n && value !== null ? (value * 10_000n) / total : null}
                />
              ))}
            </ul>
            <p className="border-t border-line px-4 py-2.5 text-[12px] text-muted">
              {eurcAtMarket
                ? "XLM is priced by the USDC/XLM pool. EURC is priced at the euro's market price, from the Reflector oracle: its small testnet pool trades far from it."
                : "XLM is priced by the USDC/XLM pool, and EURC through XLM by a small pool whose price is often far from a euro."}
            </p>
          </section>

          <section className="rounded-card border border-line bg-card">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h2 className="text-[14px] font-semibold">Pool positions</h2>
              <Link href="/pools" className="text-[12px] text-muted hover:text-ink">
                Pools <span aria-hidden>→</span>
              </Link>
            </div>
            {positions.length === 0 ? (
              <p className="px-4 py-8 text-center text-[13px] text-muted">
                {market.isLoading ? "Reading the pools" : "No share in any pool"}
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {positions.map((p) => {
                  const shareBps =
                    BigInt(p.totalSupply) > 0n
                      ? (BigInt(p.shares) * 10_000n) / BigInt(p.totalSupply)
                      : 0n;
                  const assetsOf = pools.data?.pools.find((x) => x.id === p.pool)?.assets;
                  return (
                    <li key={p.pool}>
                      <Link
                        href={`/pools/${p.pool}`}
                        className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-pill/60"
                      >
                        <span className="flex items-center gap-2.5">
                          <PairBadge pool={p.pool} />
                          <span>
                            <span className="block text-[14px] font-semibold">
                              {POOL_NAME[p.pool]}
                            </span>
                            <span className="block text-[12px] text-muted tabular-nums">
                              {assetsOf
                                ? `${units(p.amounts[0], 4)} ${NAME[assetsOf[0]]} and ${units(p.amounts[1], 4)} ${NAME[assetsOf[1]]}`
                                : "…"}
                            </span>
                          </span>
                        </span>
                        <span className="text-right">
                          <span className="block text-[14px] font-semibold tabular-nums">
                            {usd(p.valueUsd)}
                          </span>
                          <span className="block text-[12px] text-muted tabular-nums">
                            {shareBps < 1n ? "Under 0.01%" : pct(shareBps)} of the pool
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        <section className="min-w-0 rounded-card border border-line bg-card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 pt-2">
            <div className="flex items-center gap-1" role="tablist" aria-label="History">
              {(
                [
                  ["payments", "Payments"],
                  ["markets", "Swaps and pools"],
                ] as const
              ).map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={view === k}
                  onClick={() => setView(k)}
                  className={`-mb-px h-11 border-b-2 px-3 text-[13px] font-semibold ${
                    view === k
                      ? "border-ink text-ink"
                      : "border-transparent text-muted hover:text-ink"
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
            <div className={`items-center gap-2 pb-2 ${view === "markets" ? "flex" : "hidden"}`}>
              <fieldset className="m-0 flex gap-0.5 border-0 p-0">
                <legend className="sr-only">Show</legend>
                {(
                  [
                    ["all", "All"],
                    ["swaps", "Swaps"],
                    ["pools", "Pools"],
                  ] as const
                ).map(([k, l]) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={filter === k}
                    onClick={() => setFilter(k)}
                    className={`h-8 rounded-[8px] px-2.5 text-[12.5px] font-semibold ${
                      filter === k ? "bg-ink text-white" : "text-muted hover:bg-pill hover:text-ink"
                    }`}
                  >
                    {l}
                  </button>
                ))}
              </fieldset>
              <button
                type="button"
                onClick={exportCsv}
                disabled={history.length === 0}
                className="h-8 rounded-[8px] border border-line px-2.5 text-[12.5px] font-semibold text-ink hover:bg-pill disabled:opacity-40"
              >
                Export CSV
              </button>
            </div>
          </div>
          {view === "payments" ? (
            <PaymentsHistory />
          ) : (
            <Table
              head={["", "Paid", "Got", "Route or pool", "When"]}
              empty={market.isLoading ? "Reading the pools" : "Nothing yet"}
              rows={history.map((r) => ({
                key: r.key,
                href: explorerTx(r.tx),
                cells: [
                  <span
                    key="w"
                    className={`font-medium ${r.kind === "add" ? "text-pos" : r.kind === "withdraw" ? "text-neg" : ""}`}
                  >
                    {r.what}
                  </span>,
                  r.paid,
                  r.got,
                  r.where,
                  when(r.at),
                ],
              }))}
            />
          )}
        </section>
      </div>
    </div>
  );
}

function AssetRow({
  asset,
  amount,
  value,
  price: p,
  share,
}: {
  asset: SwapAsset;
  amount: bigint | null;
  value: bigint | null;
  price: string | null;
  share: bigint | null;
}) {
  return (
    <li className="flex items-center justify-between gap-3 px-4 py-3">
      <span className="flex items-center gap-2.5">
        <CoinBadge token={NAME[asset]} size={26} />
        <span>
          <span className="block text-[14px] font-semibold">{NAME[asset]}</span>
          <span className="block text-[12px] text-muted tabular-nums">
            {p === null ? "…" : `$${price(p)}`}
          </span>
        </span>
      </span>
      <span className="flex items-center gap-4">
        <span
          className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-pill sm:block"
          aria-hidden
        >
          <span
            className="block h-full bg-accent"
            style={{ width: `${share === null ? 0 : Number(share) / 100}%` }}
          />
        </span>
        <span className="text-right">
          <span className="block text-[14px] font-semibold tabular-nums">{usd(value)}</span>
          <span className="block text-[12px] text-muted tabular-nums">
            {amount === null ? "…" : units(amount, 4)} {NAME[asset]}
          </span>
        </span>
      </span>
    </li>
  );
}
