import { MERCHANTS, scAddr, scSym, scU32 } from "@eldia/stellar";
import { type rpc, scValToNative, type xdr } from "@stellar/stellar-sdk";
import { read, server } from "./chain";
import { dep } from "./env";
import { type EventStore, memoryStore, type StoredEvent, sqliteStore } from "./eventStore";
import {
  type CardChange,
  type CardView,
  cardChange,
  cardPolicyOf,
  cardView,
  type NativeCard,
  type NativeRule,
  type Routed,
  type Spend,
  type Transfer,
} from "./shape";

/** Rule ids are never reused and a removed rule leaves a gap, so the count alone does not say
 *  which ids exist. Reading past the count by this many covers a few removals. */
const ID_SLACK = 8;

export async function rulesOf(account: string): Promise<NativeRule[]> {
  const count = Number(await read(account, "get_context_rules_count", []));
  const ids = Array.from({ length: count + ID_SLACK }, (_, i) => i);
  const found = await Promise.all(
    ids.map((id) =>
      read(account, "get_context_rule", [scU32(id)]).then(
        (r) => r as NativeRule,
        () => null,
      ),
    ),
  );
  return found.filter((r): r is NativeRule => r !== null).slice(0, count);
}

export async function cardsOf(account: string, rules: NativeRule[]): Promise<CardView[]> {
  const now = Math.floor(Date.now() / 1000);
  const views = await Promise.all(
    rules.map(async (rule) => {
      // Each card is read from the policy its own rule names.
      const policy = cardPolicyOf(rule, dep.usdc_sac, CARD_POLICIES());
      if (!policy) return null;
      const [card, available] = await Promise.all([
        read(policy, "card", [scAddr(account), scU32(rule.id)]),
        read(policy, "available", [scAddr(account), scU32(rule.id)]),
      ]);
      return card
        ? { ...cardView(rule, card as NativeCard, available as bigint, now), policy }
        : null;
    }),
  );
  return views.filter((v): v is CardView => v !== null);
}

/** The card policies a card may name: the current one, and the one before `merchant_pay`. */
export const CARD_POLICIES = () => [dep.card_policy, dep.card_policy_previous] as const;

const CHANGE_EVENTS = ["card_issued", "card_frozen", "card_limits_set", "card_removed"];

/** Names for the addresses this product knows: the registry's merchants. */
export const merchantNames = new Map(MERCHANTS.map((m) => [m.address, m.name]));

type RawEvent = rpc.Api.EventResponse;

/** The RPC scans about this many ledgers per request, whatever the limit. */
const SPAN = 10_000;
const PAGE = 200;

/** Every matching event in [from, to), pages followed. */
async function scan(filters: rpc.Api.EventFilter[], from: number, to: number): Promise<RawEvent[]> {
  const out: RawEvent[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 20; page++) {
    const res = cursor
      ? await server.getEvents({ filters, cursor, limit: PAGE })
      : await server.getEvents({ filters, startLedger: from, endLedger: to, limit: PAGE });
    out.push(...res.events);
    if (res.events.length < PAGE) break;
    cursor = res.cursor;
  }
  return out.filter((e) => e.ledger >= from && e.ledger < to);
}

/**
 * Events for one account: everything the API has read of it, and the ledgers since.
 *
 * A single walk from the oldest ledger takes thirteen sequential requests, about four seconds, so
 * the window is cut into spans read in parallel. What has been read is kept per account in
 * `eventStore` (SQLite at `EVENTS_DB_PATH`), and the next read only covers ledgers since then. So
 * an account's history reaches back past the RPC's seven days to when the API first read it, and
 * `startIndexer` keeps reading every account it knows, so a quiet week is not missed either.
 */
const store: EventStore =
  process.env.EVENTS_DB_PATH === ":memory:" || process.env.NODE_ENV === "test"
    ? memoryStore()
    : sqliteStore(process.env.EVENTS_DB_PATH ?? "data/events.db");

