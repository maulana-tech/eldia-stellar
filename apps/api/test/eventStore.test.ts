import { expect, test } from "bun:test";
import { scAddr, scSym } from "@eldia/stellar";
import { Contract, nativeToScVal, scValToNative } from "@stellar/stellar-sdk";
import { memoryStore, type StoredEvent, sqliteStore } from "../src/eventStore";

const USDC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
const A = "CCD476TDWVDL6XJSJIWLTQOZME5YI47GCUJNPYE46F4EKNNJNTA7HOK3";
const ev = (id: string, ledger: number): StoredEvent => ({
  id,
  ledger,
  ledgerClosedAt: "2026-12-01T00:00:00Z",
  txHash: "ab".repeat(32),
  contractId: new Contract(USDC),
  topic: [scSym("transfer"), scAddr(A), scAddr(USDC)],
  value: nativeToScVal(5_000_000n, { type: "i128" }),
});

for (const [name, make] of [
  ["sqlite", () => sqliteStore(":memory:")],
  ["memory", () => memoryStore()],
] as const) {
  test(`${name}: an event read back is the event written, and a second write adds only what is new`, () => {
    const s = make();
    expect(s.read(A)).toBeNull();
    s.write(A, 100, [ev("1", 10), ev("2", 20)]);
    s.write(A, 200, [ev("2", 20), ev("3", 150)]);
    const got = s.read(A);
    expect(got?.to).toBe(200);
    expect(got?.events.map((e) => e.id)).toEqual(["1", "2", "3"]);
    const first = got?.events[0];
    expect(first?.contractId?.contractId()).toBe(USDC);
    expect(first?.topic.map((t) => scValToNative(t))).toEqual(["transfer", A, USDC]);
    expect(scValToNative(first?.value as never)).toBe(5_000_000n);
    expect(s.keys()).toEqual([A]);
  });
}
