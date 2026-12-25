import { PAID_SERVICES } from "@eldia/stellar";
import { isAgentCard } from "./agents";
import { type ActivityEntry, type IssuedCard, type Merchant, type Notice, spendable } from "./api";
import { type CardStatus, cardStatus, latestPayments, paidBy } from "./overview";
import { cardSpending } from "./spending";

/**
 * The agent map, top to bottom: where the money is (the account, and each pocket an agent card
 * lives in), each agent card, its latest payments and refusals, and the services those cards may
 * pay. Every edge is a fact the chain holds: a card's rule lives on that account, and a service is
 * on that card's list. Nothing here is drawn from what an agent says about itself.
 */

export type MapSource = { address: string; kind: "account" | "pocket"; balance: bigint | null };

export type MapEvent = {
  key: string;
  kind: "paid" | "refused";
  /** Base units for a payment; null for a refusal, which moved nothing. */
  amount: bigint | null;
  /** Who was paid, or what the refusal said. */
  label: string;
  /** Unix ms. */
  at: number;
  txHash: string | null;
};

export type MapAgent = {
  /** `<account>.<ruleId>`: a card is the pair, since rule ids repeat across pockets. */
  id: string;
  card: IssuedCard;
  /** Where its rule lives. */
  home: string;
  status: CardStatus;
  today: bigint;
  week: bigint;
  left: bigint;
  /** The newest first: at most two, as the map shows them. */
  events: MapEvent[];
  refused: number;
  /** Addresses of the services it may pay. */
  services: string[];
};

export type MapService = {
  address: string;
  name: string;
  paidThisWeek: bigint;
  /** One answer's price, for the paid APIs the relayer serves. */
  price: bigint | null;
  /** Whether any agent card here may pay it. A paid API none may pay is still drawn, unlinked. */
  open: boolean;
};

export type AgentMap = { sources: MapSource[]; agents: MapAgent[]; services: MapService[] };

export const agentId = (home: string, ruleId: number) => `${home}.${ruleId}`;

export function agentMap(input: {
  account: string;
  balance: bigint | null;
  pockets: readonly { address: string; balance: bigint }[];
  cards: readonly IssuedCard[];
  merchants: readonly Merchant[];
  entries: readonly ActivityEntry[];
  notices: readonly Notice[];
  now: number;
}): AgentMap {
  const { account, cards, merchants, entries, notices, now } = input;
  const nameOf = (a: string) =>
    merchants.find((m) => m.address === a)?.name ?? `${a.slice(0, 4)}…${a.slice(-4)}`;

  const agents: MapAgent[] = cards
    .filter((c) => isAgentCard(c, merchants))
    .map((card) => {
      const home = card.account ?? account;
      const s = cardSpending(entries, card.ruleId, now, card.account);
      const paid: MapEvent[] = latestPayments(card, entries, 2).map((e) => ({
        key: e.id,
        kind: "paid",
        amount: BigInt(e.amount),
        label: e.counterpartyName ?? nameOf(e.counterparty),
        at: Date.parse(e.at),
        txHash: e.txHash,
      }));
      // A notice carries a rule id and no account, so it can only be placed on a card of the main
      // account: a pocket card with the same rule id is a different card.
      const refusals =
        home === account
          ? notices.filter((n) => n.kind === "refused" && n.ruleId === card.ruleId)
          : [];
      const refused: MapEvent[] = refusals.map((n) => ({
        key: n.id,
        kind: "refused",
        amount: null,
        label: n.title,
        at: n.at,
        txHash: null,
      }));
      const services = card.merchants.length
        ? [...card.merchants]
        : merchants.filter((m) => m.category === "software").map((m) => m.address);
      return {
        id: agentId(home, card.ruleId),
        card,
        home,
        status: cardStatus(card),
        today: s.byDay[s.byDay.length - 1]?.total ?? 0n,
        week: s.byDay.reduce((sum, d) => sum + d.total, 0n),
        left: spendable(card),
        events: [...paid, ...refused].sort((a, b) => b.at - a.at).slice(0, 2),
        refused: refusals.length,
        services,
      };
    });

  const homes = new Set(agents.map((a) => a.home));
  const sources: MapSource[] = [
    { address: account, kind: "account", balance: input.balance },
    ...input.pockets
      .filter((p) => homes.has(p.address))
      .map((p) => ({ address: p.address, kind: "pocket" as const, balance: p.balance })),
  ];

  const weekAgo = now - 7 * 86_400_000;
  const allowed = new Set(agents.flatMap((a) => a.services));
  // Every paid API is on the map once there is an agent card, linked or not, so a card that may
  // pay one of them is seen beside the ones it may not.
  const catalogue = agents.length ? PAID_SERVICES.map((s) => s.payTo) : [];
  const services: MapService[] = [...new Set([...allowed, ...catalogue])].map((address) => ({
    address,
    name: nameOf(address),
    price: PAID_SERVICES.find((s) => s.payTo === address)?.price ?? null,
    open: allowed.has(address),
    paidThisWeek: entries
      .filter(
        (e) =>
          e.counterparty === address &&
          Date.parse(e.at) >= weekAgo &&
          agents.some((a) => paidBy(a.card, e)),
      )
      .reduce((sum, e) => sum + BigInt(e.amount), 0n),
  }));

  return { sources, agents, services };
}
