// A subscription, billed by the service, on testnet. The owner issues a card for one service with a
// price per period; the service charges it; a second charge in the same period is refused by the
// network; after the period the same charge goes through again; a frozen card refuses the next.
// Every charge reads both balances back.
//
//   bun run dev            (in one terminal)
//   bun run live:billing   (in another)

import {
  addCardRuleArgs,
  TESTNET as dep,
  MERCHANTS,
  NETWORK,
  newKey,
  relayCall,
  scAddr,
  scBool,
  scU32,
  toHex,
  USDC_UNIT,
} from "@eldia/stellar";
import {
  Account,
  Contract,
  Keypair,
  rpc,
  scValToNative,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import { charge, priceOf, readCard } from "../../stellar-demo/src/billing";

const API = process.env.API_URL ?? "http://localhost:3001";
let failures = 0;
const check = (label: string, ok: boolean, detail = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "  ok  " : "  FAIL"} ${label}${detail ? `  ${detail}` : ""}`);
};
const get = async (path: string) => (await fetch(`${API}${path}`)).json() as Promise<any>;
const post = async (path: string, body: unknown = {}) => {
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, ...((await res.json()) as any) };
};
const usdcOf = async (a: string) => BigInt((await get(`/account/${a}`)).balance.units);
const service = MERCHANTS.find((m) => m.category === "software")?.address ?? "";
/** The service is a plain address, not an account the API composes: read its USDC from the SAC. */
const usdcAt = async (who: string): Promise<bigint> => {
  const tx = new TransactionBuilder(new Account(Keypair.random().publicKey(), "0"), {
    fee: "100",
    networkPassphrase: NETWORK.passphrase,
  })
    .addOperation(new Contract(dep.usdc_sac).call("balance", scAddr(who)))
    .setTimeout(30)
    .build();
  const sim = await new rpc.Server(NETWORK.rpcUrl).simulateTransaction(tx);
  if (!("result" in sim) || !sim.result) throw new Error("balance read failed");
  return BigInt(scValToNative(sim.result.retval));
};

const PRICE = 2n * USDC_UNIT;
const PERIOD = 60n; // seconds: a month in the app, a minute here so the test sees it refill

const owner = newKey();
const account: string = (await post("/accounts", { owner: toHex(owner.publicKey) })).address;
check("account opened", typeof account === "string", account);
const drip = await post(`/account/${account}/faucet`);
check("faucet", typeof drip.hash === "string", drip.hash ?? drip.error);

const cardKey = newKey();
const issue = await relayCall(
  API,
  {
    contract: account,
    fn: "add_context_rule",
    args: addCardRuleArgs(
      { token: dep.usdc_sac, verifier: dep.verifier_ed25519, policy: dep.card_policy },
      "Subscription",
      {
        cardKey: cardKey.publicKey,
        perTxLimit: PRICE,
        periodLimit: PRICE,
        periodSecs: PERIOD,
        merchants: [service],
      },
    ),
  },
  { account, ruleId: 0, keys: [owner], verifier: dep.verifier_ed25519 },
  NETWORK.passphrase,
);
check(
  "the owner issues a subscription card",
  issue.ok,
  issue.ok ? issue.hash : JSON.stringify(issue),
);

const named = ((await get(`/account/${account}`)).cards as { ruleId: number; name: string }[]).find(
  (c) => c.name === "Subscription",
);
const ruleId = named?.ruleId ?? 1;
const state = await readCard(API, account, ruleId);
check("the service reads the price from the card", state !== null && priceOf(state) === PRICE);
const card = { account, ruleId, key: cardKey };

const chargedOnce = async (label: string) => {
  const [a0, s0] = [await usdcOf(account), await usdcAt(service)];
  const r = await charge(API, card, service, PRICE);
  const [a1, s1] = [await usdcOf(account), await usdcAt(service)];
  check(
    label,
    r.ok && a0 - a1 === PRICE && s1 - s0 === PRICE,
    r.ok ? r.hash : "refused" in r ? r.refused : r.error,
  );
};
const refusedWith = async (label: string, code: string) => {
  const a0 = await usdcOf(account);
  const r = await charge(API, card, service, PRICE);
  check(
    label,
    !r.ok && "refused" in r && r.refused === code && (await usdcOf(account)) === a0,
    r.ok ? `sent ${r.hash}` : "refused" in r ? r.refused : r.error,
  );
};

await chargedOnce("the first charge goes through, once, for the price");
await refusedWith("a second charge in the same period is refused", "PeriodLimitExceeded");
const more = await charge(API, card, service, PRICE + 1n);
check("more than the price is refused", !more.ok && "refused" in more, JSON.stringify(more));

const left = (await readCard(API, account, ruleId))?.resetsAt ?? 0;
const wait = Math.max(5, left - Math.floor(Date.now() / 1000) + 8);
console.log(`  … waiting ${wait}s for the period to refill`);
await Bun.sleep(wait * 1000);
await chargedOnce("the next period's charge goes through");

const freeze = await relayCall(
  API,
  {
    contract: dep.card_policy,
    fn: "set_frozen",
    args: [scAddr(account), scU32(ruleId), scBool(true)],
  },
  { account, ruleId: 0, keys: [owner], verifier: dep.verifier_ed25519 },
  NETWORK.passphrase,
);
check("the owner freezes the card", freeze.ok, freeze.ok ? freeze.hash : JSON.stringify(freeze));
await Bun.sleep(wait * 1000);
await refusedWith("a frozen subscription is refused, even after its period", "Frozen");

console.log(failures ? `\n${failures} failed` : "\nall passed");
process.exit(failures ? 1 : 0);
