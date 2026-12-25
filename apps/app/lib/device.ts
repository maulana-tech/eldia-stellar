import { type Ed25519, fromHex, keyFromSeed, newKey, type SigningKey, toHex } from "@eldia/stellar";
import { CONTRACTS } from "./eldia/api";
import { loadPasskey, passkeySigner } from "./passkey";
import { loadStellarWallet, walletSigner } from "./stellarWallet";
import { readJson, STORAGE, writeJson } from "./storage";

/**
 * Keys held in this browser.
 *
 * The owner key controls the account: it is rule 0, which can issue and remove cards and send
 * anywhere. Card keys can only do what their card's rules allow, checked on chain by the card
 * policy whoever holds them.
 *
 * The owner signs with a passkey wherever the browser has one (`lib/passkey.ts`): nothing secret
 * is stored here then. A browser without passkeys falls back to an ed25519 seed in localStorage,
 * which is honest for a testnet demo and not for real money. Card keys are always seeds: they are
 * handed over as links, and their reach is bounded by the card's rules.
 */

export type Key = Ed25519 & { seed: Uint8Array };

/**
 * Whatever signs for the owner on this device: the person's own Stellar wallet when they signed in
 * with one, else a passkey, or a browser key where there is none.
 */
export type OwnerKey = SigningKey & { verifier: string; kind: "wallet" | "passkey" | "device" };

export function loadOwnerKey(): OwnerKey | null {
  const wallet = loadStellarWallet();
  if (wallet)
    return { ...walletSigner(wallet), verifier: CONTRACTS.verifier_sep53, kind: "wallet" };
  const passkey = loadPasskey();
  if (passkey)
    return { ...passkeySigner(passkey), verifier: CONTRACTS.verifier_webauthn, kind: "passkey" };
  const key = loadDeviceKey();
  return key ? { ...key, verifier: CONTRACTS.verifier_ed25519, kind: "device" } : null;
}

export function loadDeviceKey(): Key | null {
  try {
    const hex = window.localStorage.getItem(STORAGE.device);
    return hex && /^[0-9a-f]{64}$/.test(hex) ? keyFromSeed(fromHex(hex)) : null;
  } catch {
    return null;
  }
}

export function createDeviceKey(): Key {
  const key = newKey();
  window.localStorage.setItem(STORAGE.device, toHex(key.seed));
  return key;
}

const cardId = (account: string, ruleId: number) => `${account}#${ruleId}`;

/** Remembers a card key this device issued, so its link can be shown again. */
export function rememberIssued(account: string, ruleId: number, seed: Uint8Array): void {
  const all = readJson<Record<string, string>>(STORAGE.issued, {});
  all[cardId(account, ruleId)] = toHex(seed);
  writeJson(STORAGE.issued, all);
}

export function issuedSeed(account: string, ruleId: number): string | null {
  return readJson<Record<string, string>>(STORAGE.issued, {})[cardId(account, ruleId)] ?? null;
}

/** A card someone gave this device. */
export type HeldCard = { account: string; ruleId: number; seed: string; name: string };

export const heldCards = (): HeldCard[] => readJson<HeldCard[]>(STORAGE.held, []);

export function addHeldCard(card: HeldCard): void {
  const rest = heldCards().filter((c) => !(c.account === card.account && c.ruleId === card.ruleId));
  writeJson(STORAGE.held, [card, ...rest]);
}

export function removeHeldCard(account: string, ruleId: number): void {
  writeJson(
    STORAGE.held,
    heldCards().filter((c) => !(c.account === account && c.ruleId === ruleId)),
  );
}

/**
 * A card travels as a link whose fragment carries the key: `/hold#<account>.<rule>.<seed>.<name>`.
 * The fragment never reaches a server, ours or anyone's, so the key goes from one device to the
 * other and nowhere in between.
 */
export function cardLink(origin: string, card: HeldCard): string {
  return `${origin}/hold#${card.account}.${card.ruleId}.${card.seed}.${encodeURIComponent(card.name)}`;
}

export function parseCardLink(hash: string): HeldCard | null {
  const m = hash.replace(/^#/, "").match(/^([C][A-Z2-7]{55})\.(\d+)\.([0-9a-f]{64})\.(.*)$/);
  if (!m) return null;
  const [, account = "", rule = "", seed = "", name = ""] = m;
  let decoded = name;
  try {
    decoded = decodeURIComponent(name);
  } catch {
    // A malformed name is still a card; show the raw text.
  }
  return { account, ruleId: Number(rule), seed, name: decoded };
}
