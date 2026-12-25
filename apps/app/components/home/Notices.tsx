"use client";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useWallet } from "../../hooks/useWallet";
import { eldiaApiEnabled, explorerTx, getNotices } from "../../lib/eldia/api";
import { POLL_ACTIVE } from "../../lib/eldia/polling";
import { pushIsOn, pushSupported, turnOffPush, turnOnPush } from "../../lib/push";
import { Card, Switch } from "../ui";
import { Panel } from "../ui/DesktopSidebar";

const ago = (at: number, now: number) => {
  const m = Math.max(0, Math.round((now - at) / 60_000));
  if (m < 1) return "Just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h ago` : new Date(at).toLocaleDateString("en-GB");
};

/**
 * What the owner's cards did lately, as the API told it: a card paid, a card was refused (which
 * only the relayer ever sees: a refusal is never on chain), a payment waits for approval. With the
 * switch on, the same notices arrive on this device as notifications.
 */
export function Notices({
  panel = false,
  bare = false,
  className = "",
}: {
  panel?: boolean;
  /** Only the rows, for the desktop top bar's alerts menu, which has its own title. */
  bare?: boolean;
  className?: string;
}) {
  const { address, hydrated } = useWallet();
  const [now, setNow] = useState<number | null>(null);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [supported, setSupported] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setNow(Date.now());
      setSupported(pushSupported());
    });
    void pushIsOn().then(setOn);
    return () => cancelAnimationFrame(frame);
  }, []);
  const q = useQuery({
    queryKey: ["eldia", "notices", address ?? null],
    enabled: Boolean(hydrated && address && eldiaApiEnabled()),
    refetchInterval: POLL_ACTIVE,
    queryFn: async () => {
      const r = await getNotices(address as string);
      if (!r.ok) throw new Error(r.message);
      return r.value.notices;
    },
  });
  const list = (q.data ?? []).slice(0, 5);
  if (!address || now === null) return null;
  if (list.length === 0 && !supported && !bare) return null;

  const toggle = async () => {
    setBusy(true);
    setProblem(null);
    if (on) {
      await turnOffPush(address);
      setOn(false);
    } else {
      const why = await turnOnPush(address);
      setProblem(why);
      setOn(why === null);
    }
    setBusy(false);
  };

  const body = (
    <>
      {supported ? (
        <div className="flex items-center justify-between gap-3 px-5 py-3.5">
          <div className="min-w-0">
            <div className="text-[13.5px] font-semibold">Notify this device</div>
            <div className="text-xs text-muted">
              {problem ?? "When a card pays, is refused, or needs your approval."}
            </div>
          </div>
          <Switch checked={on} label="Notify this device" readOnly={busy} onChange={toggle} />
        </div>
      ) : null}
      {list.map((n) => (
        <div key={n.id} className="border-t border-line px-5 py-3 first:border-t-0">
          <div className="flex items-baseline justify-between gap-3">
            <span
              className={`text-[13.5px] font-semibold ${n.kind === "refused" ? "text-neg" : ""}`}
            >
              {n.title}
            </span>
            <span className="shrink-0 text-[12px] text-muted">{ago(n.at, now)}</span>
          </div>
          <div className="text-[12.5px] text-muted">
            {n.txHash ? (
              <a
                href={explorerTx(n.txHash)}
                target="_blank"
                rel="noreferrer"
                className="hover:underline"
              >
                {n.body}
              </a>
            ) : (
              n.body
            )}
          </div>
        </div>
      ))}
      {bare && list.length === 0 ? (
        <div className="border-t border-line px-5 py-4 text-[12.5px] text-muted first:border-t-0">
          Nothing yet. A payment, a refusal or a request for your approval shows here.
        </div>
      ) : null}
    </>
  );

  if (bare) return <div className={className}>{body}</div>;
  return panel ? (
    <Panel eyebrow="Alerts" className={className}>
      {body}
    </Panel>
  ) : (
    <div className={className}>
      <h2 className="mx-1 mb-2 text-sm font-medium text-muted lg:mx-0 lg:text-[14px] lg:font-semibold lg:text-ink">
        Alerts
      </h2>
      <Card className="py-0">{body}</Card>
    </div>
  );
}
