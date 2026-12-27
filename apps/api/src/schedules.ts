// Standing orders: the owner asks Eldia to pay a fixed amount to one recipient once a period.
//
// A payment pushed on a schedule needs a key on the server, so the key it holds is a card's, and the
// card's rule is the order itself: one recipient, a per-payment limit and a period limit both equal
// to the amount, the period the order's. Whatever happens to this server or this file, that key can
// move at most `amount` to `to` once a period, because the network refuses anything else. The owner
// stops it for good by removing the card (the key then signs for nothing), or pauses it by freezing.
//
// Keys are sealed with AES-GCM under SCHEDULE_SECRET before they are written, and the row's seed is
// wiped when an order ends.

import { Database } from "bun:sqlite";
import { Buffer } from "node:buffer";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import {
  fromHex,
  i128,
  isStellarAddress,
  keyFromSeed,
  NETWORK,
  type RelayResult,
  relayCall,
  scAddr,
  toHex,
} from "@eldia/stellar";
import { dep, env } from "./env";
import { cardsOf, rulesOf } from "./reads";
import type { CardView } from "./shape";

export type Schedule = {
  id: string;
  /** The main account, whose owner set it up. */
  address: string;
  /** Where the card's rule lives: the main account or one of its pockets. */
  account: string;
  ruleId: number;
  name: string;
  to: string;
  /** Base units. */
  amount: bigint;
  periodSecs: number;
  /** Unix ms of the next attempt. */
  nextAt: number;
  status: "active" | "ended";
  createdAt: number;
};

export type Run = {
  scheduleId: string;
  at: number;
  ok: boolean;
  txHash: string | null;
  /** A refusal's `CardError` name, or why it was not sent. */
  code: string | null;
};

const MIN_PERIOD = 60;
/** After a refill the ledger's clock can trail ours by a few seconds. */
const SETTLE_MS = 15_000;
const RETRY_FROZEN_MS = 15 * 60_000;
const RETRY_FAILED_MS = 60 * 60_000;
// Not sent, or not known to be: try again soon. Even if it did land, the card's period limit
// refuses a second payment in the same period, so a quick retry cannot pay twice.
const RETRY_ERROR_MS = 60_000;

// --- sealing --------------------------------------------------------------------------------------

const secret = process.env.SCHEDULE_SECRET ?? "";
if (process.env.NODE_ENV === "production" && !secret) {
  throw new Error(
    "SCHEDULE_SECRET is required in production: standing-order keys are sealed with it",
  );
}
if (!secret) console.warn("SCHEDULE_SECRET unset: standing-order keys are sealed with a dev key.");

const aesKey = crypto.subtle.importKey(
  "raw",
  await crypto.subtle.digest("SHA-256", Buffer.from(`eldia-schedule:${secret || "dev-only"}`)),
  "AES-GCM",
  false,
  ["encrypt", "decrypt"],
);

export async function seal(seed: Uint8Array): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey, seed);
  return `${toHex(iv)}.${toHex(new Uint8Array(ct))}`;
}

export async function unseal(sealed: string): Promise<Uint8Array> {
  const [iv = "", ct = ""] = sealed.split(".");
  const pt = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromHex(iv) },
    await aesKey,
    fromHex(ct),
  );
  return new Uint8Array(pt);
}

// --- storage --------------------------------------------------------------------------------------

type Row = {
  id: string;
  address: string;
  account: string;
  rule_id: number;
  name: string;
  to_addr: string;
  amount: string;
  period_secs: number;
  next_at: number;
  status: "active" | "ended";
  created_at: number;
  sealed: string | null;
};

const fromRow = (r: Row): Schedule => ({
  id: r.id,
  address: r.address,
  account: r.account,
  ruleId: r.rule_id,
  name: r.name,
  to: r.to_addr,
  amount: BigInt(r.amount),
  periodSecs: r.period_secs,
  nextAt: r.next_at,
  status: r.status,
  createdAt: r.created_at,
});

