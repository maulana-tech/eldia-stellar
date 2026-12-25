// Recovery against a running API and testnet, through HTTP only. The owner names three trusted
// contacts, two of whom must agree, with a short wait. The owner's key is then treated as lost:
// a new key asks, two contacts sign, the wait runs out, two contacts sign again, and the new key
// owns the account alone. Every step is read back from the chain.
//
//   bun run dev                (in one terminal)
//   bun run live:recovery      (in another)

import {
  addRecoveryRuleArgs,
  TESTNET as dep,
  type Ed25519,
  fromHex,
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
const DELAY = 30;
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
const shop = MERCHANTS[0]?.address ?? "";

const owner = newKey();
const account: string = (await post("/accounts", { owner: toHex(owner.publicKey) })).address;
check("account opened", typeof account === "string", account);
const drip = await post(`/account/${account}/faucet`);
check("faucet", typeof drip.hash === "string", drip.hash ?? drip.error);

const guardians = [newKey(), newKey(), newKey()];
const setup = await relayCall(
  API,
  {
    contract: account,
    fn: "add_context_rule",
    args: addRecoveryRuleArgs(
      account,
      { verifier: dep.verifier_ed25519, policy: dep.recovery_policy },
      { guardians: guardians.map((g) => g.publicKey), threshold: 2, delaySecs: BigInt(DELAY) },
    ),
  },
  signing(account, 0, [owner]),
  NETWORK.passphrase,
);
check("trusted contacts set up", setup.ok, setup.ok ? setup.hash : JSON.stringify(setup));
const read = await get(`/account/${account}/recovery`);
check(
  "setup read back: 3 contacts, 2 needed",
  read.setup?.guardians?.length === 3 &&
    read.setup?.threshold === 2 &&
    read.setup?.pending === null,
);

// The owner's key is lost. A new one asks.
const fresh = newKey();
const newOwner = { verifier: dep.verifier_ed25519, publicKey: toHex(fresh.publicKey) };
const sign = async (id: string, g: Ed25519) => {
  const r = await get(`/recoveries/${id}`);
  const sig = await g.sign(fromHex(r.digest));
  return post(`/recoveries/${id}/sign`, { publicKey: toHex(g.publicKey), signature: toHex(sig) });
};

const early = await post("/recoveries", { account, step: "finish", newOwner });
check("finishing before starting is refused", early.status === 400, early.error);

const started = await post("/recoveries", { account, step: "start", newOwner });
check("start requested", started.ok === true, started.id);
const stranger = newKey();
const s0 = await sign(started.id, stranger);
check("a stranger's signature is refused", s0.status === 400, s0.error);
const s1 = await sign(started.id, guardians[0] as Ed25519);
check("one contact signs, nothing sent yet", s1.ok === true && s1.sent === false, `${s1.signed}/2`);
const s2 = await sign(started.id, guardians[1] as Ed25519);
check("second contact signs, recovery started", s2.sent === true, s2.hash ?? JSON.stringify(s2));
const waiting = (await get(`/account/${account}/recovery`)).setup?.pending;
check(
  "chain shows the recovery waiting for the new key",
  waiting?.newOwner?.publicKey === newOwner.publicKey,
);

const tooEarly = await post("/recoveries", { account, step: "finish", newOwner });
if (tooEarly.ok) {
  await sign(tooEarly.id, guardians[0] as Ed25519);
  const r = await sign(tooEarly.id, guardians[2] as Ed25519);
  check(
    "finishing inside the wait is refused by the chain",
    r.refused?.code === "TooEarly",
    JSON.stringify(r.refused),
  );
} else {
  check(
    "finishing inside the wait is refused by the chain",
    tooEarly.refused?.code === "TooEarly",
    JSON.stringify(tooEarly),
  );
}

console.log(`  ..   waiting ${DELAY}s for the delay to pass`);
await Bun.sleep((DELAY + 8) * 1000);
const finish = await post("/recoveries", { account, step: "finish", newOwner });
check("finish requested", finish.ok === true, finish.id ?? JSON.stringify(finish));
await sign(finish.id, guardians[2] as Ed25519);
const f2 = await sign(finish.id, guardians[0] as Ed25519);
check("two contacts sign, recovery finished", f2.sent === true, f2.hash ?? JSON.stringify(f2));
const after = await get(`/account/${account}/recovery`);
check("nothing left waiting", after.setup?.pending === null);

const before = BigInt((await get(`/account/${account}`)).balance.units);
const pay = (k: Ed25519) =>
  relayCall(
    API,
    {
      contract: dep.usdc_sac,
      fn: "transfer",
      args: [scAddr(account), scAddr(shop), i128(USDC_UNIT)],
    },
    signing(account, 0, [k]),
    NETWORK.passphrase,
  );
const paid = await pay(fresh);
const mid = BigInt((await get(`/account/${account}`)).balance.units);
check(
  "the new key pays alone, balance moved by exactly 1.00",
  paid.ok && before - mid === USDC_UNIT,
  `${before} -> ${mid}`,
);
const lost = await pay(owner);
const end = BigInt((await get(`/account/${account}`)).balance.units);
check(
  "the lost key is refused, nothing moved",
  !lost.ok && end === mid,
  lost.ok ? "" : "refused" in lost ? lost.refused.code : lost.error,
);

console.log(failures === 0 ? "\nall good" : `\n${failures} failed`);
process.exit(failures === 0 ? 0 : 1);
