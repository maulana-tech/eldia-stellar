import { toHex } from "@eldia/stellar";
import { createDeviceKey, loadDeviceKey } from "./device";
import {
  findPasskeyAccount,
  openAccount,
  openPasskeyAccount,
  openWalletAccount,
} from "./eldia/api";
import { recoveredAccount } from "./guardian";
import {
  createPasskey,
  discoverPasskey,
  loadPasskey,
  passkeysAvailable,
  savePasskey,
} from "./passkey";
import {
  connectStellarWallet,
  forgetStellarWallet,
  loadStellarWallet,
  saveStellarWallet,
} from "./stellarWallet";
import { STORAGE } from "./storage";
import * as e2e from "./wallet-e2e";

export { USER_CLOSED_MODAL, WalletError } from "./wallet-error";

/**
 * Four functions, the seam `WalletProvider` and every screen consume.
 *
 * The owner is the person's own Stellar wallet when they choose one (`lib/stellarWallet.ts`),
 * else a passkey (or, in a browser without passkeys, a key kept in localStorage), and the API
 * deploys a card account for it. The account address is a
 * function of what the device holds, so connecting again after a log out returns to the same
 * account, and a synced passkey finds it on a new device.
 */

const E2E = process.env.NEXT_PUBLIC_E2E === "1";

/**
 * "new": open an account, with a passkey where the browser can make one.
 * "existing": sign in with a passkey this browser (or the person's synced keychain) already has.
 * Either way a device that already holds an owner key goes straight back to its account.
 * `{ wallet }`: the person's own Stellar wallet, by its id in the kit, owns the account; the same
 * wallet finds the same account from any browser.
 */
export type ConnectMode = "new" | "existing" | { wallet: string };

function signedIn(address: string, name: string) {
  window.localStorage.setItem(STORAGE.session, "1");
  return { address, name };
}

/**
 * A key that took over an account through recovery owns that account, not the one its own public
 * key would deploy. Checked before anything else, or signing back in would open a new, empty one.
 */
function recoveredSession(): { address: string; name: string } | null {
  const recovered = recoveredAccount();
  if (!recovered || !(loadPasskey() || loadDeviceKey())) return null;
  return signedIn(recovered, loadPasskey() ? "Passkey" : "This device");
}

async function realConnect(mode: ConnectMode = "new"): Promise<{ address: string; name: string }> {
  if (typeof mode === "object") return connectWallet(mode.wallet);
  // Choosing a passkey or this browser over a wallet makes that the owner from now on.
  forgetStellarWallet();
  const recovered = recoveredSession();
  if (recovered) return recovered;

  const known = loadPasskey();
  if (known) {
    const res = await openPasskeyAccount(known.publicKey, known.salt);
    if (!res.ok) throw new Error(`Could not open your account: ${res.message}`);
    return signedIn(res.value.address, "Passkey");
  }

  if (mode === "existing") return signInWithSyncedPasskey();
  return openNewAccount();
}

/** The person's own Stellar wallet: checked to sign per SEP-53, then its account, found or opened. */
async function connectWallet(id: string): Promise<{ address: string; name: string }> {
  const w = await connectStellarWallet(id);
  const res = await openWalletAccount(w.address);
  if (!res.ok) throw new Error(`Could not open your account: ${res.message}`);
  saveStellarWallet(w);
  return signedIn(res.value.address, w.name);
}

/** A passkey this browser or the person's keychain already holds, for an account that exists. */
async function signInWithSyncedPasskey(): Promise<{ address: string; name: string }> {
  const { id, salt } = await discoverPasskey();
  const found = await findPasskeyAccount(salt);
  if (!found.ok) throw new Error(`Could not find your account: ${found.message}`);
  if (!found.value.exists || !found.value.publicKey) {
    throw new Error("No Eldia account uses that passkey yet");
  }
  savePasskey({ id, salt, publicKey: found.value.publicKey });
  return signedIn(found.value.address, "Passkey");
}

/** A new account: owned by a new passkey where the browser can make one, else a browser key. */
async function openNewAccount(): Promise<{ address: string; name: string }> {
  const device = loadDeviceKey();
  if (!device && (await passkeysAvailable())) {
    const passkey = await createPasskey();
    const res = await openPasskeyAccount(passkey.publicKey, passkey.salt);
    if (!res.ok) throw new Error(`Could not open your account: ${res.message}`);
    savePasskey(passkey);
    return signedIn(res.value.address, "Passkey");
  }

  const key = device ?? createDeviceKey();
  const res = await openAccount(toHex(key.publicKey));
  if (!res.ok) throw new Error(`Could not open your account: ${res.message}`);
  return signedIn(res.value.address, "This device");
}

async function realGetAddress(): Promise<string> {
  const saved = window.localStorage.getItem(STORAGE.wallet);
  const hasKey = loadStellarWallet() !== null || loadPasskey() !== null || loadDeviceKey() !== null;
  if (!hasKey || !saved || window.localStorage.getItem(STORAGE.session) !== "1") {
    throw new Error("not signed in");
  }
  return saved;
}

async function realDisconnect(): Promise<void> {
  // The key stays: it is the only thing that can reach the account again.
  window.localStorage.removeItem(STORAGE.session);
}

export const connect = E2E ? e2e.connect : realConnect;
export const getAddress = E2E ? e2e.getAddress : realGetAddress;
export const getWalletId = E2E ? () => "e2e" : () => "device";
export const disconnect = E2E ? e2e.disconnect : realDisconnect;