export function openStore(path: string) {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path, { create: true });
  db.run("PRAGMA journal_mode = WAL");
  db.run(`CREATE TABLE IF NOT EXISTS schedules (
    id TEXT PRIMARY KEY, address TEXT NOT NULL, account TEXT NOT NULL, rule_id INTEGER NOT NULL,
    name TEXT NOT NULL, to_addr TEXT NOT NULL, amount TEXT NOT NULL, period_secs INTEGER NOT NULL,
    next_at INTEGER NOT NULL, status TEXT NOT NULL, created_at INTEGER NOT NULL, sealed TEXT)`);
  db.run(`CREATE TABLE IF NOT EXISTS runs (
    schedule_id TEXT NOT NULL, at INTEGER NOT NULL, ok INTEGER NOT NULL, tx_hash TEXT, code TEXT)`);
  return {
    insert(s: Schedule, sealed: string) {
      db.query(
        "INSERT INTO schedules VALUES ($id,$address,$account,$rule,$name,$to,$amount,$period,$next,$status,$created,$sealed)",
      ).run({
        $id: s.id,
        $address: s.address,
        $account: s.account,
        $rule: s.ruleId,
        $name: s.name,
        $to: s.to,
        $amount: s.amount.toString(),
        $period: s.periodSecs,
        $next: s.nextAt,
        $status: s.status,
        $created: s.createdAt,
        $sealed: sealed,
      });
    },
    get: (id: string) => {
      const r = db.query<Row, [string]>("SELECT * FROM schedules WHERE id = ?").get(id);
      return r ? { schedule: fromRow(r), sealed: r.sealed } : null;
    },
    forAddress: (address: string) =>
      db
        .query<Row, [string]>("SELECT * FROM schedules WHERE address = ? ORDER BY created_at DESC")
        .all(address)
        .map(fromRow),
    activeFor: (account: string, ruleId: number) =>
      db
        .query<Row, [string, number]>(
          "SELECT * FROM schedules WHERE account = ? AND rule_id = ? AND status = 'active'",
        )
        .all(account, ruleId)
        .map(fromRow),
    due: (now: number) =>
      db
        .query<Row, [number]>(
          "SELECT * FROM schedules WHERE status = 'active' AND next_at <= ? ORDER BY next_at",
        )
        .all(now)
        .map((r) => ({ schedule: fromRow(r), sealed: r.sealed })),
    setNext: (id: string, nextAt: number) =>
      db.query("UPDATE schedules SET next_at = ? WHERE id = ?").run(nextAt, id),
    end: (id: string) =>
      db.query("UPDATE schedules SET status = 'ended', sealed = NULL WHERE id = ?").run(id),
    addRun(r: Run) {
      db.query("INSERT INTO runs VALUES (?,?,?,?,?)").run(
        r.scheduleId,
        r.at,
        r.ok ? 1 : 0,
        r.txHash,
        r.code,
      );
    },
    /** Every payment that went through, not only the latest few. */
    paid: (id: string) =>
      db
        .query<{ n: number }, [string]>(
          "SELECT COUNT(*) AS n FROM runs WHERE schedule_id = ? AND ok = 1",
        )
        .get(id)?.n ?? 0,
    runs: (id: string, limit = 12): Run[] =>
      db
        .query<
          {
            schedule_id: string;
            at: number;
            ok: number;
            tx_hash: string | null;
            code: string | null;
          },
          [string, number]
        >("SELECT * FROM runs WHERE schedule_id = ? ORDER BY at DESC LIMIT ?")
        .all(id, limit)
        .map((r) => ({
          scheduleId: r.schedule_id,
          at: r.at,
          ok: r.ok === 1,
          txHash: r.tx_hash,
          code: r.code,
        })),
  };
}

export type Store = ReturnType<typeof openStore>;

