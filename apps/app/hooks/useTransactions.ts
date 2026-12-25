"use client";
import { formatUsdc } from "@eldia/stellar";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { relativeTime } from "../lib/activity/map";
import type { ActivityItem } from "../lib/eldia/activity";
import { type ActivityEntry, eldiaApiEnabled, explorerTx, getActivity } from "../lib/eldia/api";
import { POLL_IDLE } from "../lib/eldia/polling";
import { useWallet } from "./useWallet";

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

/** One USDC movement as a row. Exported for tests: the wording is the part worth pinning. */
export function toItem(e: ActivityEntry, i: number, now: number): ActivityItem {
  const at = Date.parse(e.at);
  const who = e.counterpartyName ?? short(e.counterparty);
  const amount = `${formatUsdc(BigInt(e.amount))} ${e.asset ?? "USDC"}`;
  const kind = e.direction === "in" ? "received" : e.card ? "card-paid" : "sent";
  const detail =
    e.direction === "in"
      ? `${amount} from ${who}`
      : e.card
        ? `${amount} to ${who} · ${e.card.name ?? `card ${e.card.ruleId}`}`
        : `${amount} to ${who}`;
  return {
    id: i,
    cat: "you",
    kind,
    detail,
    when: relativeTime(at, now),
    at,
    href: explorerTx(e.txHash),
    group: e.card ? "card" : "account",
  };
}

/**
 * The account's USDC history over the RPC's seven-day window, from `apps/api`, which reads the
 * token's transfer events and labels each payment with the card that made it.
 *
 * No fixture fallback. An empty list means the chain has no record of this account in that
 * window, which is a true statement; inventing rows would not be.
 */
export function useTransactions(): { loading: boolean; items: ActivityItem[] } {
  const { address, hydrated } = useWallet();
  const [now, setNow] = useState<number | null>(null);
  // Read after mount, through a frame: deciding "3h ago" during render bakes the server's clock in.
  useEffect(() => {
    const frame = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(frame);
  }, []);

  const q = useQuery({
    queryKey: ["eldia", "activity", address ?? null],
    enabled: Boolean(hydrated && address && eldiaApiEnabled()),
    refetchInterval: POLL_IDLE,
    queryFn: async () => {
      const r = await getActivity(address as string);
      if (!r.ok) throw new Error(r.message);
      return r.value.items;
    },
  });

  return {
    loading: q.isLoading,
    items: now === null ? [] : (q.data ?? []).map((e, i) => toItem(e, i, now)),
  };
}
