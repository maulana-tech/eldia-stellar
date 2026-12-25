// An AI agent with a card, and nothing else.
//
//   CARD_LINK='https://…/hold#C…' bun run --cwd apps/stellar-demo agent
//
// The owner issues an "AI agent" card in the app and copies its link. This script is the agent: it
// holds only that card key, never the account's. It calls a paid data API, which answers
// 402 Payment Required with its terms; the agent pays from its card through the same relayer the
// app uses, and asks again with the transaction hash. The card policy decides on chain whether the
// payment may happen. When the day's budget runs out the network refuses, and the agent stops on
// its own: there is nothing it could do to spend more, whatever its code says.
//
// The API is `src/provider.ts`, started here unless PROVIDER_URL points at one already running.

import {
  formatUsdc,
  fromHex,
  i128,
  keyFromSeed,
  MERCHANTS,
  NETWORK,
  relayCall,
  scAddr,
  TESTNET,
} from "@eldia/stellar";
import { startProvider, type Terms } from "./provider";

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
  const ask = (proof?: string) =>
    fetch(`${PROVIDER}/quote?symbol=XLM`, { headers: proof ? { "x-payment": proof } : {} });
  const first = await ask();
  if (first.status !== 402) {
    console.log(`  request ${request}: unexpected ${first.status}. Stopping.`);
    break;
  }
  const terms = ((await first.json()) as Terms).accepts[0];
  if (!terms || terms.asset !== TESTNET.usdc_sac || terms.network !== "stellar-testnet") {
    console.log(`  request ${request}: terms this agent cannot pay. Stopping.`);
    break;
  }
  const price = BigInt(terms.maxAmountRequired);
  const r = await relayCall(
    API,
    {
      contract: TESTNET.usdc_sac,
      fn: "transfer",
      args: [scAddr(account), scAddr(terms.payTo), i128(price)],
    },
    { account, ruleId, keys: [key], verifier: TESTNET.verifier_ed25519 },
    NETWORK.passphrase,
  );
  if (!r.ok) {
    const why = "refused" in r ? r.refused.code : r.error;
    console.log(`  request ${request}: 402, payment refused by the network (${why}). Stopping.`);
    break;
  }
  const answer = await ask(r.hash);
  const body = (await answer.json()) as { price?: string; error?: string };
  console.log(
    answer.ok
      ? `  request ${request}: paid ${formatUsdc(price)} USDC to ${name(terms.payTo)}, got XLM at ${body.price}  ${NETWORK.explorerTx}${r.hash}`
      : `  request ${request}: paid, but ${answer.status} ${body.error ?? ""}`,
  );
}
process.exit(0);
