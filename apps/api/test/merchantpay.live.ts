// A card pays a shop that settles in XLM, on testnet, through HTTP only. The card spends USDC;
// merchant_pay converts it on Soroswap in the same transaction and the shop receives XLM. The
// card's limit and its merchant list still hold, and USDC sent to merchant_pay on its own is
// refused. Every step reads both sides back.
//
//   bun run dev                  (in one terminal)
//   bun run live:merchant-pay    (in another)

import {
  addCardRuleArgs,
  approveRequest,
  TESTNET as dep,
  type Ed25519,
  i128,
  MERCHANTS,
  merchantPayArgs,
  NETWORK,
  newKey,
  relayCall,
  requestApproval,
  scAddr,
  toHex,
  USDC_UNIT,
} from "@eldia/stellar";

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
const signing = (account: string, ruleId: number, keys: Ed25519[]) => ({
  account,
  ruleId,
  keys,
  verifier: dep.verifier_ed25519,
});
const why = (r: Awaited<ReturnType<typeof relayCall>>) =>
  r.ok ? r.hash : "refused" in r ? r.refused.code : r.error;
const deadline = () => BigInt(Math.floor(Date.now() / 1000) + 600);

const shop = MERCHANTS.find((m) => m.settles === "xlm");
if (!shop) throw new Error("no merchant settles in XLM; run apps/stellar-demo merchants");
const usdcOf = async (a: string) => BigInt((await get(`/account/${a}`)).balance.units);
const xlmOf = async (a: string) => BigInt((await get(`/account/${a}`)).xlm.units);

const owner = newKey();
const account: string = (await post("/accounts", { owner: toHex(owner.publicKey) })).address;
check("account opened", typeof account === "string", account);
const drip = await post(`/account/${account}/faucet`);
check("faucet", typeof drip.hash === "string", drip.hash ?? drip.error);

const issue = async (
  name: string,
  key: Ed25519,
  categories: string[],
  extra: { approvers?: Uint8Array[]; approvalAbove?: bigint } = {},
) => {
  const r = await relayCall(
    API,
    {
      contract: account,
      fn: "add_context_rule",
      args: addCardRuleArgs(
        { token: dep.usdc_sac, verifier: dep.verifier_ed25519, policy: dep.card_policy },
        name,
        { cardKey: key.publicKey, periodLimit: 5n * USDC_UNIT, categories, ...extra },
      ),
    },
    signing(account, 0, [owner]),
    NETWORK.passphrase,
  );
  const cards = (await get(`/account/${account}`)).cards as { ruleId: number; name: string }[];
  return { r, ruleId: cards.find((c) => c.name === name)?.ruleId ?? -1 };
};
const payShop = (ruleId: number, key: Ed25519, amount: bigint, minOut: bigint) =>
  relayCall(
    API,
    {
      contract: dep.merchant_pay,
      fn: "pay",
      args: merchantPayArgs(account, shop.address, amount, minOut, deadline()),
    },
    signing(account, ruleId, [key]),
    NETWORK.passphrase,
  );

const food = newKey();
const bali = await issue("Bali", food, ["food"]);
check("a food card is issued", bali.r.ok && bali.ruleId > 0, why(bali.r));

const amount = 2n * USDC_UNIT;
const quote = BigInt((await get(`/swap/quote?from=usdc&amount=${amount}`)).amountOut ?? "0");
const minOut = (quote * 99n) / 100n;
check("Soroswap quotes 2 USDC in XLM", quote > 0n, `${quote} stroops`);

const before = { usdc: await usdcOf(account), xlm: await xlmOf(shop.address) };
const paid = await payShop(bali.ruleId, food, amount, minOut);
check(`the card pays ${shop.name} 2 USDC`, paid.ok, why(paid));
const after = { usdc: await usdcOf(account), xlm: await xlmOf(shop.address) };
check(
  "USDC down by exactly 2, the shop's XLM up by at least the minimum",
  before.usdc - after.usdc === amount && after.xlm - before.xlm >= minOut,
  `usdc ${before.usdc} -> ${after.usdc}, shop xlm +${after.xlm - before.xlm}`,
);
const card = (
  (await get(`/account/${account}`)).cards as { ruleId: number; available: string }[]
).find((c) => c.ruleId === bali.ruleId);
check(
  "the card is charged once: 3 of 5 left",
  card?.available === String(3n * USDC_UNIT),
  card?.available,
);

