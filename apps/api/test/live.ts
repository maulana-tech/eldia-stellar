// The whole card story against a running API and testnet, through HTTP only, signing here the
// way the app does in a browser. Not part of `bun test`: it spends testnet fees and takes a minute.
//
//   bun run dev            (in one terminal)
//   bun run live           (in another; API_URL defaults to http://localhost:3001)

import {
  addCardRuleArgs,
  approveRequest,
  TESTNET as dep,
  type Ed25519,
  i128,
  MERCHANTS,
  NETWORK,
  newKey,
  relayCall,
  requestApproval,
  scAddr,
  scBool,
  scU32,
  toHex,
  USDC_UNIT,
} from "@eldia/stellar";

const API = process.env.API_URL ?? "http://localhost:3001";
const merchant = (category: string) => {
  const m = MERCHANTS.find((x) => x.category === category);
  if (!m) throw new Error(`no ${category} merchant`);
  return m.address;
};
let failures = 0;
const check = (label: string, ok: boolean, detail = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "  ok  " : "  FAIL"} ${label}${detail ? `  ${detail}` : ""}`);
};
const get = async (path: string) => (await fetch(`${API}${path}`)).json() as Promise<any>;
const post = async (path: string, body: unknown = {}) =>
  (
    await fetch(`${API}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    })
  ).json() as Promise<any>;
const signing = (account: string, ruleId: number, keys: Ed25519[]) => ({
  account,
  ruleId,
  keys,
  verifier: dep.verifier_ed25519,
});

const owner = newKey();
const opened = await post("/accounts", { owner: toHex(owner.publicKey) });
const account: string = opened.address;
check("account opened", opened.created === true, account);
const again = await post("/accounts", { owner: toHex(owner.publicKey) });
check("same key finds the same account", again.address === account && again.created === false);

const drip = await post(`/account/${account}/faucet`);
check("faucet", typeof drip.hash === "string", drip.hash ?? drip.error);
const start = BigInt((await get(`/account/${account}`)).balance.units);
check("balance read back after faucet", start === BigInt(drip.amount ?? -1), `${start}`);

const mother = newKey();
const issue = await relayCall(
  API,
  {
    contract: account,
    fn: "add_context_rule",
    args: addCardRuleArgs(
      { token: dep.usdc_sac, verifier: dep.verifier_ed25519, policy: dep.card_policy },
      "Mom",
      {
        cardKey: mother.publicKey,
        periodLimit: 10n * USDC_UNIT,
        periodSecs: 604_800n,
        categories: ["health", "food"],
      },
    ),
  },
  signing(account, 0, [owner]),
  NETWORK.passphrase,
);
check("card issued", issue.ok, issue.ok ? issue.hash : JSON.stringify(issue));
const ruleId = issue.ok ? Number((issue.value as { id: string }).id) : -1;

const pay = (to: string, amount: bigint, keys: Ed25519[], rule = ruleId) =>
  relayCall(
    API,
    { contract: dep.usdc_sac, fn: "transfer", args: [scAddr(account), scAddr(to), i128(amount)] },
    signing(account, rule, keys),
    NETWORK.passphrase,
  );

const p1 = await pay(merchant("health"), 4n * USDC_UNIT, [mother]);
check("card pays the pharmacy", p1.ok, p1.ok ? p1.hash : JSON.stringify(p1));
const p2 = await pay(merchant("electro"), 1n * USDC_UNIT, [mother]);
check(
  "card refused at the electronics shop",
  !p2.ok && "refused" in p2 && p2.refused.code === "DestinationNotAllowed",
  JSON.stringify(p2),
);
const p3 = await pay(merchant("food"), 7n * USDC_UNIT, [mother]);
check(
  "card refused past its weekly limit",
  !p3.ok && "refused" in p3 && p3.refused.code === "PeriodLimitExceeded",
  JSON.stringify(p3),
);
const p4 = await pay(merchant("food"), 1n * USDC_UNIT, [mother], 0);
check("card key refused on the owner's rule", !p4.ok, JSON.stringify(p4));

const freeze = await relayCall(
  API,
  {
    contract: dep.card_policy,
    fn: "set_frozen",
    args: [scAddr(account), scU32(ruleId), scBool(true)],
  },
  signing(account, 0, [owner]),
  NETWORK.passphrase,
);
check("owner freezes the card", freeze.ok, freeze.ok ? freeze.hash : JSON.stringify(freeze));
const p5 = await pay(merchant("food"), 1n * USDC_UNIT, [mother]);
check(
  "frozen card refused",
  !p5.ok && "refused" in p5 && p5.refused.code === "Frozen",
  JSON.stringify(p5),
);

