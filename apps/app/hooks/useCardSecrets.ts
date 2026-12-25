"use client";
import { useQuery } from "@tanstack/react-query";
import { eldiaApiEnabled, type FullCard, getCard } from "../lib/eldia/api";
import { useOwnerKey } from "./useOwnerKey";
import { useWallet } from "./useWallet";

/**
 * The unmasked card number and CVV, fetched only when the holder asks to see them.
 *
 * `enabled` is the reveal toggle, and gating on it is the point rather than an optimisation. The
 * backend deliberately keeps the full PAN and the CVV off `GET /account/:address`; fetching them on
 * page load would put them back into every screen's memory and undo that split. Nothing here is
 * cached beyond the session, and `gcTime` drops them once nothing is watching.
 */
export function useCardSecrets(
  enabled: boolean,
  /** A card the account issued; omitted for the account's own card. */
  ruleId?: number,
  /** The pocket the card is in, if it has one. */
  pocket?: string,
): {
  card: FullCard | null;
  loading: boolean;
  error: string | null;
} {
  const { address } = useWallet();
  // The full number is shown only to the owner's signature, made here when it is asked for.
  const owner = useOwnerKey();

  const result = useQuery({
    // Outside ["eldia"], which every signed call refreshes: a refresh here would ask the owner to
    // sign again, a passkey prompt, while the number is on screen.
    queryKey: ["eldia-secret", "card", address, ruleId ?? null, pocket ?? null, Boolean(owner)],
    enabled: enabled && !!address && !!owner && eldiaApiEnabled(),
    // The card is derived from a secret and the account, so it never changes for a given account.
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 60_000,
    retry: false,
    queryFn: async () => {
      if (!owner) throw new Error("This device has no owner key.");
      const res = await getCard(address ?? "", ruleId, pocket, owner);
      if (!res.ok) throw new Error(res.message);
      return res.value;
    },
  });

  return {
    card: result.data ?? null,
    loading: result.isLoading,
    error: result.isError ? (result.error as Error).message : null,
  };
}
