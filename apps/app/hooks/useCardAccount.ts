"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { type EldiaAccount, eldiaApiEnabled, getAccount } from "../lib/eldia/api";
import { POLL_IDLE } from "../lib/eldia/polling";
import { useWallet } from "./useWallet";

/**
 * The signed-in card account as `apps/api` reads it off Stellar: balance, identity, the account's
 * own card, and every card it has issued with what each has spent.
 *
 * No fixture fallback. With the backend off or unreachable the honest answer is "we do not know
 * yet", not a plausible-looking balance: `account` stays null and the screen says so.
 *
 * Keyed by address alone. `refresh` refetches in place and keeps the previous answer on screen;
 * a screen that has just paid calls it so the new figures replace the old ones.
 */

const KEY = ["eldia", "card-account"] as const;

export function useCardAccount() {
  const { address, hydrated } = useWallet();
  const queryClient = useQueryClient();

  // False whenever there is nothing to fetch: still hydrating, no wallet, or no backend configured.
  const canFetch = Boolean(hydrated && address && eldiaApiEnabled());

  const query = useQuery({
    queryKey: [...KEY, address ?? null],
    enabled: canFetch,
    refetchInterval: POLL_IDLE,
    refetchOnWindowFocus: true,
    staleTime: 10_000,
    queryFn: async (): Promise<{ account: EldiaAccount | null; error: string | null }> => {
      const result = await getAccount(address as string);
      // Resolved rather than thrown: a backend that answered "no account" and a backend that could
      // not be reached are different, and both belong in the data so the screen can tell them apart.
      return result.ok
        ? { account: result.value, error: null }
        : { account: null, error: result.message };
    },
  });

  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: KEY });
  }, [queryClient]);

  const error = !hydrated
    ? null
    : !address
      ? "Sign in to see your account."
      : !eldiaApiEnabled()
        ? "The card backend is not configured."
        : (query.data?.error ?? null);

  return {
    account: query.data?.account ?? null,
    error,
    // Only the FIRST read of a wallet is a loading state. A refresh keeps the previous answer on
    // screen, so nothing downstream has to cope with the account briefly vanishing.
    loading: !hydrated || (canFetch && query.data === undefined && !query.isError),
    refresh,
  };
}
