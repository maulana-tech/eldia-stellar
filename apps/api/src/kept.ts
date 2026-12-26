import { Database } from "bun:sqlite";

/**
 * What the API keeps between restarts that is not on chain: approval requests waiting for the
 * owner, recovery requests waiting for contacts, notices, and push subscriptions.
 *
 * Each module keeps its working copy in a Map, as before, and writes each record here when it
 * changes; on start it reads them back. Records are JSON, one row per (kind, id). Nothing here can
 * move money: requests hold signatures, never keys, and the chain checks them again when they are
 * sent. Losing the file only means a waiting request is asked again.
 *
 * `STATE_DB_PATH`, default `apps/api/data/state.db`; memory under `bun test` or with `:memory:`.
 */

export type Kept = {
  put(kind: string, id: string, value: unknown): void;
  drop(kind: string, id: string): void;
  all<T>(kind: string): T[];
};

export function openKept(path: string): Kept {
  const db = new Database(path, { create: true });
  db.run("PRAGMA journal_mode = WAL");
  db.run(`CREATE TABLE IF NOT EXISTS kept (
    kind TEXT NOT NULL, id TEXT NOT NULL, body TEXT NOT NULL, at INTEGER NOT NULL,
    PRIMARY KEY (kind, id))`);
  const put = db.query("INSERT OR REPLACE INTO kept VALUES (?, ?, ?, ?)");
  const drop = db.query("DELETE FROM kept WHERE kind = ? AND id = ?");
  const all = db.query<{ body: string }, [string]>(
    "SELECT body FROM kept WHERE kind = ? ORDER BY at",
  );
  return {
    put: (kind, id, value) => put.run(kind, id, JSON.stringify(value), Date.now()),
    drop: (kind, id) => drop.run(kind, id),
    all: <T>(kind: string) => all.all(kind).map((r) => JSON.parse(r.body) as T),
  };
}

export const kept: Kept = openKept(
  process.env.STATE_DB_PATH === ":memory:" || process.env.NODE_ENV === "test"
    ? ":memory:"
    : (process.env.STATE_DB_PATH ?? `${import.meta.dir}/../data/state.db`),
);
