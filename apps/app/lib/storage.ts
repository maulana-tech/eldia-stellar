/**
 * Local storage keys. Every one is read defensively: a browser with storage disabled throws on
 * access rather than returning null.
 *
 * `device` is the one that matters. It holds the seed of the key that owns this browser's card
 * account, and it is the only copy: clearing site data loses the account. Logging out therefore
 * keeps it, and the Account screen says so.
 */
export const STORAGE = {
  /** The owner key's 32-byte seed, hex. */
  device: "eldia.device.v1",
  // The owner's passkey: credential id, public key and salt. No secret; the authenticator keeps that.
  passkey: "eldia.passkey.v1",
  /**
   * The Stellar wallet that owns this browser's account, when one does: `{ address, id, name }`.
   * No secret: the wallet keeps its key and signs each time.
   */
  stellarWallet: "eldia.stellar-wallet.v1",
  /**
   * A Stellar wallet that pays bank QR codes for an account it does not own (an account owned by a
   * passkey or this browser's key): `{ address, id, name }`. It only ever signs its own payments.
   */
  payingWallet: "eldia.paying-wallet.v1",
  /** The card account this device opened. Derivable from the key, kept to skip a round trip. */
  wallet: "eldia.wallet",
  walletName: "eldia.wallet.name",
  walletId: "eldia.wallet.id",
  /** Set while signed in. Logging out clears this and keeps the key. */
  session: "eldia.session.v1",
  onboardingDone: "eldia.onboarding.done",
  /** Card keys this device issued, so the owner can show the link again: `{ "account#rule": seed }`. */
  issued: "eldia.issued.v1",
  /** Cards somebody gave this device: `HeldCard[]`. */
  held: "eldia.held.v1",
  /**
   * The account this device's key owns through recovery, not through deployment. After a
   * recovery the address is the old key's, so it cannot be derived from the key this device holds,
   * and without this a sign-in would open a new, empty account.
   */
  recovered: "eldia.recovered.v1",
  /** Trusted contacts this owner named: `{ [account]: { name, seed }[] }`, to show their links again. */
  contacts: "eldia.contacts.v1",
  /** Accounts this device is a trusted contact for: `GuardianLink[]`. */
  guarding: "eldia.guarding.v1",
  /** People the owner sends to: `Payee[]`, named on this device only. */
  payees: "eldia.payees.v1",
  e2eConnected: "eldia.e2e.connected",
} as const;

export function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage unavailable. The caller already holds the value in memory.
  }
}
