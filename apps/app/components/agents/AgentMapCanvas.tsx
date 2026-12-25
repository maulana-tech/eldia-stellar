"use client";
import { formatUsdc } from "@eldia/stellar";
import Link from "next/link";
import { type PointerEvent, useEffect, useRef, useState } from "react";
import type { AgentMap, MapAgent } from "../../lib/eldia/agentMap";
import type { CardStatus } from "../../lib/eldia/overview";

/*
 * Top to bottom: where the money is → each agent card → its latest payments and refusals → the
 * services it may pay. A canvas to pan and zoom, fitted to the window until you move it.
 */
const NODE_W = 248;
const STEP = 268;
const PAD = 56;
const SRC_Y = 40;
const SRC_W = 236;
const SRC_H = 56;
const AGENT_Y = 170;
const AGENT_H = 112;
const ACT_Y = 318;
const ACT_H = 58;
const ACT_STEP = 70;
const SVC_Y = 520;
const SVC_W = 236;
const SVC_H = 64;
const H = 640;
const MIN = 0.3;
const MAX = 2.5;

const usdc = (v: bigint) => formatUsdc(v);
const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
const time = (ms: number) =>
  new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

const DOT: Record<CardStatus, string> = {
  active: "bg-ok",
  frozen: "bg-warn",
  "used up": "bg-bad",
};

/** Left edges for `count` nodes of `width` spread across `total`, centred when they fit loosely. */
function row(count: number, width: number, total: number, gap = 24): number[] {
  const span = count * width + (count - 1) * gap;
  const start = Math.max(PAD, (total - span) / 2);
  return Array.from({ length: count }, (_, i) => start + i * (width + gap));
}

