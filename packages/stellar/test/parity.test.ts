import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CARD_ERRORS, MERCHANTS, PAY_ERRORS, RECOVERY_ERRORS, TESTNET } from "../src";

const ROOT = join(import.meta.dir, "..", "..", "..");

describe("deployments", () => {
  test("TESTNET matches soroban/deployments/testnet.json, key for key", () => {
    const recorded = JSON.parse(
      readFileSync(join(ROOT, "soroban", "deployments", "testnet.json"), "utf8"),
    );
    expect({ ...TESTNET }).toEqual(recorded);
  });
});

describe("merchants", () => {
  test("MERCHANTS matches soroban/deployments/merchants.testnet.json", () => {
    const recorded = JSON.parse(
      readFileSync(join(ROOT, "soroban", "deployments", "merchants.testnet.json"), "utf8"),
    );
    expect([...MERCHANTS]).toEqual(recorded);
    expect(new Set(MERCHANTS.map((m) => m.address)).size).toBe(MERCHANTS.length);
  });
});

describe("card errors", () => {
  test("CARD_ERRORS names every CardError variant and no others", () => {
    const rust = readFileSync(join(ROOT, "soroban", "card_policy", "src", "lib.rs"), "utf8");
    const body = rust.split("pub enum CardError {")[1]?.split("}")[0] ?? "";
    const variants: Record<number, string> = {};
    for (const m of body.matchAll(/(\w+)\s*=\s*(\d+)/g)) variants[Number(m[2])] = m[1] ?? "";
    expect(Object.keys(variants).length).toBeGreaterThan(10);
    expect(CARD_ERRORS).toEqual(variants);
  });

  test("PAY_ERRORS names every merchant_pay PayError variant and no others", () => {
    const rust = readFileSync(join(ROOT, "soroban", "merchant_pay", "src", "lib.rs"), "utf8");
    const body = rust.split("pub enum PayError {")[1]?.split("}")[0] ?? "";
    const variants: Record<number, string> = {};
    for (const m of body.matchAll(/(\w+)\s*=\s*(\d+)/g)) variants[Number(m[2])] = m[1] ?? "";
    expect(Object.keys(variants).length).toBe(3);
    expect(PAY_ERRORS).toEqual(variants);
  });

  test("RECOVERY_ERRORS names every RecoveryError variant and no others", () => {
    const rust = readFileSync(join(ROOT, "soroban", "recovery_policy", "src", "lib.rs"), "utf8");
    const body = rust.split("pub enum RecoveryError {")[1]?.split("}")[0] ?? "";
    const variants: Record<number, string> = {};
    for (const m of body.matchAll(/(\w+)\s*=\s*(\d+)/g)) variants[Number(m[2])] = m[1] ?? "";
    expect(Object.keys(variants).length).toBeGreaterThan(5);
    expect(RECOVERY_ERRORS).toEqual(variants);
  });
});