const store: Store = openStore(
  process.env.SCHEDULES_DB_PATH === ":memory:" || process.env.NODE_ENV === "test"
    ? ":memory:"
    : (process.env.SCHEDULES_DB_PATH ?? `${import.meta.dir}/../data/schedules.db`),
);
export const schedules = store;

// --- the rule is the order ------------------------------------------------------------------------

export type Order = {
  cardKey: string;
  to: string;
  amount: bigint;
  periodSecs: number;
  /** Unix ms of the first payment, when the owner chose a day for it rather than now. */
  startsAt?: number;
};

/** How far ahead a first payment can be set: a year, so a typo does not park an order forever. */
export const MAX_START_AHEAD_MS = 366 * 86_400_000;

/**
 * Why this card cannot carry this order, or null when its rule says exactly the order: this card
 * key, USDC, this recipient only, no shop categories, no approvers, and the amount as both its
 * per-payment and its period limit, refilling every `periodSecs`.
 */
export function orderMismatch(card: CardView | undefined, o: Order): string | null {
  if (!card) return "no such card on that account";
  if (card.cardKey !== o.cardKey) return "that key is not this card's";
  if (card.merchants.length !== 1 || card.merchants[0] !== o.to || card.categories.length > 0) {
    return "the card must pay that recipient and nobody else";
  }
  if (card.approvers.length > 0) return "a card that needs approval cannot pay on its own";
  if (BigInt(card.limits.perTx) !== o.amount || BigInt(card.limits.period) !== o.amount) {
    return "the card's limits must be the amount, per payment and per period";
  }
  if (card.limits.periodSecs !== o.periodSecs) return "the card's period must be the order's";
  if (o.periodSecs < MIN_PERIOD) return `the period is at least ${MIN_PERIOD} seconds`;
  if (card.validUntilLedger !== null) return "a card that expires cannot carry a standing order";
  return null;
}

/** The body of `POST /account/:address/schedules`, or why it is not one. */
export function parseOrder(
  body: unknown,
  address: string,
  now = Date.now(),
): string | { account: string; ruleId: number; seed: Uint8Array; order: Order } {
  const b = (body ?? {}) as Record<string, unknown>;
  const account = typeof b.account === "string" ? b.account : address;
  const ruleId = b.ruleId;
  if (typeof ruleId !== "number" || !Number.isSafeInteger(ruleId) || ruleId < 1) {
    return "ruleId is a card's";
  }
  if (typeof b.seed !== "string" || !/^[0-9a-f]{64}$/.test(b.seed)) {
    return "seed is the card key, 64 hex";
  }
  if (typeof b.to !== "string" || !isStellarAddress(b.to)) return "to is a Stellar address";
  if (typeof b.amount !== "string" || !/^[1-9]\d*$/.test(b.amount)) {
    return "amount is base units above 0";
  }
  if (typeof b.periodSecs !== "number" || !Number.isSafeInteger(b.periodSecs)) {
    return "periodSecs is whole seconds";
  }
  let startsAt: number | undefined;
  if (b.startsAt !== undefined) {
    if (typeof b.startsAt !== "number" || !Number.isSafeInteger(b.startsAt) || b.startsAt <= 0) {
      return "startsAt is unix milliseconds";
    }
    if (b.startsAt > now + MAX_START_AHEAD_MS) return "startsAt is at most a year ahead";
    startsAt = b.startsAt;
  }
  const seed = fromHex(b.seed);
  return {
    account,
    ruleId,
    seed,
    order: {
      cardKey: toHex(keyFromSeed(seed).publicKey),
      to: b.to,
      amount: BigInt(b.amount),
      periodSecs: b.periodSecs,
      ...(startsAt === undefined ? {} : { startsAt }),
    },
  };
}

export const readCard = async (account: string, ruleId: number) =>
  (await cardsOf(account, await rulesOf(account))).find((c) => c.ruleId === ruleId);

// --- paying ---------------------------------------------------------------------------------------

export type Pay = (s: Schedule, seed: Uint8Array) => Promise<RelayResult>;

