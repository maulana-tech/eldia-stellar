// What the API has read of an account's events, kept on disk so that history outlives the RPC.
//
// The RPC keeps seven days of events. Every event the API reads is written here with the ledger it
// has read up to, so a later read starts from there and an account's activity is whatever the API
// has seen of it, however old. Nothing here is the truth: it is a copy of what the chain said, and
// deleting the file only loses what is older than the RPC's window.

import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { rpc } from "@stellar/stellar-sdk";
import { Contract, xdr } from "@stellar/stellar-sdk";

/** The fields of an event that `reads.ts` uses, as they come back from the RPC. */
export type StoredEvent = Pick<
  rpc.Api.EventResponse,
  "id" | "ledger" | "ledgerClosedAt" | "txHash" | "contractId" | "topic" | "value"
>;

export type EventStore = {
  read(key: string): { to: number; events: StoredEvent[] } | null;
  write(key: string, to: number, fresh: StoredEvent[]): void;
  keys(): string[];
};

/** In memory: for tests, and when `EVENTS_DB_PATH` is `:memory:`. */
export function memoryStore(): EventStore {
  const m = new Map<string, { to: number; events: StoredEvent[] }>();
  return {
    read: (k) => m.get(k) ?? null,
    write(k, to, fresh) {
      const had = m.get(k)?.events ?? [];
      const ids = new Set(had.map((e) => e.id));
      m.set(k, { to, events: [...had, ...fresh.filter((e) => !ids.has(e.id))] });
    },
    keys: () => [...m.keys()],
  };
}

export function sqliteStore(path: string): EventStore {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path, { create: true });
  db.run("PRAGMA journal_mode = WAL");
  db.run("CREATE TABLE IF NOT EXISTS scanned (key TEXT PRIMARY KEY, upto INTEGER NOT NULL)");
  db.run(`CREATE TABLE IF NOT EXISTS events (
    key TEXT NOT NULL, id TEXT NOT NULL, ledger INTEGER NOT NULL, closed_at TEXT NOT NULL,
    tx_hash TEXT NOT NULL, contract TEXT, topics TEXT NOT NULL, value TEXT NOT NULL,
    PRIMARY KEY (key, id))`);
  const upto = db.query<{ upto: number }, [string]>("SELECT upto FROM scanned WHERE key = ?");
  const rows = db.query<
    {
      id: string;
      ledger: number;
      closed_at: string;
      tx_hash: string;
      contract: string | null;
      topics: string;
      value: string;
    },
    [string]
  >(
    "SELECT id, ledger, closed_at, tx_hash, contract, topics, value FROM events WHERE key = ? ORDER BY ledger, id",
  );
  const insert = db.prepare(
    "INSERT OR IGNORE INTO events (key, id, ledger, closed_at, tx_hash, contract, topics, value) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
  );
  const mark = db.prepare(
    "INSERT INTO scanned (key, upto) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET upto = excluded.upto",
  );
  const write = db.transaction((key: string, to: number, fresh: StoredEvent[]) => {
    for (const e of fresh) {
      insert.run(
        key,
        e.id,
        e.ledger,
        e.ledgerClosedAt,
        e.txHash,
        e.contractId ? e.contractId.contractId() : null,
        JSON.stringify(e.topic.map((t) => t.toXDR("base64"))),
        e.value.toXDR("base64"),
      );
    }
    mark.run(key, to);
  });
  return {
    read(key) {
      const u = upto.get(key);
      if (!u) return null;
      const events = rows.all(key).map(
        (r): StoredEvent => ({
          id: r.id,
          ledger: r.ledger,
          ledgerClosedAt: r.closed_at,
          txHash: r.tx_hash,
          contractId: r.contract ? new Contract(r.contract) : undefined,
          topic: (JSON.parse(r.topics) as string[]).map((t) => xdr.ScVal.fromXDR(t, "base64")),
          value: xdr.ScVal.fromXDR(r.value, "base64"),
        }),
      );
      return { to: u.upto, events };
    },
    write: (key, to, fresh) => write(key, to, fresh),
    keys: () =>
      db
        .query<{ key: string }, []>("SELECT key FROM scanned")
        .all()
        .map((r) => r.key),
  };
}
