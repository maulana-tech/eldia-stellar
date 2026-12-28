import type { ReactNode } from "react";
import { useInViewAnimation } from "../hooks/useInViewAnimation";
import { useT } from "../i18n";

/*
 * The app's agent map, drawn for the page: the account at the top, an agent card under it, what
 * each card paid or was refused, and the paid APIs it may call. It is the same shape as
 * `AgentMapCanvas` in apps/app, top to bottom, with the lines moving while money moves.
 *
 * The API names and prices are `PAID_SERVICES` in `@eldia/stellar` (Data API 0.50, Ledger API
 * 0.10, Account API 1.00). The budgets and the run are this sample's, and follow what
 * `live:x402` checks: paid until the budget is used, an API not on the card refused outright.
 * The account balance is illustrative too. Copy is a draft for Lana.
 */

type Agent = {
  name: string;
  budget: string;
  left: string;
  allows: string[];
  events: { text: string; ok: boolean }[];
};

const AGENTS: Agent[] = [
  {
    name: "Price watcher",
    budget: "2.00 a day",
    left: "0.00 left",
    allows: ["Data API"],
    events: [
      { text: "Data API, 0.50", ok: true },
      { text: "Ledger API, not on the card", ok: false },
      { text: "Data API, budget used", ok: false },
    ],
  },
  {
    name: "Research agent",
    budget: "5.00 a day",
    left: "3.90 left",
    allows: ["Ledger API", "Account API"],
    events: [
      { text: "Account API, 1.00", ok: true },
      { text: "Ledger API, 0.10", ok: true },
    ],
  },
];

const SERVICES = [
  { name: "Data API", price: "0.50 a request" },
  { name: "Ledger API", price: "0.10 a request" },
  { name: "Account API", price: "1.00 a request" },
];

// Geometry of the drawing, in viewBox units.
const W = 960;
const ACC = { x: W / 2, y: 56 };
const AGENT_Y = 190;
const AGENT_H = 196;
const SVC_Y = 470;
const agentX = [W * 0.3, W * 0.7];
const svcX = [W * 0.18, W * 0.5, W * 0.82];

function curve(x1: number, y1: number, x2: number, y2: number) {
  const m = (y1 + y2) / 2;
  return `M ${x1} ${y1} C ${x1} ${m}, ${x2} ${m}, ${x2} ${y2}`;
}

function Node({
  x,
  y,
  w,
  h,
  children,
  dark = false,
}: {
  x: number;
  y: number;
  w: number;
  h?: number;
  children: ReactNode;
  dark?: boolean;
}) {
  return (
    <div
      className={`absolute -translate-x-1/2 rounded-xl border px-4 py-3 ${
        dark
          ? "border-[#18161B] bg-[#18161B] text-white"
          : "border-[#18161B]/10 bg-white text-[#18161B]"
      }`}
      style={{ left: `${(x / W) * 100}%`, top: y, width: w, height: h }}
    >
      {children}
    </div>
  );
}

