// A share of Soroswap's USDC/XLM pool from a card account on testnet, through HTTP only. The owner
// buys XLM, adds USDC and XLM at the pool's price, reads the share back from the chain, withdraws
// half and then the rest, then puts 1 USDC in alone (swapped in part, then added); a card on the same account, the direct USDC/EURC pair and a minimum above
// the price are each refused with nothing moved. Balances and the share are read back after every
// step, and the account's market view lists the deposit, the withdrawals and the swap.
//
//   bun run dev            (in one terminal)
//   bun run live:pools     (in another)

import {
  addCardRuleArgs,
  addLiquidityArgs,
  amountOut,
  amountsFor,
  TESTNET as dep,
  type Ed25519,
  NETWORK,
  newKey,
  pairedAmount,
  rebalanceSwap,
  relayCall,
  removeLiquidityArgs,
  swapArgs,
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
const deadline = () => BigInt(Math.floor(Date.now() / 1000) + 600);
const why = (r: any) => (r.ok ? r.hash : "refused" in r ? r.refused.code : r.error);

type Held = { usdc: bigint; xlm: bigint; shares: bigint };
const held = async (a: string): Promise<Held> => {
  const [acc, m] = await Promise.all([get(`/account/${a}`), get(`/account/${a}/market`)]);
  const pos = (m.positions as any[]).find((p) => p.pool === "usdc-xlm");
  return {
    usdc: BigInt(acc.balance.units),
    xlm: BigInt(acc.xlm.units),
    shares: BigInt(pos?.shares ?? "0"),
  };
};
const pool = async () => {
  const p = ((await get("/market/pools")).pools as any[]).find((x) => x.id === "usdc-xlm");
  return {
    r0: BigInt(p.reserves[0]),
    r1: BigInt(p.reserves[1]),
    supply: BigInt(p.totalSupply),
  };
};

const owner = newKey();
const account: string = (await post("/accounts", { owner: toHex(owner.publicKey) })).address;
check("account opened", typeof account === "string", account);
const drip = await post(`/account/${account}/faucet`);
check("faucet", typeof drip.hash === "string", drip.hash ?? drip.error);

const as = (keys: Ed25519[], rule: number, fn: string, args: ReturnType<typeof swapArgs>) =>
  relayCall(
    API,
    { contract: dep.soroswap_router, fn, args },
    signing(account, rule, keys),
    NETWORK.passphrase,
  );

// 1. XLM to pair with USDC.
const buy = 4n * USDC_UNIT;
const q = BigInt((await get(`/swap/quote?from=usdc&amount=${buy}`)).amountOut ?? "0");
const bought = await as([owner], 0, "swap_exact_tokens_for_tokens", [
  ...swapArgs(buy, (q * 99n) / 100n, [dep.usdc_sac, dep.xlm_sac], account, deadline()),
]);
check("the owner buys XLM with 4 USDC", bought.ok, why(bought));
const start = await held(account);
check("no share yet", start.shares === 0n, `${start.shares}`);

// 2. Add 2 USDC and the XLM that goes with it at the pool's price, at most 1% off.
const p0 = await pool();
const usdcIn = 2n * USDC_UNIT;
const xlmIn = pairedAmount(usdcIn, p0.r0, p0.r1);
const min = (x: bigint) => (x * 99n) / 100n;
const addArgs = (a: bigint, b: bigint, minA: bigint, minB: bigint) =>
  addLiquidityArgs(dep.usdc_sac, dep.xlm_sac, a, b, minA, minB, account, deadline());

// More XLM offered than the price pairs with 2 USDC, and a minimum on it above that price:
// Soroswap refuses, nothing is broadcast. (Like Uniswap v2 it checks the minimum of the side it
// trims, not of the side it takes whole, so the minimum has to be on the XLM.)
const greedy = await as([owner], 0, "add_liquidity", addArgs(usdcIn, xlmIn * 2n, 0n, xlmIn * 2n));
const afterGreedy = await held(account);
check(
  "a minimum above the deposit is refused, nothing moved",
  !greedy.ok &&
    afterGreedy.usdc === start.usdc &&
    afterGreedy.xlm === start.xlm &&
    afterGreedy.shares === 0n,
  why(greedy),
);

const added = await as(
  [owner],
  0,
  "add_liquidity",
  addArgs(usdcIn, xlmIn, min(usdcIn), min(xlmIn)),
);
check("the owner adds 2 USDC and its XLM to USDC/XLM", added.ok, why(added));
const mid = await held(account);
const usdcSpent = start.usdc - mid.usdc;
const xlmSpent = start.xlm - mid.xlm;
check(
  "USDC and XLM down by at most what was offered and at least the minimums",
  usdcSpent <= usdcIn && usdcSpent >= min(usdcIn) && xlmSpent <= xlmIn && xlmSpent >= min(xlmIn),
  `usdc -${usdcSpent}, xlm -${xlmSpent}`,
);
const p1 = await pool();
const worth = amountsFor(mid.shares, p1.r0, p1.r1, p1.supply);
check(
  "the share is on chain, and is worth what went in (within 0.1%)",
  mid.shares > 0n &&
    worth[0] <= usdcSpent &&
    worth[0] * 1000n >= usdcSpent * 999n &&
    worth[1] <= xlmSpent &&
    worth[1] * 1000n >= xlmSpent * 999n,
  `${mid.shares} shares = ${worth[0]} usdc + ${worth[1]} xlm`,
);

// 3. A card on the same account cannot reach the router.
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
check("a card is issued", issue.ok, why(issue));
const cardRule = ((await get(`/account/${account}`)).cards as { ruleId: number }[])[0]?.ruleId ?? 1;
const byCard = await as([cardKey], cardRule, "add_liquidity", addArgs(ONE_CENT(), 1n, 0n, 0n));
const byCardOut = await as([cardKey], cardRule, "remove_liquidity", [
  ...removeLiquidityArgs(dep.usdc_sac, dep.xlm_sac, mid.shares, 0n, 0n, account, deadline()),
]);
const afterCard = await held(account);
check(
  "the card can neither add nor withdraw, nothing moved",
  !byCard.ok &&
    !byCardOut.ok &&
    afterCard.usdc === mid.usdc &&
    afterCard.xlm === mid.xlm &&
    afterCard.shares === mid.shares,
  `${why(byCard)} / ${why(byCardOut)}`,
);
function ONE_CENT() {
  return USDC_UNIT / 100n;
}

// 4. The direct USDC/EURC pair is not one of ours: the relayer will not pay for it.
const direct = await relayCall(
  API,
  {
    contract: dep.soroswap_router,
    fn: "add_liquidity",
    args: addLiquidityArgs(dep.usdc_sac, dep.eurc_sac, ONE_CENT(), 1n, 0n, 0n, account, deadline()),
  },
  signing(account, 0, [owner]),
  NETWORK.passphrase,
);
check("the direct USDC/EURC pair is refused by the relayer", !direct.ok, why(direct));

// 5. Withdraw half, then the rest.
const out = async (shares: bigint) => {
  const p = await pool();
  const [a, b] = amountsFor(shares, p.r0, p.r1, p.supply);
  return as([owner], 0, "remove_liquidity", [
    ...removeLiquidityArgs(dep.usdc_sac, dep.xlm_sac, shares, min(a), min(b), account, deadline()),
  ]);
};
const half = mid.shares / 2n;
const w1 = await out(half);
const h1 = await held(account);
check(
  "half the share withdrawn: the share down by exactly that, USDC and XLM up",
  w1.ok && mid.shares - h1.shares === half && h1.usdc > mid.usdc && h1.xlm > mid.xlm,
  why(w1),
);
const w2 = await out(h1.shares);
const end = await held(account);
check(
  "the rest withdrawn: no share left, and back within 0.1% of what went in",
  w2.ok &&
    end.shares === 0n &&
    (start.usdc - end.usdc) * 1000n <= usdcIn &&
    (start.xlm - end.xlm) * 1000n <= xlmIn,
  `${why(w2)}  usdc ${start.usdc} -> ${end.usdc}, xlm ${start.xlm} -> ${end.xlm}`,
);

// 6. Rebalance: 1 USDC alone into the pool. The part `rebalanceSwap` gives is swapped for XLM
// first, then what is left and what the swap paid at least go in together, and the share is worth
// the USDC less the swap's fee and its move (within 1%).
const solo = 1n * USDC_UNIT;
const before = await held(account);
const pr = await pool();
const toSwap = rebalanceSwap(solo, pr.r0);
const pays = amountOut(toSwap, pr.r0, pr.r1);
const leastPaid = min(pays);
const swapped = await as([owner], 0, "swap_exact_tokens_for_tokens", [
  ...swapArgs(toSwap, leastPaid, [dep.usdc_sac, dep.xlm_sac], account, deadline()),
]);
const mid2 = await held(account);
check(
  `rebalance, first the swap: ${toSwap} of ${solo} USDC for XLM`,
  swapped.ok && before.usdc - mid2.usdc === toSwap && mid2.xlm - before.xlm >= leastPaid,
  why(swapped),
);
const left = solo - toSwap;
// What the swap paid, read back from the balance: that, not the quote or its minimum, goes in.
const paid = mid2.xlm - before.xlm;
const min2 = (x: bigint) => (x * 98n) / 100n;
const joined = await as([owner], 0, "add_liquidity", addArgs(left, paid, min2(left), min2(paid)));
const after = await held(account);
const pa = await pool();
const [su, sx] = amountsFor(after.shares, pa.r0, pa.r1, pa.supply);
// The share's worth in USDC at the pool's price now.
const worthUsdc = su + (sx * pa.r0) / pa.r1;
check(
  "then both in: a share worth the 1 USDC within 1%, and no XLM taken beyond what the swap paid",
  joined.ok &&
    after.shares > 0n &&
    worthUsdc * 100n >= solo * 99n &&
    after.xlm >= before.xlm &&
    before.usdc - after.usdc <= solo,
  `${why(joined)}  share worth ${worthUsdc} USDC, xlm ${before.xlm} -> ${after.xlm}`,
);
const w3 = await out(after.shares);
check("and withdrawn again: no share left", w3.ok && (await held(account)).shares === 0n, why(w3));

// 7. The account's market view, read once the API's pool events have caught up.
await new Promise((r) => setTimeout(r, 16_000));
const m = await get(`/account/${account}/market`);
const kinds = (m.liquidity as any[]).map((l) => l.kind);
check(
  "its market view lists two deposits and three withdrawals",
  kinds.filter((k) => k === "deposit").length === 2 &&
    kinds.filter((k) => k === "withdraw").length === 3,
  kinds.join(", "),
);
const swaps = (m.trades as any[]).filter((t) => t.from === "usdc" && t.to === "xlm");
check(
  "and the two swaps, 4 USDC in and the rebalance's part",
  swaps.length === 2 &&
    swaps.some((t) => t.amountIn === buy.toString() && t.hops === 1) &&
    swaps.some((t) => t.amountIn === toSwap.toString() && t.hops === 1),
  JSON.stringify(swaps),
);

console.log(failures === 0 ? "\nall good" : `\n${failures} failed`);
process.exit(failures === 0 ? 0 : 1);
