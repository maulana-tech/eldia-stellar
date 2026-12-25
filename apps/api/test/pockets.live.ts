// A card with its own balance, on testnet, through HTTP only. The owner opens a pocket (a second
// account with the same key), puts a card in it, moves 5 USDC in, and the card can spend those 5
// and no more, though the main account still holds plenty. Then the rest goes back. Every step
// reads balances back.
//
//   bun run dev            (in one terminal)
//   bun run live:pockets   (in another)

import {
  addCardRuleArgs,
  TESTNET as dep,
  type Ed25519,
  i128,
  MERCHANTS,
  NETWORK,
  newKey,
  relayCall,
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
const usdcOf = async (a: string) => BigInt((await get(`/account/${a}`)).balance.units);
const pharmacy = MERCHANTS.find((m) => m.category === "health")?.address ?? "";
const transfer = (from: string, to: string, amount: bigint) => ({
  contract: dep.usdc_sac,
  fn: "transfer",
  args: [scAddr(from), scAddr(to), i128(amount)],
});

const owner = newKey();
const account: string = (await post("/accounts", { owner: toHex(owner.publicKey) })).address;
check("account opened", typeof account === "string", account);
const drip = await post(`/account/${account}/faucet`);
check("faucet", typeof drip.hash === "string", drip.hash ?? drip.error);

const opened = await post(`/account/${account}/pockets`);
const pocket: string = opened.address;
check(
  "a pocket is opened",
  opened.status === 200 && typeof pocket === "string",
  pocket ?? opened.error,
);
const again = (await get(`/account/${account}`)).pockets as { address: string }[];
check("the account lists it", again.length === 1 && again[0]?.address === pocket);

const cardKey = newKey();
const issue = await relayCall(
  API,
  {
    contract: pocket,
    fn: "add_context_rule",
    args: addCardRuleArgs(
      { token: dep.usdc_sac, verifier: dep.verifier_ed25519, policy: dep.card_policy },
      "Bantuan",
      { cardKey: cardKey.publicKey, periodLimit: 50n * USDC_UNIT, categories: ["health"] },
    ),
  },
  signing(pocket, 0, [owner]),
  NETWORK.passphrase,
);
check("the owner's key issues a card in the pocket", issue.ok, why(issue));

const fund = await relayCall(
  API,
  transfer(account, pocket, 5n * USDC_UNIT),
  signing(account, 0, [owner]),
  NETWORK.passphrase,
);
check(
  "5 USDC moved into the pocket",
  fund.ok && (await usdcOf(pocket)) === 5n * USDC_UNIT,
  why(fund),
);

const card = (
  (await get(`/account/${account}`)).cards as {
    account: string;
    ruleId: number;
    name: string;
    pocket: { balance: { units: string } } | null;
  }[]
).find((c) => c.name === "Bantuan");
check(
  "the account's cards include it, in the pocket, with the pocket's balance",
  card?.account === pocket && card.pocket?.balance.units === String(5n * USDC_UNIT),
  JSON.stringify(card ?? null),
);
const ruleId = card?.ruleId ?? 1;

const main0 = await usdcOf(account);
const spend = await relayCall(
  API,
  transfer(pocket, pharmacy, 3n * USDC_UNIT),
  signing(pocket, ruleId, [cardKey]),
  NETWORK.passphrase,
);
check("the card pays 3 from its own balance", spend.ok, why(spend));
check(
  "the pocket is down 3 and the main account did not move",
  (await usdcOf(pocket)) === 2n * USDC_UNIT && (await usdcOf(account)) === main0,
);

const over = await relayCall(
  API,
  transfer(pocket, pharmacy, 3n * USDC_UNIT),
  signing(pocket, ruleId, [cardKey]),
  NETWORK.passphrase,
);
check(
  "3 more is refused: the card's limit allows it, the pocket does not hold it",
  !over.ok && (await usdcOf(pocket)) === 2n * USDC_UNIT,
  why(over),
);
const reach = await relayCall(
  API,
  transfer(account, pharmacy, 1n),
  signing(account, ruleId, [cardKey]),
  NETWORK.passphrase,
);
check(
  "the card cannot spend from the main account",
  !reach.ok && (await usdcOf(account)) === main0,
  why(reach),
);

const back = await relayCall(
  API,
  transfer(pocket, account, 2n * USDC_UNIT),
  signing(pocket, 0, [owner]),
  NETWORK.passphrase,
);
check(
  "the owner moves the rest back",
  back.ok && (await usdcOf(pocket)) === 0n && (await usdcOf(account)) === main0 + 2n * USDC_UNIT,
  why(back),
);

const items = (await get(`/account/${account}/activity`)).items as {
  counterpartyName: string | null;
  card: { name: string; account: string } | null;
  internal: boolean;
  amount: string;
}[];
const paid = items.find((i) => i.card?.name === "Bantuan");
check(
  "the card's payment is in the account's history, from the pocket",
  paid?.card?.account === pocket,
  JSON.stringify(paid ?? null),
);
const moves = items.filter((i) => i.internal);
check(
  "the moves in and out show once each, marked internal, named for the card",
  moves.length === 2 && moves.every((m) => m.counterpartyName === "Bantuan's own balance"),
  JSON.stringify(moves.map((m) => [m.amount, m.counterpartyName])),
);

console.log(failures === 0 ? "\nall good" : `\n${failures} failed`);
process.exit(failures === 0 ? 0 : 1);
