"use client";
import { useQuery } from "@tanstack/react-query";
import { type ActivityEntry, eldiaApiEnabled, getActivity } from "../lib/eldia/api";
import { POLL_IDLE } from "../lib/eldia/polling";
import { useWallet } from "./useWallet";

/**
 * The account's transfer events as the API sent them, card and account on each. Same query key
 * and data as `useTransactions`, so the two share one request; this one skips the row wording.
 */
export function useActivityEntries(): { loading: boolean; entries: ActivityEntry[] } {
  const { address, hydrated } = useWallet();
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
  return { loading: q.isLoading, entries: q.data ?? [] };
}