/** Through the relayer's own routes, so a standing order passes the same checks as any card. */
export const payThroughRelay: Pay = (s, seed) =>
  relayCall(
    `http://127.0.0.1:${env.port}`,
    {
      contract: dep.usdc_sac,
      fn: "transfer",
      args: [scAddr(s.account), scAddr(s.to), i128(s.amount)],
    },
    {
      account: s.account,
      ruleId: s.ruleId,
      keys: [keyFromSeed(seed)],
      verifier: dep.verifier_ed25519,
    },
    NETWORK.passphrase,
  );

export type Deps = {
  store: Store;
  pay: Pay;
  read: (account: string, ruleId: number) => Promise<CardView | undefined>;
  now: () => number;
};

const live: Deps = { store, pay: payThroughRelay, read: readCard, now: Date.now };

/** When to try next: the card's next refill, read back from the chain. */
function afterRefill(card: CardView | undefined, s: Schedule, now: number): number {
  const refill = card?.resetsAt ? card.resetsAt * 1000 : now + s.periodSecs * 1000;
  return Math.max(refill, now) + SETTLE_MS;
}

/**
 * One attempt. The card is read first: gone means the owner removed it and the order ends; frozen
 * means it waits. Then the payment, and the card read again to place the next attempt at its
 * refill, so the schedule follows the chain's window rather than this server's clock.
 */
export async function runOnce(s: Schedule, sealed: string | null, d: Deps = live): Promise<Run> {
  const now = d.now();
  const record = (r: Omit<Run, "scheduleId" | "at">, next: number | null): Run => {
    const run = { scheduleId: s.id, at: now, ...r };
    d.store.addRun(run);
    if (next === null) d.store.end(s.id);
    else d.store.setNext(s.id, next);
    return run;
  };
  if (!sealed) return record({ ok: false, txHash: null, code: "NoKey" }, null);
  const before = await d.read(s.account, s.ruleId).catch(() => "unread" as const);
  if (before === "unread") {
    return record({ ok: false, txHash: null, code: "Unreadable" }, now + RETRY_ERROR_MS);
  }
  if (!before) return record({ ok: false, txHash: null, code: "CardRemoved" }, null);
  if (before.frozen)
    return record({ ok: false, txHash: null, code: "Frozen" }, now + RETRY_FROZEN_MS);

  const r = await d.pay(s, await unseal(sealed));
  if (r.ok) {
    const after = await d.read(s.account, s.ruleId).catch(() => undefined);
    return record({ ok: true, txHash: r.hash, code: null }, afterRefill(after, s, d.now()));
  }
  if ("refused" in r) {
    const code = r.refused.code;
    // Already paid this period: wait for the refill rather than trying again and again.
    if (code === "PeriodLimitExceeded") {
      return record({ ok: false, txHash: null, code }, afterRefill(before, s, now));
    }
    if (code === "Frozen") {
      return record({ ok: false, txHash: null, code }, now + RETRY_FROZEN_MS);
    }
    return record({ ok: false, txHash: null, code }, now + RETRY_FAILED_MS);
  }
  return record({ ok: false, txHash: null, code: r.error.slice(0, 120) }, now + RETRY_ERROR_MS);
}

const running = new Set<string>();

/** Every order that is due, one after another (the relayer sends one transaction at a time). */
export async function tick(d: Deps = live): Promise<Run[]> {
  const runs: Run[] = [];
  for (const { schedule, sealed } of d.store.due(d.now())) {
    if (running.has(schedule.id)) continue;
    running.add(schedule.id);
    try {
      runs.push(await runOnce(schedule, sealed, d));
    } finally {
      running.delete(schedule.id);
    }
  }
  return runs;
}

export function startScheduler(everyMs = Number(process.env.SCHEDULE_TICK_MS ?? 30_000)) {
  const timer = setInterval(() => {
    tick().catch((e) => console.error("standing orders:", e));
  }, everyMs);
  return () => clearInterval(timer);
}
