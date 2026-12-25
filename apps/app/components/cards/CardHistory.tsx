"use client";
import { useQuery } from "@tanstack/react-query";
import { useWallet } from "../../hooks/useWallet";
import { eldiaApiEnabled, explorerTx, getActivity } from "../../lib/eldia/api";
import { POLL_IDLE } from "../../lib/eldia/polling";
import { changeLine } from "../../lib/eldia/rules";
import { Card } from "../ui";

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

/**
 * What the owner did to one card in the last week: issued, frozen, unfrozen, limits changed. Read
 * from the card policy's own events, so it is the record the network kept, each with its
 * transaction.
 */
export function CardHistory({ ruleId, account }: { ruleId: number; account?: string }) {
  const { address, hydrated } = useWallet();
  const q = useQuery({
    queryKey: ["eldia", "changes", address ?? null],
    enabled: Boolean(hydrated && address && eldiaApiEnabled()),
    refetchInterval: POLL_IDLE,
    queryFn: async () => {
      const r = await getActivity(address as string);
      if (!r.ok) throw new Error(r.message);
      return r.value.changes ?? [];
    },
  });
  const mine = (q.data ?? []).filter(
    (c) =>
      c.ruleId === ruleId &&
      (account === undefined || c.account === undefined || c.account === account),
  );
  if (!q.data || mine.length === 0) return null;
  return (
    <>
      <h2 className="mx-1 mb-2 text-sm font-medium text-muted lg:mx-0 lg:text-[14px] lg:font-semibold lg:text-ink">
        Changes
      </h2>
      <Card className="mb-4 px-5 py-1">
        {mine.map((c) => (
          <a
            key={c.id}
            href={explorerTx(c.txHash)}
            target="_blank"
            rel="noreferrer"
            className="flex items-baseline justify-between gap-3 border-b border-line py-2.5 text-[13px] last:border-b-0 hover:underline"
          >
            <span className="min-w-0">{changeLine(c)}</span>
            <span className="shrink-0 text-[12px] text-muted">{when(c.at)}</span>
          </a>
        ))}
      </Card>
    </>
  );
}
