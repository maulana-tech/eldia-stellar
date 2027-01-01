// The demo, from the command line, against testnet.
//
//   bun run stellar:demo        (from the repository root)
//
// Four personas, each showing a different kind of card rule. Every account
// and key is created fresh for the run. Each payment prints its tx hash, or
// the reason the network refused it, and is checked by reading both balances
// back: a success must move exactly the amount, a refusal must move nothing.
//
// A refused payment is never broadcast. The network's own simulation runs
// the account's __check_auth and the card policy, and refuses it there,
// which is what any wallet would see. The reason printed is the policy's
// error code, decoded from the simulation's diagnostic events.

import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { ensureAdminUsdc, fund } from "./funds";
import {
  adminKeypair,
  balance,
  CardKey,
  type CardParams,
  call,
  cardParams,
  dep,
  deployAccount,
  deployFromHash,
  EXPLORER,
  fmt,
  i128,
  read,
  type Sent,
  scAddr,
  scBool,
  scSym,
  scU32,
  USDC,
} from "./lib";

const nativeU64 = (n: bigint) => nativeToScVal(n, { type: "u64" });

// Any failure outside a payment step (friendbot, RPC, a deploy) must say
// what failed, not just exit non-zero.
process.on("unhandledRejection", (err) => {
  console.error(`\nDemo stopped: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});

const admin = await adminKeypair();
type Step = {
  persona: string;
  step: string;
  expected: "ok" | "refused";
  ok: boolean;
  hash?: string;
  reason?: string;
};
const report: Step[] = [];
let failures = 0;

function log(persona: string, step: string, expected: "ok" | "refused", r: Sent) {
  const asExpected = (expected === "ok") === r.ok;
  if (!asExpected) failures++;
  const mark = r.ok ? "sent   " : "refused";
  const tail = r.ok ? EXPLORER + r.hash : r.error;
  console.log(`  ${asExpected ? " " : "!"} ${mark}  ${step.padEnd(52)} ${tail}`);
  report.push({
    persona,
    step,
    expected,
    ok: r.ok,
    hash: r.ok ? r.hash : r.hash,
    reason: r.ok ? undefined : r.error,
  });
}

async function issueCard(
  account: string,
  owner: CardKey,
  name: string,
  params: CardParams,
  extraSigners: CardKey[] = [],
) {
  const policies = xdr.ScVal.scvMap([
    new xdr.ScMapEntry({ key: scAddr(dep.card_policy), val: cardParams(params) }),
  ]);
  const r = await call(
    admin,
    account,
    "add_context_rule",
    [
      // Default scope: card_policy itself admits only a USDC payment or merchant_pay.pay, which is
      // what lets one card pay a shop that is paid in another asset.
      xdr.ScVal.scvVec([scSym("Default")]),
      xdr.ScVal.scvString(name),
      xdr.ScVal.scvVoid(),
      xdr.ScVal.scvVec([params.cardKey.signer(), ...extraSigners.map((k) => k.signer())]),
      policies,
    ],
    { account, ruleId: 0, keys: [owner] },
  );
  if (!r.ok) throw new Error(`issuing card ${name} failed: ${r.error}`);
  return { ruleId: Number((r.value as { id: number }).id), hash: r.hash };
}

/** Pays and checks the balances on both sides against what was reported. */
async function pay(
  persona: string,
  step: string,
  expected: "ok" | "refused",
  account: string,
  ruleId: number,
  keys: CardKey[],
  to: string,
  amount: bigint,
) {
  const fromBefore = await balance(admin, account);
  const toBefore = await balance(admin, to);
  const r = await call(
    admin,
    dep.usdc_sac,
    "transfer",
    [scAddr(account), scAddr(to), i128(amount)],
    { account, ruleId, keys },
  );
  const fromAfter = await balance(admin, account);
  const toAfter = await balance(admin, to);
  const moved = fromBefore - fromAfter;
  if (r.ok && (moved !== amount || toAfter - toBefore !== amount)) {
    throw new Error(`${step}: reported sent but ${moved} moved`);
  }
  if (!r.ok && (fromAfter !== fromBefore || toAfter !== toBefore)) {
    throw new Error(`${step}: refused but balances changed`);
  }
  log(persona, `${step} (${fmt(amount)})`, expected, r);
}

async function setFrozen(
  persona: string,
  account: string,
  owner: CardKey,
  ruleId: number,
  frozen: boolean,
) {
  const r = await call(
    admin,
    dep.card_policy,
    "set_frozen",
    [scAddr(account), scU32(ruleId), scBool(frozen)],
    {
      account,
      ruleId: 0,
      keys: [owner],
    },
  );
  log(persona, frozen ? "owner freezes the card" : "owner unfreezes the card", "ok", r);
}

async function registerMerchant(
  name: string,
  category: string,
  settles: string = dep.usdc_sac,
): Promise<string> {
  const wallet = await deployAccount(admin, new CardKey());
  const r = await call(admin, dep.merchant_registry, "set_merchant", [
    scAddr(wallet),
    xdr.ScVal.scvString(name),
    scSym(category),
    scAddr(settles),
  ]);
  if (!r.ok) throw new Error(`registering ${name} failed: ${r.error}`);
  return wallet;
}

// Setup

console.log("Setup");
// Registering merchants needs the registry's admin. Anyone else running the
// demo gets their own registry and policy, deployed from the same wasm.
if ((await read(admin, dep.merchant_registry, "admin", [])) !== admin.publicKey()) {
  dep.merchant_registry = await deployFromHash(admin, dep.merchant_registry_wasm, [
    scAddr(admin.publicKey()),
  ]);
  dep.merchant_pay = await deployFromHash(admin, dep.merchant_pay_wasm, [
    scAddr(dep.merchant_registry),
    scAddr(dep.soroswap_router),
    scAddr(dep.usdc_sac),
  ]);
  dep.card_policy = await deployFromHash(admin, dep.card_policy_wasm, [
    scAddr(dep.merchant_registry),
    scAddr(dep.merchant_pay),
  ]);
  console.log(
    `  own registry ${dep.merchant_registry}, merchant_pay ${dep.merchant_pay}, policy ${dep.card_policy} (same wasm as the shared ones)`,
  );
}
// Every persona's funding below, added up: 60 + 30 + 150 + 40.
await ensureAdminUsdc(admin, 280n * USDC);
const pharmacy = await registerMerchant("Green Cross Pharmacy", "health");
const grocer = await registerMerchant("Corner Grocery", "food");
const electronics = await registerMerchant("Volt Electronics", "electro");
const office = await registerMerchant("Desk & Paper", "office");
const api = await deployAccount(admin, new CardKey()); // an API provider, not in the registry
console.log(
  `  merchants: pharmacy ${pharmacy}, grocer ${grocer}, electronics ${electronics}, office ${office}`,
);
console.log(`  API provider ${api}`);

// 1. A migrant worker sends money home on a card that only pays for health
//    and food.

{
  const P = "migrant worker";
  console.log(`\n1. ${P}: family card, health and food only`);
  const worker = new CardKey();
  const mother = new CardKey();
  const account = await deployAccount(admin, worker);
  console.log(`  account ${account}, funded ${EXPLORER}${await fund(admin, account, 60n * USDC)}`);
  const card = await issueCard(account, worker, "Mom", {
    cardKey: mother,
    periodLimit: 50n * USDC,
    periodSecs: 7n * 86_400n,
    categories: ["health", "food"],
  });
  console.log(`  card for mother issued, 50 USDC a week   ${EXPLORER}${card.hash}`);
  await pay(
    P,
    "mother pays the pharmacy",
    "ok",
    account,
    card.ruleId,
    [mother],
    pharmacy,
    10n * USDC,
  );
  await pay(P, "mother pays the grocer", "ok", account, card.ruleId, [mother], grocer, 15n * USDC);
  await pay(
    P,
    "mother tries the electronics shop",
    "refused",
    account,
    card.ruleId,
    [mother],
    electronics,
    10n * USDC,
  );
  await pay(
    P,
    "mother's key tries the worker's own rule",
    "refused",
    account,
    0,
    [mother],
    electronics,
    10n * USDC,
  );
  const left = (await read(admin, dep.card_policy, "available", [
    scAddr(account),
    scU32(card.ruleId),
  ])) as bigint;
  console.log(`  left on the card this week: ${fmt(left)}`);
}

// 2. A startup gives its AI agent a card with a daily allowance, for one
//    API provider only, and freezes it.

{
  const P = "startup with an agent";
  console.log(`\n2. ${P}: agent card, 5 USDC a day, one API provider`);
  const founder = new CardKey();
  const agent = new CardKey();
  const account = await deployAccount(admin, founder);
  console.log(`  account ${account}, funded ${EXPLORER}${await fund(admin, account, 30n * USDC)}`);
  const card = await issueCard(account, founder, "agent", {
    cardKey: agent,
    periodLimit: 5n * USDC,
    periodSecs: 86_400n,
    merchants: [api],
  });
  console.log(`  agent card issued   ${EXPLORER}${card.hash}`);
  await pay(P, "agent pays the API provider", "ok", account, card.ruleId, [agent], api, 2n * USDC);
  await pay(
    P,
    "agent tries to spend past its allowance",
    "refused",
    account,
    card.ruleId,
    [agent],
    api,
    20n * USDC,
  );
  await pay(
    P,
    "agent tries to pay someone else",
    "refused",
    account,
    card.ruleId,
    [agent],
    pharmacy,
    1n * USDC,
  );
  await setFrozen(P, account, founder, card.ruleId, true);
  await pay(P, "agent pays while frozen", "refused", account, card.ruleId, [agent], api, 1n * USDC);
  await setFrozen(P, account, founder, card.ruleId, false);
  await pay(P, "agent pays after unfreeze", "ok", account, card.ruleId, [agent], api, 3n * USDC);
}

// 3. A company gives a staff member a card; large purchases need the owner
//    to approve.

{
  const P = "company and staff";
  console.log(`\n3. ${P}: staff card, owner approves above 50 USDC`);
  const boss = new CardKey();
  const staff = new CardKey();
  const account = await deployAccount(admin, boss);
  console.log(`  account ${account}, funded ${EXPLORER}${await fund(admin, account, 150n * USDC)}`);
  const card = await issueCard(
    account,
    boss,
    "staff",
    {
      cardKey: staff,
      approvers: [boss],
      periodLimit: 200n * USDC,
      periodSecs: 30n * 86_400n,
      approvalAbove: 50n * USDC,
      categories: ["office"],
    },
    [boss],
  );
  console.log(`  staff card issued   ${EXPLORER}${card.hash}`);
  await pay(P, "staff buys supplies", "ok", account, card.ruleId, [staff], office, 50n * USDC);
  await pay(
    P,
    "staff alone tries a larger purchase",
    "refused",
    account,
    card.ruleId,
    [staff],
    office,
    80n * USDC,
  );
  await pay(
    P,
    "staff and owner sign the larger purchase",
    "ok",
    account,
    card.ruleId,
    [staff, boss],
    office,
    80n * USDC,
  );
}

// 4. A shop in Bali is paid in USDC by a visitor's card, and keeps part of
//    it in XLM: a swap through Soroswap from the shop's own account. The
//    shop's staff card, with money left on it, cannot reach the router.

{
  const P = "shop in Bali";
  console.log(`\n4. ${P}: paid in USDC, converts to XLM through Soroswap`);
  const owner = new CardKey();
  const shop = await deployAccount(admin, owner);
  const reg = await call(admin, dep.merchant_registry, "set_merchant", [
    scAddr(shop),
    xdr.ScVal.scvString("Beach Cafe"),
    scSym("food"),
    scAddr(dep.usdc_sac),
  ]);
  if (!reg.ok) throw new Error(`registering the shop failed: ${reg.error}`);
  const visitor = new CardKey();
  const traveller = new CardKey();
  const wallet = await deployAccount(admin, visitor);
  console.log(
    `  shop ${shop}, visitor ${wallet}, funded ${EXPLORER}${await fund(admin, wallet, 40n * USDC)}`,
  );
  const card = await issueCard(wallet, visitor, "travel", {
    cardKey: traveller,
    periodLimit: 40n * USDC,
    categories: ["food"],
  });
  await pay(
    P,
    "visitor's food-only card pays the shop",
    "ok",
    wallet,
    card.ruleId,
    [traveller],
    shop,
    30n * USDC,
  );

  const xlm = (who: string) =>
    read(admin, dep.xlm_sac, "balance", [scAddr(who)]) as Promise<bigint>;

  // A second shop is paid in XLM. The same card pays it in USDC through merchant_pay, which
  // converts on Soroswap in the same payment; the card is charged the USDC once.
  const kopi = await registerMerchant("Harbor Coffee", "food", dep.xlm_sac);
  const give = 5n * USDC;
  const kopiQuote =
    (
      (await read(admin, dep.soroswap_router, "router_get_amounts_out", [
        i128(give),
        xdr.ScVal.scvVec([scAddr(dep.usdc_sac), scAddr(dep.xlm_sac)]),
      ])) as bigint[]
    )[1] ?? 0n;
  const kopiMin = (kopiQuote * 99n) / 100n;
  const [w0, k0] = [await balance(admin, wallet), await xlm(kopi)];
  const paidXlm = await call(
    admin,
    dep.merchant_pay,
    "pay",
    [
      scAddr(wallet),
      scAddr(kopi),
      i128(give),
      i128(kopiMin),
      nativeU64(BigInt(Math.floor(Date.now() / 1000) + 600)),
    ],
    { account: wallet, ruleId: card.ruleId, keys: [traveller] },
  );
  const [w1, k1] = [await balance(admin, wallet), await xlm(kopi)];
  if (paidXlm.ok && (w0 - w1 !== give || k1 - k0 < kopiMin)) {
    throw new Error(`paid Harbor Coffee but USDC moved ${w0 - w1}, XLM ${k1 - k0}`);
  }
  if (!paidXlm.ok && (w1 !== w0 || k1 !== k0)) throw new Error("refused payment moved money");
  log(P, "the same card pays a shop paid in XLM (5.00)", "ok", paidXlm);
  if (paidXlm.ok) console.log(`      Harbor Coffee got ${fmt(k1 - k0).replace(/ USDC$/, "")} XLM`);
  const sell = 20n * USDC;
  const path = xdr.ScVal.scvVec([scAddr(dep.usdc_sac), scAddr(dep.xlm_sac)]);
  const quoted =
    (
      (await read(admin, dep.soroswap_router, "router_get_amounts_out", [
        i128(sell),
        path,
      ])) as bigint[]
    )[1] ?? 0n;
  const minOut = (quoted * 99n) / 100n;
  const swap = (ruleId: number, keys: CardKey[]) =>
    call(
      admin,
      dep.soroswap_router,
      "swap_exact_tokens_for_tokens",
      [
        i128(sell),
        i128(minOut),
        path,
        scAddr(shop),
        nativeU64(BigInt(Math.floor(Date.now() / 1000) + 600)),
      ],
      { account: shop, ruleId, keys },
    );

  const staffKey = new CardKey();
  const staff = await issueCard(shop, owner, "till", {
    cardKey: staffKey,
    periodLimit: 30n * USDC,
  });
  const [u0, x0] = [await balance(admin, shop), await xlm(shop)];
  const byStaff = await swap(staff.ruleId, [staffKey]);
  const [u1, x1] = [await balance(admin, shop), await xlm(shop)];
  if (!byStaff.ok && (u1 !== u0 || x1 !== x0)) throw new Error("refused swap moved money");
  log(P, "the shop's till card tries to convert (20.00)", "refused", byStaff);

  const r = await swap(0, [owner]);
  const [u2, x2] = [await balance(admin, shop), await xlm(shop)];
  if (r.ok && (u1 - u2 !== sell || x2 - x1 < minOut)) {
    throw new Error(`converted but USDC moved ${u1 - u2}, XLM ${x2 - x1}`);
  }
  const xlmText = (n: bigint) => `${fmt(n).replace(/ USDC$/, "")} XLM`;
  log(P, `owner converts 20.00 USDC, at least ${xlmText(minOut)}`, "ok", r);
  if (r.ok) console.log(`      shop now holds ${fmt(u2)} and ${xlmText(x2)}`);
}

const out = join(import.meta.dir, "..", "last-run.json");
writeFileSync(
  out,
  `${JSON.stringify({ ran_at: new Date().toISOString(), deployments: dep, steps: report }, null, 2)}\n`,
);
console.log(
  `\n${report.length} steps, ${failures === 0 ? "all as expected" : `${failures} NOT as expected`}. Written to ${out}`,
);
process.exit(failures === 0 ? 0 : 1);