const view = await get(`/account/${account}`);
const card = view.cards.find((c: { ruleId: number }) => c.ruleId === ruleId);
check(
  "balance moved by exactly the one payment",
  BigInt(view.balance.units) === start - 4n * USDC_UNIT,
);
// A frozen card has nothing available: the policy answers 0 until it is unfrozen.
check(
  "card shows 4 spent, frozen, nothing available",
  card?.spent === "40000000" && card?.available === "0" && card?.frozen === true,
  JSON.stringify(card),
);
check("card number is masked", /^•••• •••• •••• \d{4}$/.test(card?.number ?? ""));

const history = await get(`/account/${account}/activity`);
const out = history.items.find((i: { direction: string }) => i.direction === "out");
check(
  "activity has the payment, named and labelled with the card",
  out?.amount === "40000000" &&
    out?.counterpartyName === "Green Cross Pharmacy" &&
    out?.card?.name === "Mom",
  JSON.stringify(out),
);

// Staff: a card that needs the owner's approval above 5 USDC. The card alone is refused; the card
// plus the owner, signed on two "devices" and combined by the API, goes through.
const staff = newKey();
const staffIssue = await relayCall(
  API,
  {
    contract: account,
    fn: "add_context_rule",
    args: addCardRuleArgs(
      { token: dep.usdc_sac, verifier: dep.verifier_ed25519, policy: dep.card_policy },
      "Sam",
      {
        cardKey: staff.publicKey,
        approvers: [owner.publicKey],
        periodLimit: 10n * USDC_UNIT,
        approvalAbove: 5n * USDC_UNIT,
      },
    ),
  },
  signing(account, 0, [owner]),
  NETWORK.passphrase,
);
check(
  "staff card issued, owner as approver",
  staffIssue.ok,
  staffIssue.ok ? staffIssue.hash : JSON.stringify(staffIssue),
);
const staffRule = staffIssue.ok ? Number((staffIssue.value as { id: string }).id) : -1;
const bigBuy = {
  contract: dep.usdc_sac,
  fn: "transfer",
  args: [scAddr(account), scAddr(merchant("office")), i128(6n * USDC_UNIT)],
};
const alone = await relayCall(
  API,
  bigBuy,
  signing(account, staffRule, [staff]),
  NETWORK.passphrase,
);
check(
  "6 USDC on the staff card alone is refused",
  !alone.ok && "refused" in alone && alone.refused.code === "ApprovalRequired",
  JSON.stringify(alone),
);
const asked = await requestApproval(
  API,
  bigBuy,
  { account, ruleId: staffRule, key: staff },
  NETWORK.passphrase,
);
check("approval requested", asked.ok, JSON.stringify(asked));
const waiting = await get(`/account/${account}/approvals`);
const req = waiting.approvals?.[0];
check(
  "owner sees it waiting, with the amount",
  req?.amount === "60000000" && req?.status === "pending",
  JSON.stringify(req),
);
const beforeApprove = BigInt((await get(`/account/${account}`)).balance.units);
const approved = await approveRequest(API, req?.id ?? "", req?.digest ?? "", owner);
check("owner approves, the payment goes through", approved.ok, JSON.stringify(approved));
const afterApprove = BigInt((await get(`/account/${account}`)).balance.units);
check(
  "exactly 6 USDC left the account",
  beforeApprove - afterApprove === 6n * USDC_UNIT,
  `${beforeApprove - afterApprove}`,
);
const done = await get(`/approvals/${req?.id}`);
check(
  "the request reads sent, with its hash",
  done.status === "sent" && typeof done.hash === "string",
);

const notOurs = await post("/tx/prepare", {
  contract: dep.usdc_sac,
  fn: "transfer",
  args: [
    scAddr(dep.admin).toXDR("base64"),
    scAddr(account).toXDR("base64"),
    i128(1n).toXDR("base64"),
  ],
});
check(
  "relayer refuses a transfer from an address that is not a card account",
  typeof notOurs.error === "string",
  notOurs.error,
);

console.log(failures === 0 ? "\nall as expected" : `\n${failures} failed`);
process.exit(failures === 0 ? 0 : 1);
