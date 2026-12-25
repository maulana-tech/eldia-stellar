"use client";

import DottedMap from "dotted-map";
import { ArrowRight, Bell, KeyRound, LineChart, MapPin, Wallet } from "lucide-react";
import type { ReactNode } from "react";
import {
  Area,
  AreaChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { APP_URL } from "../../app-url";
import { useT } from "../../i18n";

/*
 * Four tiles that show what one card does after it is sent: where it is, what it tells you, what
 * it has spent against its limit, and two things the account does around it.
 *
 * Everything here follows the page's own example: Mum's card, 10.00 USDC a week, only at Apotek
 * Sehat. The chat section above it pays 4.00 there and leaves 6.00, and the chart and the alerts
 * show that same week. The alert kinds are the ones the app sends (a payment, a refusal, an
 * approval waiting, a frozen card). All copy is a draft for Lana.
 */

const map = new DottedMap({ height: 55, grid: "diagonal" });
const POINTS = map.getPoints();
// Where the sample card is, and the account it pays from.
const HOME = map.getPin({ lat: 37.57, lng: 126.98 }); // Seoul
const AWAY = map.getPin({ lat: -6.2, lng: 106.85 }); // Jakarta

function WorldMap() {
  return (
    <svg viewBox="0 0 120 60" className="h-auto w-full text-[#18161B]/25" aria-hidden="true">
      {POINTS.map((p) => (
        <circle key={`${p.x}-${p.y}`} cx={p.x} cy={p.y} r={0.17} fill="currentColor" />
      ))}
      {HOME && AWAY && (
        <>
          <path
            d={`M ${HOME.x} ${HOME.y} Q ${(HOME.x + AWAY.x) / 2 + 9} ${(HOME.y + AWAY.y) / 2 - 4} ${AWAY.x} ${AWAY.y}`}
            fill="none"
            stroke="#2B78B8"
            strokeWidth={0.35}
            strokeDasharray="1 1"
            className="cfs-flow"
          />
          <circle cx={HOME.x} cy={HOME.y} r={0.9} fill="#18161B" />
          <circle cx={AWAY.x} cy={AWAY.y} r={2.4} fill="#2B78B8" opacity={0.18} />
          <circle cx={AWAY.x} cy={AWAY.y} r={0.9} fill="#2B78B8" />
        </>
      )}
    </svg>
  );
}

type Alert = {
  card: string;
  when: string;
  text: string;
  tone: "paid" | "refused" | "wait" | "info";
};

const ALERTS: Alert[] = [
  {
    card: "Mum's card",
    when: "now",
    text: "4.00 USDC to Apotek Sehat. 6.00 left this week.",
    tone: "paid",
  },
  {
    card: "Mum's card",
    when: "2m ago",
    text: "Refused at an electronics shop. Not a shop this card may pay.",
    tone: "refused",
  },
  {
    card: "Staff card",
    when: "8m ago",
    text: "120.00 USDC to a supplier needs your approval.",
    tone: "wait",
  },
  {
    card: "Agent card",
    when: "12m ago",
    text: "0.50 USDC to Data API, paid per request.",
    tone: "paid",
  },
  { card: "Trip card", when: "1h ago", text: "Its limit is now 50.00 USDC a day.", tone: "info" },
  {
    card: "Old card",
    when: "3h ago",
    text: "Frozen by you. It cannot pay until you unfreeze it.",
    tone: "info",
  },
];

const TONE: Record<Alert["tone"], string> = {
  paid: "bg-[#2B78B8]",
  refused: "bg-[#C2453A]",
  wait: "bg-[#D99A2B]",
  info: "bg-[#18161B]",
};

function AlertFeed() {
  const t = useT();
  return (
    <div className="relative h-[292px] w-full max-w-sm overflow-hidden rounded-xl bg-white p-2">
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-14 bg-gradient-to-t from-white to-transparent" />
      <ul className="space-y-2">
        {ALERTS.map((a, i) => (
          <li
            key={`${a.card}-${a.when}`}
            className="cfs-rise flex items-start gap-3 rounded-lg border border-[#18161B]/10 p-3"
            style={{ animationDelay: `${i * 260}ms` }}
          >
            <span className={`mt-0.5 h-8 w-8 min-w-8 rounded-lg ${TONE[a.tone]}`} />
            <span className="flex min-w-0 flex-col">
              <span className="flex items-center gap-2 text-xs font-semibold text-[#18161B]">
                {t(a.card)}
                <span className="font-normal text-[#18161B]/45">{t(a.when)}</span>
              </span>
              <span className="mt-0.5 line-clamp-1 text-xs text-[#18161B]/65">{t(a.text)}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Spent so far this week on the sample card, in USDC: the pharmacy on Thursday, then nothing,
// because Friday's electronics shop was refused.
const WEEK = [
  { day: "Mon", spent: 0 },
  { day: "Tue", spent: 0 },
  { day: "Wed", spent: 0 },
  { day: "Thu", spent: 4 },
  { day: "Fri", spent: 4 },
  { day: "Sat", spent: 4 },
  { day: "Sun", spent: 4 },
];
const LIMIT = 10;

function WeekChart() {
  const t = useT();
  return (
    <div className="h-60 w-full text-xs">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={WEEK} margin={{ top: 16, right: 12, bottom: 0, left: 12 }}>
          <defs>
            <linearGradient id="cfs-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2B78B8" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#2B78B8" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <XAxis
            dataKey="day"
            tickLine={false}
            axisLine={false}
            tick={{ fill: "#18161B88" }}
            tickFormatter={(day: string) => t(day)}
          />
          <YAxis hide domain={[0, LIMIT + 1]} />
          <ReferenceLine
            y={LIMIT}
            stroke="#18161B"
            strokeDasharray="4 4"
            strokeOpacity={0.5}
            label={{
              value: t("Limit 10.00"),
              position: "insideTopRight",
              fill: "#18161B99",
              fontSize: 11,
            }}
          />
          <Tooltip
            cursor={false}
            formatter={(v) => [`${Number(v).toFixed(2)} USDC`, t("Spent")]}
            labelFormatter={(day) => t(String(day))}
            contentStyle={{ borderRadius: 8, border: "1px solid #18161B1a", fontSize: 12 }}
          />
          <Area
            type="stepAfter"
            dataKey="spent"
            stroke="#2B78B8"
            strokeWidth={2}
            fill="url(#cfs-fill)"
            isAnimationActive
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function Label({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="mb-4 flex items-center gap-2 text-sm text-[#18161B]/55">
      {icon}
      {children}
    </span>
  );
}

function Title({ lead, rest }: { lead: string; rest: string }) {
  const t = useT();
  return (
    <h3 className="text-xl font-normal text-[#18161B]">
      {t(lead)} <span className="text-[#18161B]/50">{t(rest)}</span>
    </h3>
  );
}

function FeatureCard({
  icon,
  label,
  lead,
  rest,
  art,
}: {
  icon: ReactNode;
  label: string;
  lead: string;
  rest: string;
  art: ReactNode;
}) {
  const t = useT();
  return (
    <div className="relative flex min-h-[300px] flex-col gap-3 overflow-hidden border border-[#18161B]/10 bg-[#F4F0ED] p-6 pb-40">
      <Label icon={icon}>{t(label)}</Label>
      <h3 className="max-w-[18rem] text-lg font-normal text-[#18161B]">
        {t(lead)} <span className="text-[#18161B]/50">{t(rest)}</span>
      </h3>
      <div className="absolute bottom-0 right-0 h-28 w-40 overflow-hidden rounded-tl-xl border-8 border-b-0 border-r-0 border-white bg-white md:h-32 md:w-44">
        {art}
      </div>
      <a
        href={APP_URL}
        target="_blank"
        rel="noreferrer"
        aria-label={t("Open the app: {label}", { label: t(label) })}
        className="absolute bottom-2 right-2 z-10 flex items-center rounded-full border border-[#18161B]/10 bg-white p-3 transition hover:-rotate-45"
      >
        <ArrowRight className="h-4 w-4 text-[#18161B]" />
      </a>
    </div>
  );
}

export default function CombinedFeaturedSection() {
  const t = useT();
  return (
    <section className="bg-[#F4F0ED] px-5 py-24 sm:px-10 md:px-14">
      <style>{`
        @keyframes cfs-rise { from { opacity: 0; transform: scale(.94) } to { opacity: 1; transform: none } }
        .cfs-rise { opacity: 0; animation: cfs-rise .5s cubic-bezier(.22,1,.36,1) forwards }
        @keyframes cfs-dash { to { stroke-dashoffset: -8 } }
        .cfs-flow { animation: cfs-dash 1.2s linear infinite }
        @media (prefers-reduced-motion: reduce) { .cfs-rise { animation: none; opacity: 1 } .cfs-flow { animation: none } }
      `}</style>
      <div className="mx-auto grid max-w-7xl grid-cols-1 md:grid-cols-2">
        <div className="relative overflow-hidden border border-[#18161B]/10 bg-[#ECE6E1] p-6">
          <Label icon={<MapPin className="h-4 w-4" />}>{t("Cards abroad")}</Label>
          <Title
            lead="Send a card to family in another country."
            rest="It pays their shops there, from your account here."
          />
          <div className="relative mt-4">
            <div className="absolute left-1/2 top-12 z-10 flex -translate-x-1/2 items-center gap-2 rounded-md bg-white px-3 py-1 text-xs font-medium text-[#18161B]">
              <span className="h-2 w-2 rounded-full bg-[#2B78B8]" />
              {t("Mum's card, in Jakarta")}
            </div>
            <WorldMap />
          </div>
        </div>

        <div className="flex flex-col justify-between gap-6 border border-[#18161B]/10 bg-white/60 p-6">
          <div>
            <Label icon={<Bell className="h-4 w-4" />}>{t("Alerts")}</Label>
            <Title
              lead="Every payment, as it happens."
              rest="And every refusal, with the rule that stopped it."
            />
          </div>
          <div className="flex w-full items-center justify-center">
            <AlertFeed />
          </div>
        </div>

        <div className="space-y-4 border border-[#18161B]/10 bg-[#ECE6E1] p-6">
          <Label icon={<LineChart className="h-4 w-4" />}>{t("This week on Mum's card")}</Label>
          <Title
            lead="A limit that resets every week."
            rest="4.00 spent, 6.00 left, and the shop it refused cost nothing."
          />
          <WeekChart />
        </div>

        <div className="grid sm:grid-cols-2">
          <FeatureCard
            icon={<Wallet className="h-4 w-4" />}
            label="Pockets"
            lead="A card with its own balance."
            rest="Put an amount on it. It spends that and nothing more."
            art={
              <div className="flex h-full flex-col justify-end gap-1 p-3 text-[#18161B]">
                <span className="text-[10px] text-[#18161B]/50">{t("Trip pocket")}</span>
                <span className="text-lg font-medium tabular-nums">50.00</span>
                <span className="h-1.5 w-full rounded-full bg-[#2B78B8]/15">
                  <span className="block h-full w-3/5 rounded-full bg-[#2B78B8]" />
                </span>
              </div>
            }
          />
          <FeatureCard
            icon={<KeyRound className="h-4 w-4" />}
            label="Recovery"
            lead="Lose your phone, keep the account."
            rest="Trusted contacts agree, you wait, and a new key takes over."
            art={
              <div className="flex h-full flex-col justify-end gap-1.5 p-3 text-[10px] text-[#18161B]">
                {["Ana agreed", "Budi agreed", "Waiting for one more"].map((step, i) => (
                  <span key={step} className="flex items-center gap-1.5">
                    <span
                      className={`h-2 w-2 rounded-full ${i < 2 ? "bg-[#2B78B8]" : "bg-[#18161B]/20"}`}
                    />
                    {t(step)}
                  </span>
                ))}
              </div>
            }
          />
        </div>
      </div>
    </section>
  );
}
