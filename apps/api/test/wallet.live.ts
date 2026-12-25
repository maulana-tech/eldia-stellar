// An account owned by a Stellar wallet, against a running API and testnet, through HTTP only.
// The wallet is played by stellar-sdk's `Keypair.signMessage`, which is SEP-53 and what wallets
// such as Freighter sign with: it signs the account's digest as a hex message, and
// `verifier_sep53` checks it on chain. The owner pays, issues a card, reads the card's number;
// another wallet's signature and a raw (non-SEP-53) signature by the right key are both refused,
// and the balance is read back after each.
//
//   bun run dev            (in one terminal)
//   bun run live:wallet    (in another)

import {
  addCardRuleArgs,
  cardViewDigest,
  TESTNET as dep,
  i128,
  MERCHANTS,
  NETWORK,
  newKey,
  relayCall,
  type SigningKey,
  scAddr,
  toHex,
  USDC_UNIT,
  walletKey,
  walletMessage,
} from "@eldia/stellar";
import { Keypair } from "@stellar/stellar-sdk";

const API = process.env.API_URL ?? "http://localhost:3001";
let failures = 0;
const check = (label: string, ok: boolean, detail = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "  ok  " : "  FAIL"} ${label}${detail ? `  ${detail}` : ""}`);
};
const get = async (path: string, headers: Record<string, string> = {}) => {
  const res = await fetch(`${API}${path}`, { headers });
  return { status: res.status, ...((await res.json()) as any) };
};
const post = async (path: string, body: unknown = {}) => {
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, ...((await res.json()) as any) };
};

/** A wallet, as the app sees one: its key, and a signature per SEP-53 over the digest's hex. */
const wallet = (kp: Keypair): SigningKey => ({
  publicKey: walletKey(kp.publicKey()),
  sign: (digest) => new Uint8Array(kp.signMessage(walletMessage(digest))),
  verifier: dep.verifier_sep53,
});
const signing = (account: string, keys: SigningKey[], verifier = dep.verifier_sep53) => ({
  account,
  ruleId: 0,
  keys,
  verifier,
});
const usdc = async (a: string) => BigInt((await get(`/account/${a}`)).balance.units);
const shop = MERCHANTS[0]?.address ?? "";
const pay = (account: string, s: ReturnType<typeof signing>) =>
  relayCall(
    API,
    {
      contract: dep.usdc_sac,
      fn: "transfer",
      args: [scAddr(account), scAddr(shop), i128(USDC_UNIT)],
    },
    s,
    NETWORK.passphrase,
  );
const refusal = (r: Awaited<ReturnType<typeof pay>>) =>
  r.ok ? "sent" : "refused" in r ? r.refused.code : r.error;

const kp = Keypair.random();
const owner = wallet(kp);
const opened = await post("/accounts", { wallet: kp.publicKey() });
const account: string = opened.address;
check("an account opened for the wallet", typeof account === "string" && opened.created, account);
const again = await post("/accounts", { wallet: kp.publicKey() });
check("the same wallet finds the same account", again.address === account && !again.created);
const asDevice = await post("/accounts", { owner: toHex(owner.publicKey) });
check(
  "the same key as a browser key is a different account",
  typeof asDevice.address === "string" && asDevice.address !== account,
  asDevice.address,
);
const drip = await post(`/account/${account}/faucet`);
check("faucet", typeof drip.hash === "string", drip.hash ?? drip.error);

const b0 = await usdc(account);
const paid = await pay(account, signing(account, [owner]));
const b1 = await usdc(account);
check(
  "the wallet pays 1.00, balance moved exactly once",
  paid.ok && b0 - b1 === USDC_UNIT,
  paid.ok ? `${paid.hash}  ${b0} -> ${b1}` : refusal(paid),
);

const stranger = wallet(Keypair.random());
const byStranger = await pay(account, signing(account, [stranger]));
check(
  "another wallet is refused, nothing moved",
  !byStranger.ok && (await usdc(account)) === b1,
  refusal(byStranger),
);

// The right key, but signing the raw digest the way a browser key does: not what a wallet signs.
const raw: SigningKey = {
  publicKey: owner.publicKey,
  sign: (digest) => new Uint8Array(kp.sign(Buffer.from(digest))),
  verifier: dep.verifier_sep53,
};
const byRaw = await pay(account, signing(account, [raw]));
check(
  "the right key without SEP-53 is refused, nothing moved",
  !byRaw.ok && (await usdc(account)) === b1,
  refusal(byRaw),
);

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
  signing(account, [owner]),
  NETWORK.passphrase,
);
check("the wallet issues a card", issue.ok, issue.ok ? issue.hash : JSON.stringify(issue));
const card = ((await get(`/account/${account}`)).cards as { ruleId: number }[])[0];
const rule = card?.ruleId ?? 1;

// The full card number answers the owner only: a signature over the view, checked on chain.
const at = Date.now();
const view = { address: account, rule, pocket: null, at };
const headers = (key: SigningKey) => ({
  "x-eldia-at": String(at),
  "x-eldia-key": toHex(key.publicKey),
  "x-eldia-signature": toHex(key.sign(cardViewDigest(view)) as Uint8Array),
});
const mine = await get(`/account/${account}/card?rule=${rule}`, headers(owner));
check(
  "the wallet reads its card's full number",
  mine.status === 200 && typeof mine.number === "string" && mine.number.length >= 16,
  String(mine.status),
);
const theirs = await get(`/account/${account}/card?rule=${rule}`, headers(stranger));
check("another wallet may not", theirs.status === 403, String(theirs.status));

console.log(failures === 0 ? "\nall good" : `\n${failures} failed`);
process.exit(failures === 0 ? 0 : 1);