export function AgentGraphSection() {
  const t = useT();
  const { ref, isInView } = useInViewAnimation<HTMLDivElement>();

  return (
    <section className="bg-[#F4F0ED] px-5 py-24 sm:px-10 md:px-14">
      <style>{`
        @keyframes agm-flow { to { stroke-dashoffset: -24 } }
        .agm-flow { animation: agm-flow .8s linear infinite }
        @media (prefers-reduced-motion: reduce) { .agm-flow { animation: none } }
      `}</style>
      <div className="mx-auto max-w-7xl">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-end">
          <h2 className="text-[clamp(2rem,4.5vw,3.5rem)] font-light leading-[1.05] tracking-tight text-[#18161B]">
            {t("Every agent, on one map")}
          </h2>
          <p className="max-w-xl text-lg text-[#18161B]/65">
            {t(
              "See where each agent's money comes from, what it paid, what it was refused, and which APIs it may call. Freeze one and its lines stop.",
            )}{" "}
            {t(
              "Run an agent from the map and watch each step: the 402, the card's signature, the payment.",
            )}
          </p>
        </div>

        {/* Wide screens: the map. */}
        <div
          ref={ref}
          className="relative mt-12 hidden h-[560px] overflow-hidden rounded-2xl border border-[#18161B]/10 bg-[radial-gradient(circle,#18161B14_1px,transparent_1px)] [background-size:20px_20px] md:block"
        >
          <svg
            viewBox={`0 0 ${W} 560`}
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            {agentX.map((x) => (
              <path
                key={`a-${x}`}
                d={curve(ACC.x, ACC.y + 44, x, AGENT_Y)}
                fill="none"
                stroke="#2B78B8"
                strokeWidth={1.5}
                strokeDasharray="6 6"
                className={isInView ? "agm-flow" : ""}
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {AGENTS.flatMap((a, i) =>
              SERVICES.map((s, j) => {
                const allowed = a.allows.includes(s.name);
                return (
                  <path
                    key={`${a.name}-${s.name}`}
                    d={curve(agentX[i] ?? 0, AGENT_Y + AGENT_H, svcX[j] ?? 0, SVC_Y)}
                    fill="none"
                    stroke={allowed ? "#2B78B8" : "#18161B"}
                    strokeOpacity={allowed ? 1 : 0.12}
                    strokeWidth={allowed ? 1.5 : 1}
                    strokeDasharray={allowed ? "6 6" : "2 6"}
                    className={allowed && isInView ? "agm-flow" : ""}
                    vectorEffect="non-scaling-stroke"
                  />
                );
              }),
            )}
          </svg>

          <Node x={ACC.x} y={ACC.y - 20} w={240} dark>
            <p className="text-xs text-white/55">{t("Your account")}</p>
            <p className="mt-0.5 text-lg font-medium tabular-nums">48.10 USDC</p>
          </Node>

          {AGENTS.map((a, i) => (
            <Node key={a.name} x={agentX[i] ?? 0} y={AGENT_Y} w={260} h={AGENT_H}>
              <div className="flex items-center justify-between">
                <p className="font-medium">{t(a.name)}</p>
                <span className="flex items-center gap-1.5 text-xs text-[#18161B]/55">
                  <span className="h-2 w-2 rounded-full bg-[#2B78B8]" />
                  {t("Active")}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#18161B]/55">
                {t(a.budget)}, {t(a.left)}
              </p>
              <ul className="mt-3 space-y-1.5">
                {a.events.map((e) => (
                  <li
                    key={e.text}
                    className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-xs ${
                      e.ok ? "bg-[#2B78B8]/10 text-[#18161B]" : "bg-[#C2453A]/10 text-[#18161B]/80"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${e.ok ? "bg-[#2B78B8]" : "bg-[#C2453A]"}`}
                    />
                    {e.ok ? t("Paid") : t("Refused")}: {t(e.text)}
                  </li>
                ))}
              </ul>
            </Node>
          ))}

          {SERVICES.map((s, j) => (
            <Node key={s.name} x={svcX[j] ?? 0} y={SVC_Y} w={200}>
              <p className="font-medium">{s.name}</p>
              <p className="mt-0.5 text-xs text-[#18161B]/55">{t(s.price)}</p>
            </Node>
          ))}
        </div>

        {/* Phones: the same map, one agent under the other. */}
        <div className="mt-10 space-y-4 md:hidden">
          <div className="rounded-xl bg-[#18161B] px-4 py-3 text-white">
            <p className="text-xs text-white/55">{t("Your account")}</p>
            <p className="mt-0.5 text-lg font-medium tabular-nums">48.10 USDC</p>
          </div>
          {AGENTS.map((a) => (
            <div key={a.name} className="ml-4 border-l-2 border-dashed border-[#2B78B8] pl-4">
              <div className="rounded-xl border border-[#18161B]/10 bg-white px-4 py-3">
                <p className="font-medium text-[#18161B]">{t(a.name)}</p>
                <p className="mt-0.5 text-xs text-[#18161B]/55">
                  {t(a.budget)}, {t(a.left)}.{" "}
                  {a.allows.length > 1
                    ? t("May call {first} and {second}.", {
                        first: a.allows[0] ?? "",
                        second: a.allows[1] ?? "",
                      })
                    : t("May call {api}.", { api: a.allows[0] ?? "" })}
                </p>
                <ul className="mt-3 space-y-1.5">
                  {a.events.map((e) => (
                    <li key={e.text} className="flex items-center gap-2 text-xs text-[#18161B]/80">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${e.ok ? "bg-[#2B78B8]" : "bg-[#C2453A]"}`}
                      />
                      {e.ok ? t("Paid") : t("Refused")}: {t(e.text)}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
