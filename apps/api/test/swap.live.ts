// A swap from a card account through Soroswap on testnet, through HTTP only. The owner sells
// 1 USDC for XLM and back; a card on the same account tries the same swap and is refused, because
// a card is scoped to the USDC contract and a swap is a call on the router. Balances are read back
// after each step. Then USDC to EURC and back, through XLM, and the direct pair refused.
//
//   bun run dev            (in one terminal)
//   bun run live:swap      (in another)

import {
  addCardRuleArgs,
  TESTNET as dep,
  type Ed25519,
  NETWORK,
  newKey,
  relayCall,
  swapArgs,
  swapPath,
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
const balances = async (a: string) => {
  const r = await get(`/account/${a}`);
  return {
    usdc: BigInt(r.balance.units),
    xlm: BigInt(r.xlm.units),
    eurc: BigInt(r.eurc?.units ?? "0"),
  };
};
const deadline = () => BigInt(Math.floor(Date.now() / 1000) + 600);

const owner = newKey();
const account: string = (await post("/accounts", { owner: toHex(owner.publicKey) })).address;
check("account opened", typeof account === "string", account);
const drip = await post(`/account/${account}/faucet`);
check("faucet", typeof drip.hash === "string", drip.hash ?? drip.error);

const start = await balances(account);
const sell = 1n * USDC_UNIT;
const q = await get(`/swap/quote?from=usdc&amount=${sell}`);
const expected = BigInt(q.amountOut ?? "0");
check("Soroswap quotes 1 USDC in XLM", expected > 0n, `${q.amountOut} stroops`);

// A minimum far above the quote: the router refuses, nothing is broadcast, nothing moves.
const greedy = await relayCall(
  API,
  {
    contract: dep.soroswap_router,
    fn: "swap_exact_tokens_for_tokens",
    args: swapArgs(sell, expected * 10n, [dep.usdc_sac, dep.xlm_sac], account, deadline()),
  },
  signing(account, 0, [owner]),
  NETWORK.passphrase,
);
const afterGreedy = await balances(account);
check(
  "a minimum above the price is refused, nothing moved",
  !greedy.ok && afterGreedy.usdc === start.usdc && afterGreedy.xlm === start.xlm,
  greedy.ok ? "" : "refused" in greedy ? greedy.refused.detail : greedy.error,
);

// 1% under the quote.
const minOut = (expected * 99n) / 100n;
const swap = await relayCall(
  API,
  {
    contract: dep.soroswap_router,
    fn: "swap_exact_tokens_for_tokens",
    args: swapArgs(sell, minOut, [dep.usdc_sac, dep.xlm_sac], account, deadline()),
  },
  signing(account, 0, [owner]),
  NETWORK.passphrase,
);
check("the owner swaps 1 USDC for XLM", swap.ok, swap.ok ? swap.hash : JSON.stringify(swap));
const mid = await balances(account);
check(
  "USDC down by exactly 1, XLM up by at least the minimum",
  start.usdc - mid.usdc === sell && mid.xlm - start.xlm >= minOut,
  `usdc ${start.usdc} -> ${mid.usdc}, xlm ${start.xlm} -> ${mid.xlm}`,
);

// A card on the same account, with money left on it, cannot reach the router.
const cardKey = newKey();
const issue = await relayCall(
  API,
  {
    contract: account,
    fn: "add_context_rule",
    args: addCardRuleArgs(
      { token: dep.usdc_sac, verifier: dep.verifier_ed25519, policy: dep.card_policy },
      "Card",
      { cardKey: cardKey.publicKey, periodLimit: 5n * USDC_UNIT },
    ),
  },
  signing(account, 0, [owner]),
  NETWORK.passphrase,
);
check("a card is issued", issue.ok, issue.ok ? issue.hash : JSON.stringify(issue));
const rules = (await get(`/account/${account}`)).cards as { ruleId: number }[];
const cardRule = rules[0]?.ruleId ?? 1;
const byCard = await relayCall(
  API,
  {
    contract: dep.soroswap_router,
    fn: "swap_exact_tokens_for_tokens",
    args: swapArgs(sell, minOut, [dep.usdc_sac, dep.xlm_sac], account, deadline()),
  },
  signing(account, cardRule, [cardKey]),
  NETWORK.passphrase,
);
const afterCard = await balances(account);
check(
  "the card's swap is refused, nothing moved",
  !byCard.ok && afterCard.usdc === mid.usdc && afterCard.xlm === mid.xlm,
  byCard.ok ? "" : "refused" in byCard ? byCard.refused.code : byCard.error,
);

// And back: sell the XLM that came in.
const got = mid.xlm - start.xlm;
const back = BigInt((await get(`/swap/quote?from=xlm&amount=${got}`)).amountOut ?? "0");
const ret = await relayCall(
  API,
  {
    contract: dep.soroswap_router,
    fn: "swap_exact_tokens_for_tokens",
    args: swapArgs(got, (back * 99n) / 100n, [dep.xlm_sac, dep.usdc_sac], account, deadline()),
  },
  signing(account, 0, [owner]),
  NETWORK.passphrase,
);
const end = await balances(account);
check(
  "the XLM swaps back to USDC",
  ret.ok && end.xlm === mid.xlm - got && end.usdc > mid.usdc,
  ret.ok ? `${ret.hash}  usdc ${mid.usdc} -> ${end.usdc}` : JSON.stringify(ret),
);

// EURC: USDC and the euro meet at XLM, two hops in one call.
const eq = await get(`/swap/quote?from=usdc&to=eurc&amount=${sell}`);
const eurcQuoted = BigInt(eq.amountOut ?? "0");
check(
  "1 USDC is quoted in EURC through XLM",
  eurcQuoted > 0n && eq.path?.length === 3 && eq.path?.[1] === dep.xlm_sac,
  `${eurcQuoted} units`,
);
const swapVia = (amount: bigint, min: bigint, path: string[]) =>
  relayCall(
    API,
    {
      contract: dep.soroswap_router,
      fn: "swap_exact_tokens_for_tokens",
      args: swapArgs(amount, min, path, account, deadline()),
    },
    signing(account, 0, [owner]),
    NETWORK.passphrase,
  );
const direct = await swapVia(sell, 1n, [dep.usdc_sac, dep.eurc_sac]);
const afterDirect = await balances(account);
check(
  "the direct USDC/EURC pair is refused by the relayer, nothing moved",
  !direct.ok && afterDirect.usdc === end.usdc && afterDirect.eurc === end.eurc,
  direct.ok ? "" : "error" in direct ? direct.error : JSON.stringify(direct),
);
const toEuro = await swapVia(sell, (eurcQuoted * 99n) / 100n, swapPath("usdc", "eurc"));
const euro = await balances(account);
const gotEurc = euro.eurc - end.eurc;
check(
  "USDC to EURC: USDC down exactly 1.00, EURC up by at least the minimum, XLM untouched",
  toEuro.ok &&
    end.usdc - euro.usdc === sell &&
    gotEurc >= (eurcQuoted * 99n) / 100n &&
    euro.xlm === end.xlm,
  toEuro.ok ? `${toEuro.hash}  eurc +${gotEurc}` : JSON.stringify(toEuro),
);
const backQ = BigInt(
  (await get(`/swap/quote?from=eurc&to=usdc&amount=${gotEurc}`)).amountOut ?? "0",
);
const fromEuro = await swapVia(gotEurc, (backQ * 99n) / 100n, swapPath("eurc", "usdc"));
const last = await balances(account);
check(
  "and back: EURC down exactly what came in, USDC up",
  fromEuro.ok && last.eurc === end.eurc && last.usdc > euro.usdc,
  fromEuro.ok ? `${fromEuro.hash}  usdc ${euro.usdc} -> ${last.usdc}` : JSON.stringify(fromEuro),
);

console.log(failures === 0 ? "\nall good" : `\n${failures} failed`);
process.exit(failures === 0 ? 0 : 1);
