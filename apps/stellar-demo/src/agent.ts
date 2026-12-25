// An AI agent with a card, and nothing else.
//
//   CARD_LINK='https://…/hold#C…' bun run --cwd apps/stellar-demo agent
//
// The owner issues an "AI agent" card in the app and copies its link. This script is the agent: it
// holds only that card key, never the account's. It calls a paid data API, which answers
// 402 Payment Required with its requirements (x402 version 2); the agent signs the transfer's auth
// entries with its card key and asks again with that payment, which the API's facilitator settles.
// The card policy decides on chain whether the payment may happen. When the day's budget runs out the network refuses, and the agent stops on
// its own: there is nothing it could do to spend more, whatever its code says.
//
// The API is `src/provider.ts`, started here unless PROVIDER_URL points at one already running.

import { formatUsdc, fromHex, keyFromSeed, MERCHANTS, NETWORK, TESTNET } from "@eldia/stellar";
import { startProvider } from "./provider";
import {
  decode,
  encode,
  NETWORK_ID,
  type PaymentRequired,
  payWithCard,
  type Settled,
} from "./x402";

const API = process.env.API_URL ?? "http://localhost:3001";
const link = process.env.CARD_LINK ?? "";
const m = link.split("#")[1]?.match(/^(C[A-Z2-7]{55})\.(\d+)\.([0-9a-f]{64})\./);
if (!m) {
  console.error("Set CARD_LINK to the link of an agent card from the app.");
  process.exit(1);
}
const [, account = "", rule = "", seed = ""] = m;
const ruleId = Number(rule);
const key = keyFromSeed(fromHex(seed));
const PROVIDER = process.env.PROVIDER_URL ?? `http://localhost:${startProvider().port}`;
const name = (a: string) => MERCHANTS.find((x) => x.address === a)?.name ?? a;

console.log(`agent on card ${ruleId} of ${account}, asking ${PROVIDER}/quote\n`);

for (let request = 1; request <= 20; request++) {
  const url = `${PROVIDER}/quote?symbol=XLM`;
  const first = await fetch(url);
  const asked = decode<PaymentRequired>(first.headers.get("PAYMENT-REQUIRED"));
  if (first.status !== 402 || !asked) {
    console.log(`  request ${request}: unexpected ${first.status}. Stopping.`);
    break;
  }
  const need = asked.accepts.find(
    (a) => a.scheme === "exact" && a.network === NETWORK_ID && a.asset === TESTNET.usdc_sac,
  );
  if (!need) {
    console.log(`  request ${request}: requirements this agent cannot pay. Stopping.`);
    break;
  }
  const pay = await payWithCard(API, { account, ruleId, key }, need, asked.resource);
  if (!pay.ok) {
    console.log(`  request ${request}: could not sign a payment (${pay.error}). Stopping.`);
    break;
  }
  const answer = await fetch(url, { headers: { "PAYMENT-SIGNATURE": encode(pay.payment) } });
  if (answer.status === 402) {
    const why = decode<PaymentRequired>(answer.headers.get("PAYMENT-REQUIRED"))?.error;
    console.log(`  request ${request}: 402, payment refused (${why ?? "no reason"}). Stopping.`);
    break;
  }
  const settled = decode<Settled>(answer.headers.get("PAYMENT-RESPONSE"));
  const body = (await answer.json()) as { price?: string; error?: string };
  console.log(
    answer.ok
      ? `  request ${request}: paid ${formatUsdc(BigInt(need.amount))} USDC to ${name(need.payTo)}, got XLM at ${body.price}  ${NETWORK.explorerTx}${settled?.transaction}`
      : `  request ${request}: ${answer.status} ${body.error ?? ""}`,
  );
}
process.exit(0);
