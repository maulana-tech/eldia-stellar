// Registers the demo merchants on the shared registry and records them.
//
//   bun run --cwd apps/stellar-demo merchants
//
// Needs the registry's admin (the CLI identity orbit-admin). Each merchant is a card account like
// any other, which is how it can receive USDC without a trustline. Writes
// soroban/deployments/merchants.testnet.json, which packages/stellar copies (a test checks the
// copy). Running it again leaves registered merchants alone.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { xdr } from "@stellar/stellar-sdk";
import { adminKeypair, CardKey, call, dep, deployAccount, ROOT, read, scAddr, scSym } from "./lib";

const OUT = join(ROOT, "soroban", "deployments", "merchants.testnet.json");

const WANTED: { name: string; category: string; settles: "usdc" | "xlm" }[] = [
  { name: "Green Cross Pharmacy", category: "health", settles: "usdc" },
  { name: "Corner Grocery", category: "food", settles: "usdc" },
  { name: "Volt Electronics", category: "electro", settles: "usdc" },
  { name: "Desk & Paper", category: "office", settles: "usdc" },
  { name: "Data API", category: "software", settles: "usdc" },
  // Two more paid APIs, at other prices, so an agent card can be shown paying one and refused at
  // the others (`apps/api/src/paid.ts`).
  { name: "Ledger API", category: "software", settles: "usdc" },
  { name: "Account API", category: "software", settles: "usdc" },
  // Settles in XLM: a card pays it USDC through merchant_pay, converted on Soroswap.
  { name: "Harbor Coffee", category: "food", settles: "xlm" },
];

type Merchant = { name: string; category: string; settles: "usdc" | "xlm"; address: string };
const ASSET = { usdc: dep.usdc_sac, xlm: dep.xlm_sac };

const admin = await adminKeypair();
if ((await read(admin, dep.merchant_registry, "admin", [])) !== admin.publicKey()) {
  throw new Error("this key is not the registry admin; set ADMIN or ADMIN_SECRET");
}

const recorded: Merchant[] = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : [];
const out: Merchant[] = [];
for (const w of WANTED) {
  const known = recorded.find((m) => m.name === w.name);
  if (known) {
    // Read back rather than trust the file: the registry is the truth.
    const entry = (await read(admin, dep.merchant_registry, "merchant", [
      scAddr(known.address),
    ])) as { category?: string; settle_asset?: string } | null;
    if (entry?.category === w.category && entry.settle_asset === ASSET[w.settles]) {
      out.push({ name: w.name, category: w.category, settles: w.settles, address: known.address });
      console.log(`  ${w.name.padEnd(16)} ${known.address} (already registered)`);
      continue;
    }
  }
  const address = await deployAccount(admin, new CardKey());
  const r = await call(admin, dep.merchant_registry, "set_merchant", [
    scAddr(address),
    xdr.ScVal.scvString(w.name),
    scSym(w.category),
    scAddr(ASSET[w.settles]),
  ]);
  if (!r.ok) throw new Error(`registering ${w.name} failed: ${r.error}`);
  const category = await read(admin, dep.merchant_registry, "category_of", [scAddr(address)]);
  if (category !== w.category) throw new Error(`${w.name}: registry says ${String(category)}`);
  out.push({ name: w.name, category: w.category, settles: w.settles, address });
  console.log(`  ${w.name.padEnd(16)} ${address} registered ${r.hash}`);
}
writeFileSync(OUT, `${JSON.stringify(out, null, 2)}\n`);
console.log(`Written to ${OUT}`);
