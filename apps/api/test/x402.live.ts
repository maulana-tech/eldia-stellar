// An agent card paying a paid API over x402 version 2, on testnet. The API answers 402 with its
// requirements; the card signs a transfer's auth entries; the API's facilitator (Eldia's relayer
// here, or FACILITATOR_URL) settles it; the API reads the transfer back before it answers. At the
// card's limit the settlement is refused by the network, and a payment cannot be used twice.
// Every payment reads both balances back. It runs against two paid APIs on the same code: the
// sample provider in apps/stellar-demo, then the API's own `/x402/price`, the one the app's agent
// asks, which must give a real Soroswap price for each payment.
//
//   bun run dev         (in one terminal)
//   bun run live:x402   (in another)

import {
  addCardRuleArgs,
  TESTNET as dep,
  NETWORK,
  newKey,
  relayCall,
  scAddr,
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
import { PAY_TO, PRICE, startProvider } from "../../stellar-demo/src/provider";
import {
  decode,
  encode,
  type PaymentRequired,
  payWithCard,
  type Settled,
} from "../../stellar-demo/src/x402";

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
/** The provider is a plain address, not an account the API composes: read the SAC. */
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

const owner = newKey();
const account: string = (await post("/accounts", { owner: toHex(owner.publicKey) })).address;
check("account opened", typeof account === "string", account);
const drip = await post(`/account/${account}/faucet`);
check("faucet", typeof drip.hash === "string", drip.hash ?? drip.error);

// The AI agent template's shape: one service, a daily budget. Four answers from each of three:
// the sample provider, the API's own /x402/price settled by the relayer, and settled by the
// x402 reference facilitator inside the API (`?facilitator=reference`).
const BUDGET = 12n * PRICE;
const cardKey = newKey();
const issue = await relayCall(
  API,
  {
    contract: account,
    fn: "add_context_rule",
    args: addCardRuleArgs(
      { token: dep.usdc_sac, verifier: dep.verifier_ed25519, policy: dep.card_policy },
      "Research agent",
      {
        cardKey: cardKey.publicKey,
        perTxLimit: USDC_UNIT,
        periodLimit: BUDGET,
        periodSecs: 86_400n,
        merchants: [PAY_TO],
      },
    ),
  },
  { account, ruleId: 0, keys: [owner], verifier: dep.verifier_ed25519 },
  NETWORK.passphrase,
);
check("the owner issues an agent card", issue.ok, issue.ok ? issue.hash : JSON.stringify(issue));
const ruleId =
  ((await get(`/account/${account}`)).cards as { ruleId: number; name: string }[]).find(
    (c) => c.name === "Research agent",
  )?.ruleId ?? 1;
const card = { account, ruleId, key: cardKey };

const server = startProvider(0);
let url = `http://localhost:${server.port}/quote?symbol=XLM`;

const ask = async () => {
  const res = await fetch(url);
  return {
    status: res.status,
    asked: decode<PaymentRequired>(res.headers.get("PAYMENT-REQUIRED")),
  };
};
const payOnce = async () => {
  const { asked } = await ask();
  const need = asked?.accepts[0];
  if (!asked || !need) return { status: 0, error: "no requirements" } as const;
  const pay = await payWithCard(API, card, need, asked.resource);
  if (!pay.ok) return { status: 0, error: pay.error } as const;
  const res = await fetch(url, { headers: { "PAYMENT-SIGNATURE": encode(pay.payment) } });
  const json = (await res.json().catch(() => null)) as {
    price?: string;
    units?: string;
    facilitator?: { name?: string; verify?: unknown; settle?: unknown; refusedBy?: string };
  } | null;
  return {
    status: res.status,
    payment: pay.payment,
    settled: decode<Settled>(res.headers.get("PAYMENT-RESPONSE")),
    body: res.ok ? json : null,
    facilitator: json?.facilitator,
    error: decode<PaymentRequired>(res.headers.get("PAYMENT-REQUIRED"))?.error,
  };
};

// The card may pay Data API only. Another of the API's services is refused by the network, and
// nothing moves.
{
  url = `${API}/x402/ledger`;
  const before = await usdcOf(account);
  const other = await payOnce();
  check(
    "a service the card may not pay (Ledger API) is refused by the network, and nothing moves",
    other.status === 402 &&
      other.error === "DestinationNotAllowed" &&
      (await usdcOf(account)) === before,
    other.error ?? String(other.status),
  );
  url = `http://localhost:${server.port}/quote?symbol=XLM`;
}

const targets = [
  {
    name: "the sample provider",
    url: `http://localhost:${server.port}/quote?symbol=XLM`,
    fixed: true,
  },
  {
    name: "the API's own /x402/price, settled by the relayer",
    url: `${API}/x402/price`,
    fixed: false,
  },
  {
    name: "the API's own /x402/price, settled by the x402 reference facilitator",
    url: `${API}/x402/price?facilitator=reference`,
    fixed: false,
    last: true,
  },
];
for (const target of targets) {
  url = target.url;
  console.log(`\n  ${target.name}`);
  const last_ = await story(target.fixed, Boolean(target.last));
  if (last_ && "payment" in last_ && last_.payment) {
    const replay = await fetch(url, { headers: { "PAYMENT-SIGNATURE": encode(last_.payment) } });
    check("a payment already used buys nothing", replay.status === 402);
  }
  if (target.last && last_ && "facilitator" in last_) {
    check(
      "the answer names the reference facilitator, which verified and settled it",
      /reference facilitator/.test(String(last_.facilitator?.name)) &&
        (last_.facilitator?.verify as { isValid?: boolean } | undefined)?.isValid === true &&
        (last_.facilitator?.settle as { success?: boolean } | undefined)?.success === true,
      String(last_.facilitator?.name),
    );
  }
}

{
  const sup = (await get("/facilitator/supported")) as {
    kinds?: { scheme: string; network: string }[];
    signers?: Record<string, string[]>;
  };
  check(
    "/facilitator/supported: exact on stellar:testnet, with its own key, not the relayer's",
    sup.kinds?.[0]?.scheme === "exact" &&
      sup.kinds?.[0]?.network === "stellar:testnet" &&
      (sup.signers?.["stellar:testnet"]?.length ?? 0) === 1,
    sup.signers?.["stellar:testnet"]?.[0] ?? "",
  );
}

async function story(fixed: boolean, refuseAfter: boolean) {
  const first = await ask();
  check(
    "unpaid, the API answers 402 with v2 requirements: the price, in USDC, to the provider",
    first.status === 402 &&
      first.asked?.x402Version === 2 &&
      first.asked.accepts[0]?.amount === PRICE.toString() &&
      first.asked.accepts[0]?.payTo === PAY_TO,
  );
  let last: Awaited<ReturnType<typeof payOnce>> | null = null;
  for (let n = 1; n <= 4; n++) {
    const [a0, p0] = [await usdcOf(account), await usdcAt(PAY_TO)];
    last = await payOnce();
    const [a1, p1] = [await usdcOf(account), await usdcAt(PAY_TO)];
    const priced = fixed || ("body" in last && BigInt(last.body?.units ?? "0") > 0n);
    check(
      `answer ${n}: paid over x402, settled, charged once for the price`,
      last.status === 200 &&
        Boolean(last.settled?.success) &&
        a0 - a1 === PRICE &&
        p1 - p0 === PRICE &&
        priced,
      `${last.settled?.transaction ?? last.error ?? ""}${"body" in last && last.body?.price ? `  XLM at ${last.body.price}` : ""}`,
    );
  }
  if (!refuseAfter) return last;
  const a0 = await usdcOf(account);
  const fifth = await payOnce();
  check(
    "past the day's budget, the settlement is refused by the network and nothing moves",
    fifth.status === 402 && fifth.error === "PeriodLimitExceeded" && (await usdcOf(account)) === a0,
    fifth.error ?? String(fifth.status),
  );
  return last;
}

server.stop(true);
console.log(failures ? `\n${failures} failed` : "\nall passed");
process.exit(failures ? 1 : 0);
