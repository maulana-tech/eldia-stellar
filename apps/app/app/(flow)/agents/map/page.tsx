"use client";
import { useQuery } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { AgentMapCanvas } from "../../../../components/agents/AgentMapCanvas";
import { AgentMapInspector } from "../../../../components/agents/AgentMapInspector";
import { Button, PageHeader } from "../../../../components/ui";
import { useCardAccount } from "../../../../hooks/useCardAccount";
import { useIsDesktop } from "../../../../hooks/useIsDesktop";
import { useMerchants } from "../../../../hooks/useMerchants";
import { useNav } from "../../../../hooks/useNav";
import { agentMap } from "../../../../lib/eldia/agentMap";
import { eldiaApiEnabled, getActivity, getNotices } from "../../../../lib/eldia/api";
import { POLL_ACTIVE, POLL_IDLE } from "../../../../lib/eldia/polling";

/**
 * The agent map: every agent card drawn where its money comes from, what it paid or was refused
 * lately, and the services it may pay, with the selected card beside it. Desktop only; a phone
 * goes to the Agents screen, which says the same in one column.
 */
export default function AgentMapPage() {
  return (
    <Suspense fallback={null}>
      <AgentMapScreen />
    </Suspense>
  );
}

function AgentMapScreen() {
  const nav = useNav();
  const router = useRouter();
  const isDesktop = useIsDesktop();
  const params = useSearchParams();
  const { account } = useCardAccount();
  const merchants = useMerchants();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    if (now !== null && !isDesktop) router.replace("/agents");
  }, [isDesktop, now, router]);

  const address = account?.address ?? null;
  const activity = useQuery({
    queryKey: ["eldia", "activity", address],
    enabled: Boolean(address && eldiaApiEnabled()),
    refetchInterval: POLL_IDLE,
    queryFn: async () => {
      const r = await getActivity(address as string);
      if (!r.ok) throw new Error(r.message);
      return r.value.items;
    },
  });
  const notices = useQuery({
    queryKey: ["eldia", "notices", address],
    enabled: Boolean(address && eldiaApiEnabled()),
    refetchInterval: POLL_ACTIVE,
    queryFn: async () => {
      const r = await getNotices(address as string);
      if (!r.ok) throw new Error(r.message);
      return r.value.notices;
    },
  });

  const map =
    account && now !== null
      ? agentMap({
          account: account.address,
          balance: BigInt(account.balance.units),
          pockets: (account.pockets ?? []).map((p) => ({
            address: p.address,
            balance: BigInt(p.balance.units),
          })),
          cards: account.cards,
          merchants,
          entries: activity.data ?? [],
          notices: notices.data ?? [],
          now,
        })
      : null;
  const asked = params.get("card");
  const selected = map?.agents.find((a) => a.id === asked) ?? map?.agents[0] ?? null;
  const refused = map?.agents.reduce((n, a) => n + a.refused, 0) ?? 0;
  const [running, setRunning] = useState(false);
  const onRunning = useCallback((r: boolean) => setRunning(r), []);

  if (!isDesktop) return null;
  return (
    <div className="flex flex-col pb-6">
      <PageHeader
        title="Agent map"
        description="Each agent card, where its money comes from, what it paid lately, and the services it may pay."
        action={
          <>
            {map ? (
              <span className="mr-1 flex gap-1.5 text-[12px] text-muted">
                <Chip>{map.agents.length} agent cards</Chip>
                <Chip>{map.services.length} services</Chip>
                <Chip>{refused} refused</Chip>
              </span>
            ) : null}
            <Button
              size="sm"
              variant="outline"
              block={false}
              onClick={() => nav.forward("/agents")}
            >
              Dashboard
            </Button>
            <Button size="sm" block={false} onClick={() => nav.forward("/cards/new")}>
              New card
            </Button>
          </>
        }
      />
      <div className="mt-5 flex h-[calc(100svh-12rem)] min-h-[520px] overflow-hidden rounded-card border border-line">
        {map ? (
          <>
            <AgentMapCanvas
              map={map}
              selected={selected?.id ?? null}
              running={running ? (selected?.id ?? null) : null}
              hrefFor={(id) => `/agents/map?card=${encodeURIComponent(id)}`}
            />
            <AgentMapInspector
              agent={selected}
              account={account?.address ?? ""}
              balance={account ? BigInt(account.balance.units) : null}
              onRunning={onRunning}
            />
          </>
        ) : (
          <div className="grid flex-1 place-items-center bg-bg text-[13px] text-muted">
            Reading the account from Stellar…
          </div>
        )}
      </div>
    </div>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return <span className="rounded-[8px] border border-line bg-card px-2 py-1">{children}</span>;
}