export async function events(key: string, filters: rpc.Api.EventFilter[]): Promise<StoredEvent[]> {
  const health = await server.getHealth();
  const latest = health.latestLedger + 1;
  const kept = store.read(key);
  // A gap the RPC no longer holds cannot be read; the history then resumes at its oldest ledger.
  const from = Math.max(kept?.to ?? 0, health.oldestLedger + 1);
  const spans: [number, number][] = [];
  for (let a = from; a < latest; a += SPAN) spans.push([a, Math.min(a + SPAN, latest)]);
  const fresh = (await Promise.all(spans.map(([a, b]) => scan(filters, a, b)))).flat();
  store.write(key, latest, fresh);
  const ids = new Set((kept?.events ?? []).map((e) => e.id));
  return [...(kept?.events ?? []), ...fresh.filter((e) => !ids.has(e.id))];
}

/**
 * Every account the API has ever read, read again every `everyMs` (well inside the RPC's seven
 * days), so its history has no gap even if nobody opens the app for a week.
 */
export function startIndexer(everyMs = 6 * 60 * 60_000): () => void {
  const sweep = async () => {
    // Pools are kept in the same file under `pool:`; `market.ts` reads those.
    for (const account of store.keys().filter((k) => !k.startsWith("pool:")))
      await historyOf(account).catch(() => {});
  };
  const timer = setInterval(() => void sweep(), everyMs);
  return () => clearInterval(timer);
}

const b64 = (v: xdr.ScVal) => v.toXDR("base64");

/** Every USDC and EURC transfer into or out of `account` in the RPC's window, and which card paid. */
export async function historyOf(
  account: string,
): Promise<{ transfers: Transfer[]; spends: Spend[]; routed: Routed[]; changes: CardChange[] }> {
  const t = b64(scSym("transfer"));
  const a = b64(scAddr(account));
  const evs = await events(account, [
    {
      type: "contract",
      contractIds: [dep.usdc_sac, dep.eurc_sac],
      // A SAC's transfer has four topics (the asset last); Soroswap's EURC, a plain token, three.
      topics: [
        [t, a, "*", "*"],
        [t, "*", a, "*"],
        [t, a, "*"],
        [t, "*", a],
      ],
    },
    {
      type: "contract",
      contractIds: [...CARD_POLICIES()],
      topics: [[b64(scSym("card_spent")), a, "*"]],
    },
    {
      // What the owner did to the cards, for each card's history.
      type: "contract",
      contractIds: [...CARD_POLICIES()],
      topics: CHANGE_EVENTS.map((n) => [b64(scSym(n)), a, "*"]),
    },
    {
      type: "contract",
      contractIds: [dep.merchant_pay],
      topics: [[b64(scSym("merchant_paid")), a, "*"]],
    },
  ]);
  const transfers: Transfer[] = [];
  const spends: Spend[] = [];
  const routed: Routed[] = [];
  const changes: CardChange[] = [];
  const policies: readonly string[] = CARD_POLICIES();
  for (const ev of evs) {
    const topics = ev.topic.map((x) => scValToNative(x));
    const contract = ev.contractId?.contractId();
    if ((contract === dep.usdc_sac || contract === dep.eurc_sac) && topics[0] === "transfer") {
      const value = scValToNative(ev.value) as bigint | { amount: bigint };
      transfers.push({
        id: ev.id,
        txHash: ev.txHash,
        ledger: ev.ledger,
        at: ev.ledgerClosedAt,
        from: String(topics[1]),
        to: String(topics[2]),
        amount: typeof value === "bigint" ? value : value.amount,
        asset: contract === dep.eurc_sac ? "EURC" : "USDC",
      });
    } else if (contract && policies.includes(contract) && topics[0] === "card_spent") {
      spends.push({ txHash: ev.txHash, ruleId: Number(topics[2]) });
    } else if (
      contract &&
      policies.includes(contract) &&
      CHANGE_EVENTS.includes(String(topics[0]))
    ) {
      const c = cardChange(
        String(topics[0]),
        Number(topics[2]),
        (scValToNative(ev.value) ?? {}) as Record<string, unknown>,
        { id: ev.id, txHash: ev.txHash, ledger: ev.ledger, at: ev.ledgerClosedAt },
      );
      if (c) changes.push(c);
    } else if (contract === dep.merchant_pay && topics[0] === "merchant_paid") {
      routed.push({ txHash: ev.txHash, merchant: String(topics[2]) });
    }
  }
  changes.sort((x, y) => y.ledger - x.ledger || (x.id < y.id ? 1 : -1));
  return { transfers, spends, routed, changes };
}
