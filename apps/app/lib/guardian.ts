import { fromHex, keyFromSeed, newKey, toHex } from "@eldia/stellar";
import { readJson, STORAGE, writeJson } from "./storage";

/**
 * Trusted contacts: people who can, together and after a wait, move an account to a new device.
 *
 * Each contact gets a key, generated here when the owner names them, and travels the way a card
 * does: in a link's fragment, `/guard#<account>.<seed>.<name>`, which no server ever sees. The key
 * can sign only what `recovery_policy` allows, which is starting and finishing a recovery, and
 * never on its own: a threshold of contacts must agree, and the owner can stop it during the wait.
 */

export type GuardianLink = { account: string; seed: string; name: string };
export type Contact = { name: string; seed: string };

export const newContact = (name: string): Contact => ({ name, seed: toHex(newKey().seed) });

export const contactKey = (seed: string) => keyFromSeed(fromHex(seed));

export function guardLink(origin: string, g: GuardianLink): string {
  return `${origin}/guard#${g.account}.${g.seed}.${encodeURIComponent(g.name)}`;
}

export function parseGuardLink(hash: string): GuardianLink | null {
  const m = hash.replace(/^#/, "").match(/^([C][A-Z2-7]{55})\.([0-9a-f]{64})\.(.*)$/);
  if (!m) return null;
  const [, account = "", seed = "", name = ""] = m;
  let decoded = name;
  try {
    decoded = decodeURIComponent(name);
  } catch {
    // Keep the raw text.
  }
  return { account, seed, name: decoded };
}

/** The owner's side: contacts named for an account, kept so their links can be shown again. */
export const contactsFor = (account: string): Contact[] =>
  readJson<Record<string, Contact[]>>(STORAGE.contacts, {})[account] ?? [];

export function rememberContacts(account: string, contacts: Contact[]): void {
  const all = readJson<Record<string, Contact[]>>(STORAGE.contacts, {});
  all[account] = contacts;
  writeJson(STORAGE.contacts, all);
}

/** The contact's side: accounts this device can help recover. */
export const guarding = (): GuardianLink[] => readJson<GuardianLink[]>(STORAGE.guarding, []);

export function addGuarding(g: GuardianLink): void {
  writeJson(STORAGE.guarding, [g, ...guarding().filter((x) => x.account !== g.account)]);
}

/** The account this device owns through a recovery, if any. */
export function recoveredAccount(): string | null {
  try {
    const v = window.localStorage.getItem(STORAGE.recovered);
    return v && /^C[A-Z2-7]{55}$/.test(v) ? v : null;
  } catch {
    return null;
  }
}

export function setRecoveredAccount(account: string): void {
  window.localStorage.setItem(STORAGE.recovered, account);
}
