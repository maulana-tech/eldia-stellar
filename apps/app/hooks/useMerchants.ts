"use client";
import { MERCHANTS } from "@eldia/stellar";
import type { Merchant } from "../lib/eldia/api";

/**
 * The merchants in the registry, as recorded when they were registered. A static list rather than
 * a request: the registry has no way to enumerate itself, and `packages/stellar` holds the record,
 * checked against `soroban/deployments/merchants.testnet.json` by a test.
 */
export function useMerchants(): Merchant[] {
  return [...MERCHANTS];
}

export const CATEGORY_LABEL: Record<string, string> = {
  health: "Health",
  food: "Food",
  electro: "Electronics",
  office: "Office",
  software: "Software",
};
