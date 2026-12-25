import { type ActivityEntry, cardHref, type IssuedCard, type Merchant, spendable } from "./api";
import { cardSpending, type DayTotal } from "./spending";

/**
 * A card counts as an agent's when every place it may pay is a software service: its categories
 * are only `software`, or each merchant on its list is. A card that may also pay a shop, or any
 * address at all, is a person's card and stays off this screen.
 */
export function isAgentCard(card: IssuedCard, merchants: readonly Merchant[]): boolean {
  const cats = card.categories;
  const shops = card.merchants;
  if (cats.length === 0 && shops.length === 0) return false;
  if (cats.some((c) => c !== "software")) return false;
  return shops.every((a) => merchants.find((m) => m.address === a)?.category === "software");
}

export type AgentRow = {
  ruleId: number;
  /** Its card page. */
  href: string;
  name: string;
  frozen: boolean;
  today: bigint;
  week: bigint;
  left: bigint;
  topService: string | null;
};

export type ServiceRow = { address: string; name: string | null; byDay: DayTotal[]; total: bigint };

/**
 * Every agent card side by side, and what each service was paid per day across them, from the
 * same transfer events the card pages read. Days are the last seven UTC days, oldest first.
 */
export function agentReport(
  cards: readonly IssuedCard[],
  merchants: readonly Merchant[],
  entries: readonly ActivityEntry[],
  now: number,
): { agents: AgentRow[]; services: ServiceRow[]; days: string[]; week: bigint; today: bigint } {
  const agents = cards.filter((c) => isAgentCard(c, merchants));
  const services = new Map<string, ServiceRow>();
  let days: string[] = [];
  const rows = agents.map((c) => {
    const s = cardSpending(entries, c.ruleId, now, c.account);
    days = s.byDay.map((d) => d.day);
    for (const e of entries) {
      if (e.direction !== "out" || e.card?.ruleId !== c.ruleId) continue;
      if (c.account && e.card.account && e.card.account !== c.account) continue;
      const day = new Date(Date.parse(e.at)).toISOString().slice(0, 10);
      const row = services.get(e.counterparty) ?? {
        address: e.counterparty,
        name: e.counterpartyName,
        byDay: s.byDay.map((d) => ({ day: d.day, total: 0n })),
        total: 0n,
      };
      const slot = row.byDay.find((d) => d.day === day);
      if (slot) {
        slot.total += BigInt(e.amount);
        row.total += BigInt(e.amount);
      }
      services.set(e.counterparty, row);
    }
    const today = s.byDay[s.byDay.length - 1]?.total ?? 0n;
    const week = s.byDay.reduce((sum, d) => sum + d.total, 0n);
    return {
      ruleId: c.ruleId,
      href: cardHref(c),
      name: c.name,
      frozen: c.frozen,
      today,
      week,
      left: spendable(c),
      topService: s.byPayee[0]
        ? (s.byPayee[0].name ??
          `${s.byPayee[0].address.slice(0, 4)}…${s.byPayee[0].address.slice(-4)}`)
        : null,
    };
  });
  return {
    agents: rows,
    services: [...services.values()]
      .filter((r) => r.total > 0n)
      .sort((a, b) => (a.total === b.total ? 0 : a.total > b.total ? -1 : 1)),
    days,
    week: rows.reduce((s, r) => s + r.week, 0n),
    today: rows.reduce((s, r) => s + r.today, 0n),
  };
}

const DAY_MS = 86_400_000;
const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export type AgentDaySeries = {
  /** `<account>.<ruleId>`: rule ids repeat across pockets. */
  key: string;
  name: string;
  byDay: DayTotal[];
  total: bigint;
};

export type AgentDaily = {
  /** UTC days, oldest first, today last, empty days kept. */
  days: string[];
  series: AgentDaySeries[];
  /** All agents together, per day. */
  totals: bigint[];
  /** The largest day, for the chart's scale. */
  peak: bigint;
  /** Agent cards whose budget refills every day, their limits added: what the agents could spend in one day. */
  dailyLimit: bigint | null;
};

/**
 * What every agent card spent per UTC day over the last `span` days, one series per card, from the
 * transfer events the card policy attributed to it. A card's payments are matched by account and
 * rule id together, so a pocket card and a main-account card with the same rule id stay apart.
 */
export function agentDaily(
  cards: readonly IssuedCard[],
  merchants: readonly Merchant[],
  entries: readonly ActivityEntry[],
  now: number,
  span: number,
): AgentDaily {
  const days: string[] = [];
  for (let i = span - 1; i >= 0; i--) days.push(dayOf(now - i * DAY_MS));
  const index = new Map(days.map((d, i) => [d, i]));
  const agents = cards.filter((c) => isAgentCard(c, merchants));
  const series = agents.map((c) => {
    const byDay = days.map((day) => ({ day, total: 0n }));
    let total = 0n;
    for (const e of entries) {
      if (e.direction !== "out" || !e.card || e.card.ruleId !== c.ruleId) continue;
      if (c.account && e.card.account && e.card.account !== c.account) continue;
      const i = index.get(dayOf(Date.parse(e.at)));
      if (i === undefined) continue;
      const amount = BigInt(e.amount);
      byDay[i].total += amount;
      total += amount;
    }
    return { key: `${c.account ?? ""}.${c.ruleId}`, name: c.name, byDay, total };
  });
  const totals = days.map((_, i) => series.reduce((s, a) => s + a.byDay[i].total, 0n));
  // biome-ignore lint/complexity/useMathMinMax: bigints, which Math.max does not take.
  const peak = totals.reduce((m, v) => (v > m ? v : m), 0n);
  const daily = agents.filter((c) => c.limits.periodSecs === 86_400);
  const dailyLimit =
    daily.length === 0 ? null : daily.reduce((s, c) => s + BigInt(c.limits.period), 0n);
  return { days, series, totals, peak, dailyLimit };
}
