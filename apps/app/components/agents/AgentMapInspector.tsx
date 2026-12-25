"use client";
import { formatUsdc } from "@eldia/stellar";
import { useState } from "react";
import { CATEGORY_LABEL, useMerchants } from "../../hooks/useMerchants";
import { useNav } from "../../hooks/useNav";
import type { MapAgent } from "../../lib/eldia/agentMap";
import { cardHref, explorerTx } from "../../lib/eldia/api";
import { periodLabel, refillsLabel, ruleLines } from "../../lib/eldia/rules";
import { StatusPill } from "../home/OverviewBlocks";
import { Button } from "../ui";
import { AgentCommand } from "./AgentCommand";
import { AgentRunner } from "./AgentRunner";

const usdc = (v: bigint) => formatUsdc(v);
const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
const when = (ms: number) =>
  new Date(ms).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

/** The selected agent card: what it may do, what it did, and how to run an agent on it. */
export function AgentMapInspector({
  agent,
  account,
  balance = null,
  onRunning,
}: {
  agent: MapAgent | null;
  account: string;
  /** The account's USDC, for the panel before any agent card exists. */
  balance?: bigint | null;
  /** Told when the agent starts and stops paying on the selected card. */
  onRunning?: (running: boolean) => void;
}) {
  const [tab, setTab] = useState<"details" | "run">("details");
  const nav = useNav();
  if (!agent) {
    return (
      <aside className="flex min-h-0 w-[400px] shrink-0 flex-col gap-3 overflow-y-auto border-l border-line bg-card p-4">
        <Box label="Your account">
          <div className="flex items-baseline gap-1.5">
            <span className="text-[28px] font-semibold leading-none tracking-[-.02em] tabular-nums">
              {balance === null ? "—" : usdc(balance)}
            </span>
            <span className="text-[14px] font-semibold text-muted">USDC</span>
          </div>
          <p className="mt-3 text-[12.5px] text-muted">
            What an agent card spends from, unless it has a balance of its own.
          </p>
        </Box>
        <Box label="How an agent card pays">
          <HowItPays />
        </Box>
        <Box label="To stop one">
          <p className="text-[13px] leading-snug text-ink-2">
            Freeze the card on its page. The next payment is refused by the network, wherever the
            agent runs.
          </p>
        </Box>
        <Button onClick={() => nav.forward("/cards/new")}>New agent card</Button>
      </aside>
    );
  }
  const { card } = agent;
  return (
    <aside className="flex min-h-0 w-[400px] shrink-0 flex-col border-l border-line bg-card">
      <div className="flex items-center gap-3 border-b border-line p-4">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[8px] bg-pill">
          <span className="grid h-[26px] w-[36px] place-items-center rounded-[4px] bg-ink text-[9px] font-semibold tracking-wide text-white">
            {card.number.slice(-4)}
          </span>
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-[14px] font-semibold">{card.name}</h2>
            <StatusPill status={agent.status} />
          </div>
          <div className="mt-0.5 truncate text-[12px] text-muted">
            •••• {card.number.slice(-4)} ·{" "}
            {card.account && card.account !== account ? "its own balance" : "your account"}
          </div>
        </div>
        <Button
          size="sm"
          variant="outline"
          block={false}
          onClick={() => nav.forward(cardHref(card))}
        >
          Open card
        </Button>
      </div>

      <div role="tablist" aria-label="Agent card" className="flex gap-1 border-b border-line px-4">
        {(["details", "run"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`-mb-px border-b-2 px-2 py-2.5 text-[13px] transition-colors ${
              tab === t
                ? "border-ink font-medium text-ink"
                : "border-transparent text-muted hover:text-ink"
            }`}
          >
            {t === "details" ? "Details" : "Run it"}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
        {tab === "details" ? (
          <Details agent={agent} />
        ) : (
          <RunIt agent={agent} account={account} onRunning={onRunning} />
        )}
      </div>
    </aside>
  );
}

/** A tinted box with its label on top, the shape of Swap's boxes. */
function Box({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section className="rounded-card border border-line bg-pill px-4 pb-4 pt-3.5">
      <h3 className="mb-2.5 text-[12.5px] font-medium text-muted">{label}</h3>
      {children}
    </section>
  );
}

/** The same box holding a list, edge to edge, its rows on hairlines. */
function ListBox({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-card border border-line bg-pill">
      <h3 className="px-4 pb-1 pt-3.5 text-[12.5px] font-medium text-muted">{label}</h3>
      {children}
    </section>
  );
}

function HowItPays() {
  return (
    <ol className="list-decimal space-y-2 pl-5 text-[13px] leading-snug text-ink-2">
      <li>The agent asks a paid service, which answers 402 with its price.</li>
      <li>It signs the payment with its card&apos;s key alone.</li>
      <li>A facilitator sends it; the network checks the card&apos;s limit and service.</li>
      <li>Past its limit, every payment is refused, whatever the agent&apos;s code says.</li>
    </ol>
  );
}

function Details({ agent }: { agent: MapAgent }) {
  const merchants = useMerchants();
  const { card } = agent;
  const lines = ruleLines(card, {
    merchant: (a) => merchants.find((m) => m.address === a)?.name ?? short(a),
    category: (c) => CATEGORY_LABEL[c] ?? c,
  });
  const refills = refillsLabel(card.resetsAt);
  return (
    <>
      <Box label="Left to spend">
        <div className="flex items-baseline gap-1.5">
          <span className="text-[28px] font-semibold leading-none tracking-[-.02em] tabular-nums">
            {usdc(agent.left)}
          </span>
          <span className="text-[14px] font-semibold text-muted">USDC</span>
        </div>
        <dl className="mt-3 flex gap-5 text-[12.5px]">
          <div>
            <dt className="text-muted">Today</dt>
            <dd className="font-semibold tabular-nums">{usdc(agent.today)}</dd>
          </div>
          <div>
            <dt className="text-muted">This week</dt>
            <dd className="font-semibold tabular-nums">{usdc(agent.week)}</dd>
          </div>
        </dl>
        <p className="mt-3 text-[12.5px] text-muted">
          Limit {usdc(BigInt(card.limits.period))} {periodLabel(card.limits.periodSecs)}
          {refills ? `. ${refills}` : ""}.
        </p>
      </Box>

      <ListBox label="Its rules, kept by the network">
        <ul className="divide-y divide-line text-[13px]">
          {lines.map((l) => (
            <li key={l} className="px-4 py-2.5">
              {l}
            </li>
          ))}
        </ul>
      </ListBox>

      <ListBox label="Latest">
        {agent.events.length === 0 ? (
          <p className="px-4 pb-4 pt-1 text-[13px] text-muted">
            Nothing paid or refused in the last week.
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {agent.events.map((e) => (
              <li key={e.key} className="px-4 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[13px] font-medium">{e.label}</span>
                  <span
                    className={`shrink-0 rounded-[6px] px-1.5 py-0.5 text-[11px] font-medium ${
                      e.kind === "paid" ? "bg-ok-soft text-ok" : "bg-bad-soft text-bad"
                    }`}
                  >
                    {e.kind === "paid" ? `−${usdc(e.amount ?? 0n)}` : "Refused"}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[11.5px] text-muted">
                  <span>{when(e.at)}</span>
                  {e.txHash ? (
                    <a
                      href={explorerTx(e.txHash)}
                      target="_blank"
                      rel="noreferrer"
                      className="hover:text-ink"
                    >
                      On Stellar ↗
                    </a>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </ListBox>
    </>
  );
}

function RunIt({
  agent,
  account,
  onRunning,
}: {
  agent: MapAgent;
  account: string;
  onRunning?: (running: boolean) => void;
}) {
  return (
    <>
      <AgentRunner key={agent.id} account={agent.home} card={agent.card} onRunning={onRunning} />
      <Box label="Or run it from a terminal">
        <AgentCommand account={account} card={agent.card} />
      </Box>
      <Box label="How it pays">
        <HowItPays />
      </Box>
      <Box label="To stop it">
        <p className="text-[13px] leading-snug text-ink-2">
          Freeze the card on its page. The next payment is refused by the network, wherever the
          agent runs.
        </p>
      </Box>
    </>
  );
}