export function AgentMapCanvas({
  map,
  selected,
  running = null,
  hrefFor,
}: {
  map: AgentMap;
  selected: string | null;
  /** The agent card paying right now, if any: its lines move while it does. */
  running?: string | null;
  /** Where a node links to: the same page with that card selected. */
  hrefFor: (agentId: string) => string;
}) {
  const { sources, agents, services } = map;
  const cols = Math.max(1, agents.length);
  const W = Math.max(
    PAD * 2 + (cols - 1) * STEP + NODE_W,
    PAD * 2 + sources.length * (SRC_W + 24),
    PAD * 2 + services.length * (SVC_W + 24),
  );
  const agentLeft = row(cols, NODE_W, W, STEP - NODE_W);
  const srcLeft = row(sources.length, SRC_W, W);
  const svcLeft = row(services.length, SVC_W, W);
  const mid = (i: number) => (agentLeft[i] ?? 0) + NODE_W / 2;
  const srcMid = (address: string) =>
    (srcLeft[
      Math.max(
        0,
        sources.findIndex((s) => s.address === address),
      )
    ] ?? 0) +
    SRC_W / 2;
  const svcMid = (address: string) =>
    (svcLeft[
      Math.max(
        0,
        services.findIndex((s) => s.address === address),
      )
    ] ?? 0) +
    SVC_W / 2;
  const bottomOf = (a: MapAgent) =>
    a.events.length ? ACT_Y + (a.events.length - 1) * ACT_STEP + ACT_H : AGENT_Y + AGENT_H;

  const wrap = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const manual = useRef(false);
  const drag = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null);
  const [view, setView] = useState({ s: 1, x: 0, y: 0 });
  const [full, setFull] = useState(false);
  const [grabbing, setGrabbing] = useState(false);

  const fitView = (el: HTMLElement) => {
    const s = Math.min(
      1,
      Math.max(MIN, Math.min((el.clientWidth - 32) / W, (el.clientHeight - 32) / H)),
    );
    return { s, x: (el.clientWidth - W * s) / 2, y: 16 };
  };
  const fit = () => {
    manual.current = false;
    if (box.current) setView(fitView(box.current));
  };
  const zoom = (factor: number) => {
    const el = box.current;
    if (!el) return;
    manual.current = true;
    const px = el.clientWidth / 2;
    const py = el.clientHeight / 2;
    setView((v) => {
      const s = Math.min(MAX, Math.max(MIN, v.s * factor));
      const k = s / v.s;
      return { s, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
    });
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: fitView reads W; refit only when the map's width changes.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      if (!manual.current) setView(fitView(el));
    });
    ro.observe(el);
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      // A mouse wheel zooms; a trackpad's two-finger scroll pans, and its pinch arrives as ctrl.
      const mouseWheel =
        e.deltaMode === 1 ||
        (e.deltaX === 0 && Math.abs(e.deltaY) >= 50 && Number.isInteger(e.deltaY));
      manual.current = true;
      if (e.ctrlKey || e.metaKey || mouseWheel) {
        const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
        setView((v) => {
          const s = Math.min(MAX, Math.max(MIN, v.s * factor));
          const k = s / v.s;
          const px = e.clientX - r.left;
          const py = e.clientY - r.top;
          return { s, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
        });
      } else setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
    };
    const onFull = () => setFull(document.fullscreenElement === wrap.current);
    el.addEventListener("wheel", onWheel, { passive: false });
    document.addEventListener("fullscreenchange", onFull);
    return () => {
      ro.disconnect();
      el.removeEventListener("wheel", onWheel);
      document.removeEventListener("fullscreenchange", onFull);
    };
    // fitView reads only W, so a refit follows a change of the map's width and nothing else.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [W]);

  const toggleFull = () => {
    manual.current = false;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void wrap.current?.requestFullscreen();
  };
  const onPointerDown = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest("button, a")) return;
    drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
    e.currentTarget.setPointerCapture(e.pointerId);
    setGrabbing(true);
  };
  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    manual.current = true;
    setView((v) => ({ ...v, x: d.vx + e.clientX - d.x, y: d.vy + e.clientY - d.y }));
  };
  const onPointerUp = () => {
    drag.current = null;
    setGrabbing(false);
  };

  return (
    <div ref={wrap} className="relative min-h-[460px] min-w-0 flex-1 bg-bg">
      <div
        ref={box}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        data-testid="agent-map"
        className={`absolute inset-0 touch-none select-none overflow-hidden ${grabbing ? "cursor-grabbing" : "cursor-grab"}`}
        style={{
          backgroundImage: "radial-gradient(var(--color-line-2) 1px, transparent 1px)",
          backgroundPosition: `${view.x}px ${view.y}px`,
          backgroundSize: `${16 * view.s}px ${16 * view.s}px`,
        }}
      >
        <div
          className="relative"
          style={{
            width: W,
            height: H,
            transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})`,
            transformOrigin: "0 0",
          }}
        >
          <svg width={W} height={H} className="absolute inset-0 text-line-2" aria-hidden="true">
            <g fill="none" strokeWidth={1.5}>
              {agents.map((a, i) => {
                const on = selected === a.id;
                const x1 = srcMid(a.home);
                const x2 = mid(i);
                const y1 = SRC_Y + SRC_H;
                return (
                  <path
                    key={`src-${a.id}`}
                    d={`M${x1} ${y1}C${x1} ${y1 + 50},${x2} ${AGENT_Y - 50},${x2} ${AGENT_Y}`}
                    stroke={on ? "var(--color-accent)" : "currentColor"}
                    strokeDasharray={running === a.id ? "6 6" : on ? undefined : "4 4"}
                    className={running === a.id ? "map-flow" : undefined}
                  />
                );
              })}
              {agents.map((a, i) => {
                const on = selected === a.id;
                const x = mid(i);
                const bottom = bottomOf(a);
                return (
                  <g key={`down-${a.id}`} stroke={on ? "var(--color-accent)" : "currentColor"}>
                    <path d={`M${x} ${AGENT_Y + AGENT_H}V${bottom}`} />
                    {a.services.map((svc) => {
                      const x2 = svcMid(svc);
                      return (
                        <path
                          key={svc}
                          d={`M${x} ${bottom}C${x} ${bottom + 60},${x2} ${SVC_Y - 60},${x2} ${SVC_Y}`}
                          strokeDasharray={running === a.id ? "6 6" : on ? undefined : "4 4"}
                          className={running === a.id ? "map-flow" : undefined}
                        />
                      );
                    })}
                  </g>
                );
              })}
            </g>
          </svg>

          {sources.map((s, j) => (
            <div
              key={s.address}
              className="absolute flex items-center gap-2.5 rounded-card border border-line bg-card px-3"
              style={{ left: srcLeft[j], top: SRC_Y, width: SRC_W, height: SRC_H }}
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-[8px] bg-pill text-[10px] font-semibold text-pill-ink">
                USDC
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[12.5px] font-semibold">
                  {s.kind === "account" ? "Your account" : "Card's own balance"}
                </span>
                <span className="block truncate text-[11px] text-muted">
                  {s.balance === null ? "—" : `${usdc(s.balance)} USDC`} · {short(s.address)}
                </span>
              </span>
            </div>
          ))}

          {agents.map((a, i) => (
            <AgentNode
              key={a.id}
              agent={a}
              href={hrefFor(a.id)}
              x={agentLeft[i] ?? 0}
              selected={selected === a.id}
            />
          ))}

          {agents.map((a, i) =>
            a.events.map((e, k) => (
              <Link
                key={e.key}
                href={hrefFor(a.id)}
                scroll={false}
                replace
                className="group absolute flex items-center gap-2.5 rounded-card border border-line bg-card px-3 transition-colors hover:border-accent"
                style={{
                  left: agentLeft[i],
                  top: ACT_Y + k * ACT_STEP,
                  width: NODE_W,
                  height: ACT_H,
                }}
              >
                <span
                  className={`size-2 shrink-0 rounded-full ${e.kind === "paid" ? "bg-ok" : "bg-bad"}`}
                />
                <span className="min-w-0">
                  <span className="block truncate text-[12px] font-medium">
                    {e.kind === "paid" ? (
                      <>
                        <span className="tabular-nums">−{usdc(e.amount ?? 0n)}</span> · {e.label}
                      </>
                    ) : (
                      <span className="text-bad">{e.label}</span>
                    )}
                  </span>
                  <span className="block truncate text-[10.5px] text-muted">
                    {e.kind === "paid" ? "Paid" : "Refused by the network"} · {time(e.at)}
                  </span>
                </span>
              </Link>
            )),
          )}

          {services.map((s, j) => (
            <div
              key={s.address}
              className={`absolute flex items-center gap-2.5 rounded-card border bg-card px-3 ${
                s.open ? "border-line" : "border-dashed border-line-2 opacity-70"
              }`}
              style={{ left: svcLeft[j], top: SVC_Y, width: SVC_W, height: SVC_H }}
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-[8px] bg-ink text-[10px] font-semibold text-white">
                API
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[12.5px] font-semibold">{s.name}</span>
                <span className="block truncate text-[11px] text-muted">
                  {s.open ? `${usdc(s.paidThisWeek)} this week` : "On no card"}
                  {s.price !== null ? ` · ${usdc(s.price)} each` : ""}
                </span>
              </span>
            </div>
          ))}

          {agents.length === 0 ? (
            <div
              className="absolute grid place-items-center rounded-card border border-dashed border-line-2 bg-card px-6 text-center"
              style={{ left: W / 2 - 180, top: AGENT_Y, width: 360, height: AGENT_H }}
            >
              <span>
                <span className="block text-[13px]">No agent cards yet.</span>
                <span className="mt-1 block text-[12px] text-muted">
                  An AI agent card has a small daily limit and pays the software services you
                  choose.
                </span>
              </span>
            </div>
          ) : null}
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-end justify-between gap-3">
        <div className="pointer-events-auto rounded-[8px] border border-line bg-card px-3 py-2 text-[11px] text-muted">
          <span className="flex items-center gap-2">
            <span className="w-5 border-t border-dashed border-line-2" /> where each card may pay ·
            latest payments and refusals · scroll to zoom, drag to move
          </span>
        </div>
        <div className="pointer-events-auto flex items-center rounded-[8px] border border-line bg-card">
          <MapButton label="Zoom out" onClick={() => zoom(1 / 1.2)} d="M5 12h14" />
          <span className="w-12 text-center font-mono text-[11px] tabular-nums">
            {Math.round(view.s * 100)}%
          </span>
          <MapButton label="Zoom in" onClick={() => zoom(1.2)} d="M12 5v14M5 12h14" />
          <MapButton
            label="Fit to screen"
            onClick={fit}
            d="M9 4H5a1 1 0 0 0-1 1v4M15 4h4a1 1 0 0 1 1 1v4M9 20H5a1 1 0 0 1-1-1v-4M15 20h4a1 1 0 0 0 1-1v-4M9 12h6M12 9v6"
            divider
          />
          <MapButton
            label={full ? "Exit full screen" : "Full screen"}
            onClick={toggleFull}
            d={
              full
                ? "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"
                : "M4 9V4h5M15 4h5v5M4 15v5h5M20 15v5h-5"
            }
            divider
          />
        </div>
      </div>
    </div>
  );
}

function MapButton({
  label,
  onClick,
  d,
  divider = false,
}: {
  label: string;
  onClick: () => void;
  d: string;
  divider?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`grid size-8 place-items-center hover:bg-surface-2 ${divider ? "border-l border-line" : ""}`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="size-4"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={d} />
      </svg>
    </button>
  );
}

function AgentNode({
  agent,
  href,
  x,
  selected,
}: {
  agent: MapAgent;
  href: string;
  x: number;
  selected: boolean;
}) {
  const { card } = agent;
  return (
    <Link
      href={href}
      scroll={false}
      replace
      aria-current={selected ? "page" : undefined}
      className={`absolute flex flex-col justify-between rounded-card border bg-card p-3 text-left transition-colors ${
        selected ? "border-accent ring-2 ring-accent/25" : "border-line hover:border-line-2"
      }`}
      style={{ left: x, top: AGENT_Y, width: NODE_W, height: AGENT_H }}
    >
      <span className="flex items-start gap-2.5">
        <span className="grid h-[26px] w-[36px] shrink-0 place-items-center rounded-[4px] bg-ink text-[9px] font-semibold tracking-wide text-white">
          {card.number.slice(-4)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-semibold">{card.name}</span>
          <span className="block truncate text-[11px] text-muted">
            {usdc(agent.left)} USDC left
          </span>
        </span>
        <span className="grid size-6 place-items-center rounded-[6px] border border-line">
          <span className={`size-2 rounded-full ${DOT[agent.status]}`} />
        </span>
      </span>
      <span className="flex gap-1 whitespace-nowrap text-[10px] text-muted">
        <span className="rounded-[6px] border border-line px-1.5 py-0.5 tabular-nums">
          {usdc(agent.today)} today
        </span>
        <span
          className={`rounded-[6px] border border-line px-1.5 py-0.5 ${agent.refused ? "text-bad" : ""}`}
        >
          {agent.refused} refused
        </span>
        <span className="rounded-[6px] border border-line px-1.5 py-0.5">
          {agent.events[0] ? time(agent.events[0].at) : "no payments"}
        </span>
      </span>
    </Link>
  );
}
