// Standing orders on testnet. The owner makes a card for one payment (one recipient, the amount,
// once a period) and hands its key to the API, which pays the first one at once and the next when
// the period refills, by itself. The key cannot pay anyone else or twice in a period; a card that
// says anything looser is turned away; a frozen card is not paid; a stopped order pays no more.
// Every payment reads both balances back.
//
//   bun run dev              (in one terminal)
//   bun run live:schedules   (in another, about four minutes)

import {
  addCardRuleArgs,
  TESTNET as dep,
  i128,
  NETWORK,
  newKey,
  relayCall,
  scAddr,
  scBool,
  scU32,
  standingOrderDigest,
  toHex,
  USDC_UNIT,
} from "@eldia/stellar";

const API = process.env.API_URL ?? "http://localhost:3001";
let failures = 0;
const check = (label: string, ok: boolean, detail = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "  ok  " : "  FAIL"} ${label}${detail ? `  ${detail}` : ""}`);
};
// biome-ignore lint/suspicious/noExplicitAny: a test reading JSON it checks field by field
const get = async (path: string) => (await fetch(`${API}${path}`)).json() as Promise<any>;
const post = async (path: string, body: unknown, headers: Record<string, string> = {}) => {
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  // biome-ignore lint/suspicious/noExplicitAny: as above
  return { status: res.status, ...((await res.json()) as any) };
};
const usdcOf = async (a: string) => BigInt((await get(`/account/${a}`)).balance.units);

const AMOUNT = 1n * USDC_UNIT + 2_500_000n; // 1.25 USDC
const PERIOD = 60; // a month in the app, a minute here so the test sees it pay again

const open = async () => {
  const key = newKey();
  const address: string = (await post("/accounts", { owner: toHex(key.publicKey) })).address;
  return { key, address };
};
const payer = await open();
const payee = await open();
check("two accounts opened", Boolean(payer.address && payee.address));
const drip = await post(`/account/${payer.address}/faucet`, {});
check("faucet", typeof drip.hash === "string", drip.hash ?? drip.error);

const ownerCall = (contract: string, fn: string, args: ReturnType<typeof scAddr>[]) =>
  relayCall(
    API,
    { contract, fn, args },
    { account: payer.address, ruleId: 0, keys: [payer.key], verifier: dep.verifier_ed25519 },
    NETWORK.passphrase,
  );

const issue = async (name: string, merchants: string[]) => {
  const cardKey = newKey();
  const r = await ownerCall(
    payer.address,
    "add_context_rule",
    addCardRuleArgs(
      { token: dep.usdc_sac, verifier: dep.verifier_ed25519, policy: dep.card_policy },
      name,
      {
        cardKey: cardKey.publicKey,
        perTxLimit: AMOUNT,
        periodLimit: AMOUNT,
        periodSecs: BigInt(PERIOD),
        merchants,
      },
    ),
  );
  const cards = (await get(`/account/${payer.address}`)).cards as {
    ruleId: number;
    name: string;
  }[];
  return { ok: r.ok, cardKey, ruleId: cards.find((c) => c.name === name)?.ruleId ?? -1 };
};

/** The owner's signature over the order, as the app sends it. */
const signed = (digestAt: (at: number) => Uint8Array, key = payer.key) => {
  const at = Date.now();
  return {
    "x-eldia-at": String(at),
    "x-eldia-key": toHex(key.publicKey),
    "x-eldia-signature": toHex(key.sign(digestAt(at))),
  };
};
const startBody = (ruleId: number, seed: Uint8Array, to = payee.address) => ({
  account: payer.address,
  ruleId,
  seed: toHex(seed),
  to,
  amount: AMOUNT.toString(),
  periodSecs: PERIOD,
});
const startDigest =
  (ruleId: number, cardKey: Uint8Array, to = payee.address) =>
  (at: number) =>
    standingOrderDigest({
      action: "start",
      address: payer.address,
      account: payer.address,
      rule: ruleId,
      cardKey: toHex(cardKey),
      to,
      amount: AMOUNT,
      periodSecs: PERIOD,
      at,
    });

// A card that may pay two people is not a standing order, whatever the owner signs.
const loose = await issue("Loose", [payee.address, dep.usdc_sac]);
const refusedLoose = await post(
  `/account/${payer.address}/schedules`,
  startBody(loose.ruleId, loose.cardKey.seed),
  signed(startDigest(loose.ruleId, loose.cardKey.publicKey)),
);
check(
  "a card that may pay anyone else is turned away",
  refusedLoose.status === 400 && /nobody else/.test(refusedLoose.error ?? ""),
  JSON.stringify(refusedLoose),
);

const rent = await issue("Rent", [payee.address]);
check("the owner makes the order's card", rent.ok && rent.ruleId > 0, String(rent.ruleId));

const stranger = newKey();
const notOwner = await post(
  `/account/${payer.address}/schedules`,
  startBody(rent.ruleId, rent.cardKey.seed),
  signed(startDigest(rent.ruleId, rent.cardKey.publicKey), stranger),
);
check("someone else's signature is refused", notOwner.status === 403, JSON.stringify(notOwner));

const [a0, b0] = [await usdcOf(payer.address), await usdcOf(payee.address)];
const started = await post(
  `/account/${payer.address}/schedules`,
  startBody(rent.ruleId, rent.cardKey.seed),
  signed(startDigest(rent.ruleId, rent.cardKey.publicKey)),
);
const [a1, b1] = [await usdcOf(payer.address), await usdcOf(payee.address)];
check(
  "started: the first payment goes at once, exactly the amount, once",
  started.status === 200 && started.first?.ok === true && a0 - a1 === AMOUNT && b1 - b0 === AMOUNT,
  `${started.first?.txHash ?? JSON.stringify(started)}  moved ${a0 - a1} / ${b1 - b0}`,
);
const id: string = started.schedule?.id ?? "";

const again = await post(
  `/account/${payer.address}/schedules`,
  startBody(rent.ruleId, rent.cardKey.seed),
  signed(startDigest(rent.ruleId, rent.cardKey.publicKey)),
);
check("the same card cannot carry two orders", again.status === 409, JSON.stringify(again));

// The key the API holds, used directly: it pays nobody else, and not twice in a period.
const withKey = (to: string) =>
  relayCall(
    API,
    {
      contract: dep.usdc_sac,
      fn: "transfer",
      args: [scAddr(payer.address), scAddr(to), i128(AMOUNT)],
    },
    {
      account: payer.address,
      ruleId: rent.ruleId,
      keys: [rent.cardKey],
      verifier: dep.verifier_ed25519,
    },
    NETWORK.passphrase,
  );
const elsewhere = await withKey(dep.usdc_sac);
check(
  "the order's key cannot pay anyone else",
  !elsewhere.ok && "refused" in elsewhere && elsewhere.refused.code === "DestinationNotAllowed",
  JSON.stringify(elsewhere),
);
const twice = await withKey(payee.address);
check(
  "nor the recipient twice in a period",
  !twice.ok && "refused" in twice && twice.refused.code === "PeriodLimitExceeded",
  JSON.stringify(twice),
);

// Now the API on its own: the period refills and the scheduler pays the next one.
const orderOf = async () =>
  (
    (await get(`/account/${payer.address}/schedules`)).schedules as {
      id: string;
      paidCount: number;
      status: string;
      runs: { ok: boolean; code: string | null }[];
    }[]
  ).find((s) => s.id === id);
console.log("  … waiting for the scheduler to pay the second period");
const deadline = Date.now() + 240_000;
let order = await orderOf();
while ((order?.paidCount ?? 0) < 2 && Date.now() < deadline) {
  await Bun.sleep(10_000);
  order = await orderOf();
}
const [a2, b2] = [await usdcOf(payer.address), await usdcOf(payee.address)];
check(
  "the next period is paid by the API alone, once, exactly the amount",
  order?.paidCount === 2 && a1 - a2 === AMOUNT && b2 - b1 === AMOUNT,
  `paid ${order?.paidCount}, moved ${a1 - a2} / ${b2 - b1}`,
);

// Frozen: the API does not even ask, and the money stays.
const frozen = await ownerCall(dep.card_policy, "set_frozen", [
  scAddr(payer.address),
  scU32(rent.ruleId),
  scBool(true),
]);
check("the owner freezes the card", frozen.ok);
console.log("  … waiting past the next refill with the card frozen");
const until = Date.now() + 200_000;
order = await orderOf();
while (!order?.runs.some((r) => r.code === "Frozen") && Date.now() < until) {
  await Bun.sleep(10_000);
  order = await orderOf();
}
const a3 = await usdcOf(payer.address);
check(
  "a frozen card is not paid",
  Boolean(order?.runs.some((r) => r.code === "Frozen")) && a3 === a2 && order?.paidCount === 2,
  `last ${JSON.stringify(order?.runs[0])}`,
);

// Stopped: the card removed, then the order ended. Nothing more leaves, even after a period.
await ownerCall(dep.card_policy, "set_frozen", [
  scAddr(payer.address),
  scU32(rent.ruleId),
  scBool(false),
]);
const removed = await ownerCall(payer.address, "remove_context_rule", [scU32(rent.ruleId)]);
check("the owner removes the card", removed.ok);
const stopped = await post(
  `/account/${payer.address}/schedules/${id}/stop`,
  {},
  signed((at) => standingOrderDigest({ action: "stop", address: payer.address, id, at })),
);
check("the order is stopped", stopped.schedule?.status === "ended", JSON.stringify(stopped));
await Bun.sleep((PERIOD + 30) * 1000);
const [a4, b4] = [await usdcOf(payer.address), await usdcOf(payee.address)];
check("nothing more is paid after it stopped", a4 === a3 && b4 === b2, `${a3 - a4} / ${b4 - b2}`);
const removedKey = await withKey(payee.address);
check("and the old key signs for nothing", !removedKey.ok, JSON.stringify(removedKey));

console.log(failures ? `\n${failures} failed` : "\nall passed");
process.exit(failures ? 1 : 0);
