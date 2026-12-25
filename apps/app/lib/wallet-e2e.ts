import { STORAGE } from "./storage";
/**
 * The wallet layer Playwright drives. A browser wallet is an extension: automating its popup would
 * mean loading an unpacked extension and a seed phrase into the test browser. Instead `lib/wallet.ts`
 * swaps this module in when NEXT_PUBLIC_E2E === "1", so the app under test signs without a popup.
 *
 */

/**
 * The address specs run as: a card account on testnet. Reads work against it; writes need the
 * owner key, which a spec does not have, so specs only exercise reading screens.
 */
export const E2E_ADDRESS = "CCW4CNCRINTSNHWI7AI6NH525Q3GNCHJEGJPBZ2KUCBSZDGHSNJV5HY6";

export const E2E_WALLET_NAME = "Test device";

// A real browser wallet keeps its connection in the extension, alive across page reloads. This stub must
// mirror that: a module-scope flag would reset on every hard load, so getAddress() verification
// (WalletProvider hydration, STE-43) would false-negative and bounce every e2e deep load. Persist
// the connection in localStorage instead. Client-only, like the real wallet.
const CONNECTED_KEY = STORAGE.e2eConnected;

function isConnected(): boolean {
  return typeof window !== "undefined" && window.localStorage.getItem(CONNECTED_KEY) === "1";
}

function requireConnected(): void {
  if (!isConnected()) throw new Error("no e2e wallet connected");
}

export async function connect(): Promise<{ address: string; name: string }> {
  if (typeof window !== "undefined") window.localStorage.setItem(CONNECTED_KEY, "1");
  return { address: E2E_ADDRESS, name: E2E_WALLET_NAME };
}

export async function getAddress(): Promise<string> {
  requireConnected();
  return E2E_ADDRESS;
}

export async function disconnect(): Promise<void> {
  if (typeof window !== "undefined") window.localStorage.removeItem(CONNECTED_KEY);
}