const over = await payShop(bali.ruleId, food, 4n * USDC_UNIT, 0n);
check(
  "over the limit through merchant_pay is refused, nothing moved",
  !over.ok && (await usdcOf(account)) === after.usdc,
  why(over),
);

const health = newKey();
const ibu = await issue("Ibu", health, ["health"]);
const wrong = await payShop(ibu.ruleId, health, amount, 0n);
check(
  "a pharmacy-only card cannot pay a food shop by converting",
  !wrong.ok && "refused" in wrong && wrong.refused.code === "DestinationNotAllowed",
  why(wrong),
);

const sneak = await relayCall(
  API,
  {
    contract: dep.usdc_sac,
    fn: "transfer",
    args: [scAddr(account), scAddr(dep.merchant_pay), i128(amount)],
  },
  signing(account, bali.ruleId, [food]),
  NETWORK.passphrase,
);
check(
  "USDC sent to merchant_pay on its own is refused",
  !sneak.ok && "refused" in sneak && sneak.refused.code === "NotAllowed",
  why(sneak),
);

// Above the card's approval threshold, a converting payment waits for the owner like any other:
// the holder signs, the owner signs on another device, the API combines them. The entry has two
// auth contexts here, so both signatures carry two rule ids.
const staffKey = newKey();
const staff = await issue("Budi", staffKey, ["food"], {
  approvers: [owner.publicKey],
  approvalAbove: 1n * USDC_UNIT,
});
const bigOne = {
  contract: dep.merchant_pay,
  fn: "pay",
  args: merchantPayArgs(account, shop.address, amount, 0n, deadline()),
};
const alone = await payShop(staff.ruleId, staffKey, amount, 0n);
check(
  "over the threshold, the card alone is refused",
  !alone.ok && "refused" in alone && alone.refused.code === "ApprovalRequired",
  why(alone),
);
const asked = await requestApproval(
  API,
  bigOne,
  { account, ruleId: staff.ruleId, key: staffKey },
  NETWORK.passphrase,
);
check("the holder asks the owner", asked.ok, JSON.stringify(asked));
const req = (await get(`/account/${account}/approvals`)).approvals?.[0];
const shopBefore = await xlmOf(shop.address);
const approved = await approveRequest(API, req?.id ?? "", req?.digest ?? "", owner);
check("the owner approves and it goes through", approved.ok, JSON.stringify(approved));
check("the shop's XLM went up", (await xlmOf(shop.address)) > shopBefore);

// EURC: the relayer carries an owner's EURC transfer to the token. The account holds none, so the
// token refuses it for the balance (#10), not the relayer. That a card cannot move EURC is a
// contract test (card_account, test_merchant_pay.rs), where the account does hold another token.
const eurc = (ruleId: number, keys: Ed25519[]) =>
  relayCall(
    API,
    {
      contract: dep.eurc_sac,
      fn: "transfer",
      args: [scAddr(account), scAddr(shop.address), i128(1n)],
    },
    signing(account, ruleId, keys),
    NETWORK.passphrase,
  );
const byOwner = await eurc(0, [owner]);
check(
  "the owner's EURC transfer reaches the token, which refuses it for the balance",
  !byOwner.ok && "refused" in byOwner && byOwner.refused.code === "#10",
  why(byOwner),
);
const acct = await get(`/account/${account}`);
check("the account reads an EURC balance", acct.eurc?.units === "0", JSON.stringify(acct.eurc));

const items = (await get(`/account/${account}/activity`)).items as {
  counterpartyName: string | null;
  card: { name: string } | null;
  amount: string;
}[];
const row = items.find((i) => i.counterpartyName === shop.name && i.card?.name === "Bali");
check(
  "activity names the shop and the card, not merchant_pay",
  row?.card?.name === "Bali" && row.amount === String(amount),
  JSON.stringify(row ?? null),
);

console.log(failures === 0 ? "\nall good" : `\n${failures} failed`);
process.exit(failures === 0 ? 0 : 1);
