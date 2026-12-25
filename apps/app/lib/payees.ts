import { isStellarAddress } from "@eldia/stellar";
import { readJson, STORAGE, writeJson } from "./storage";

/**
 * People this owner sends to, named once and kept on this device. Not on chain and not on our
 * server: a list of addresses is the kind of thing a bank keeps private, and nothing here needs
 * it anywhere else. Clearing site data clears it.
 */
export type Payee = { name: string; address: string };

export function loadPayees(): Payee[] {
  const list = readJson<unknown>(STORAGE.payees, []);
  if (!Array.isArray(list)) return [];
  return list.filter(
    (p): p is Payee =>
      typeof p?.name === "string" && p.name.trim() !== "" && isStellarAddress(p?.address),
  );
}

/** Adds or renames one payee. One entry per address, so a second save renames the first. */
export function savePayee(p: Payee): Payee[] {
  const name = p.name.trim().slice(0, 40);
  if (!name || !isStellarAddress(p.address)) return loadPayees();
  const next = [
    ...loadPayees().filter((x) => x.address !== p.address),
    { name, address: p.address },
  ];
  next.sort((a, b) => a.name.localeCompare(b.name));
  writeJson(STORAGE.payees, next);
  return next;
}

export function removePayee(address: string): Payee[] {
  const next = loadPayees().filter((x) => x.address !== address);
  writeJson(STORAGE.payees, next);
  return next;
}
