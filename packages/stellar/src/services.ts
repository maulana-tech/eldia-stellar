// The paid APIs the relayer serves over x402, one per software merchant in the registry. The API
// answers them (`apps/api/src/paid.ts`) and the app's agent asks them; both read this list, so a
// price on screen is the price asked.

import { MERCHANTS } from "./merchants";
import { USDC_UNIT } from "./units";

export type PaidService = {
  id: "price" | "ledger" | "account";
  /** Served at `/x402/<id>`. */
  path: string;
  /** The registry merchant that is paid, by name. */
  merchant: string;
  /** The payee: that merchant's address. */
  payTo: string;
  /** Base units of USDC for one answer. */
  price: bigint;
  /** What one answer is, for whoever is about to pay for it. */
  what: string;
};

const service = (s: Omit<PaidService, "path" | "payTo">): PaidService => {
  const m = MERCHANTS.find((x) => x.name === s.merchant && x.category === "software");
  if (!m) throw new Error(`${s.merchant} is not a software merchant in the registry`);
  return { ...s, path: `/x402/${s.id}`, payTo: m.address };
};

export const PAID_SERVICES: readonly PaidService[] = [
  service({
    id: "price",
    merchant: "Data API",
    price: USDC_UNIT / 2n,
    what: "The XLM price in USDC, from Soroswap",
  }),
  service({
    id: "ledger",
    merchant: "Ledger API",
    price: USDC_UNIT / 10n,
    what: "The latest Stellar ledger",
  }),
  service({
    id: "account",
    merchant: "Account API",
    price: USDC_UNIT,
    what: "What the paying account holds, and how many cards it has",
  }),
];

export const paidService = (id: string) => PAID_SERVICES.find((s) => s.id === id) ?? null;
