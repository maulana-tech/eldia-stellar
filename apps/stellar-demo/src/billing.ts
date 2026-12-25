// A service billing a subscription card, the way a monthly plan would.
//
//   CARD_LINK='https://…/hold#C…' bun run --cwd apps/stellar-demo billing
//
// The owner issues a "Subscription" card in the app: one service, up to its price each month. The
// service keeps the card's link and charges it once a period. That is a pull: nothing on the
// owner's side runs on a schedule, and nothing on our server holds a key. What the service may
// take is the card's rule, so a second charge in the same month is refused by the network, and a
// plan the owner forgot about cannot charge more than its price. Freezing or removing the card in
// the app ends the subscription for good.
//
// With WATCH=1 the script keeps running and charges again when the period refills.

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

/** The card a link opens: its account, its rule, its key. */
export function parseLink(link: string) {
  const m = link.split("#")[1]?.match(/^(C[A-Z2-7]{55})\.(\d+)\.([0-9a-f]{64})\./);
  if (!m) return null;
  const [, account = "", rule = "", seed = ""] = m;
  return { account, ruleId: Number(rule), key: keyFromSeed(fromHex(seed)) };
}

export type CardState = {
  ruleId: number;
  account?: string;
  name: string;
  frozen: boolean;
  limits: { perTx: string; period: string; periodSecs: number };
  merchants: string[];
  spent: string;
  available: string;
  resetsAt: number | null;
};

/** The card as the API reads it from the chain, or null when the rule is gone. */
export async function readCard(api: string, account: string, ruleId: number) {
  const res = await fetch(`${api}/account/${account}`);
  if (!res.ok) return null;
  const body = (await res.json()) as { cards: CardState[] };
  return body.cards.find((c) => c.ruleId === ruleId && (c.account ?? account) === account) ?? null;
}

export type Charge =
  | { ok: true; hash: string }
  | { ok: false; refused: string }
  | { ok: false; error: string };

/** One charge: `amount` USDC from the card to the service. The card policy decides on chain. */
export async function charge(
  api: string,
  card: NonNullable<ReturnType<typeof parseLink>>,
  payTo: string,
  amount: bigint,
): Promise<Charge> {
  const r = await relayCall(
    api,
    {
      contract: TESTNET.usdc_sac,
      fn: "transfer",
      args: [scAddr(card.account), scAddr(payTo), i128(amount)],
    },
    {
      account: card.account,
      ruleId: card.ruleId,
      keys: [card.key],
      verifier: TESTNET.verifier_ed25519,
    },
    NETWORK.passphrase,
  );
  if (r.ok) return { ok: true, hash: r.hash };
  return "refused" in r ? { ok: false, refused: r.refused.code } : { ok: false, error: r.error };
}

/** The price is the card's own per-payment limit, else its period limit: what the owner agreed to. */
export function priceOf(card: CardState): bigint {
  const perTx = BigInt(card.limits.perTx);
  return perTx > 0n ? perTx : BigInt(card.limits.period);
}

if (import.meta.main) {
  const API = process.env.API_URL ?? "http://localhost:3001";
  const card = parseLink(process.env.CARD_LINK ?? "");
  if (!card) {
    console.error("Set CARD_LINK to the link of a subscription card from the app.");
    process.exit(1);
  }
  const service = MERCHANTS.find((m) => m.category === "software");
  if (!service) throw new Error("no software service in the registry");
  const watch = process.env.WATCH === "1";

  for (;;) {
    const state = await readCard(API, card.account, card.ruleId);
    if (!state) {
      console.log("The card is gone: the owner removed it. The subscription has ended.");
      break;
    }
    const price = priceOf(state);
    console.log(
      `${state.name}: ${formatUsdc(price)} USDC a period to ${service.name}, ${formatUsdc(BigInt(state.available))} available now`,
    );
    const r = await charge(API, card, service.address, price);
    if (r.ok) console.log(`  charged ${formatUsdc(price)} USDC  ${NETWORK.explorerTx}${r.hash}`);
    else if ("refused" in r) console.log(`  refused by the network: ${r.refused}`);
    else console.log(`  not sent: ${r.error}`);

    // The same charge again, at once: the period's budget is spent, so the chain refuses it.
    const again = await charge(API, card, service.address, price);
    console.log(
      again.ok
        ? `  a second charge went through, which the card's limit should have stopped  ${again.hash}`
        : `  a second charge this period: ${"refused" in again ? `refused (${again.refused})` : again.error}`,
    );

    const after = await readCard(API, card.account, card.ruleId);
    if (!watch || !after) break;
    if (after.frozen) {
      console.log("The card is frozen. Waiting for the owner.");
      await Bun.sleep(60_000);
      continue;
    }
    const wait = after.resetsAt
      ? Math.max(5, after.resetsAt - Math.floor(Date.now() / 1000) + 5)
      : 60;
    console.log(`  next charge in ${wait}s\n`);
    await Bun.sleep(wait * 1000);
  }
  process.exit(0);
}
