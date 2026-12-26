// What waits for a person survives the API restarting: an approval request, the owner's notices
// and a device's push subscription. This script starts the API itself, twice, on its own port and
// with its own state file, so it needs no server running. Spends testnet fees; about a minute.
//
//   bun run live:restart

import { Database } from "bun:sqlite";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  addCardRuleArgs,
  approveRequest,
  TESTNET as dep,
  type Ed25519,
  i128,
  MERCHANTS,
  NETWORK,
  newKey,
  relayCall,
  requestApproval,
  scAddr,
  toHex,
  USDC_UNIT,
} from "@eldia/stellar";
import { Keypair } from "@stellar/stellar-sdk";

const PORT = Number(process.env.RESTART_PORT ?? 3019);
const API = `http://localhost:${PORT}`;
const STATE = join(tmpdir(), `eldia-restart-${Date.now()}.db`);

let failures = 0;
const check = (label: string, ok: boolean, detail = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "  ok  " : "  FAIL"} ${label}${detail ? `  ${detail}` : ""}`);
};
const get = async (path: string) => (await fetch(`${API}${path}`)).json() as Promise<any>;
const post = async (path: string, body: unknown = {}) =>
  (
    await fetch(`${API}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    })
  ).json() as Promise<any>;
const signing = (account: string, ruleId: number, keys: Ed25519[]) => ({
  account,
  ruleId,
  keys,
  verifier: dep.verifier_ed25519,
});

// One relayer for both runs, so the second server is the same relayer, as after a real restart.
const relayer = Keypair.random();
const funded = await fetch(`https://friendbot.stellar.org/?addr=${relayer.publicKey()}`);
if (!funded.ok) throw new Error(`friendbot: ${funded.status}`);

async function startApi() {
  const proc = Bun.spawn(["bun", "src/index.ts"], {
    cwd: join(import.meta.dir, ".."),
    env: {
      ...process.env,
      PORT: String(PORT),
      STATE_DB_PATH: STATE,
      EVENTS_DB_PATH: ":memory:",
      SCHEDULES_DB_PATH: ":memory:",
      RELAYER_SECRET: relayer.secret(),
      NODE_ENV: "development",
    },
    stdout: "ignore",
    stderr: "ignore",
  });
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`${API}/health`)).ok) return proc;
    } catch {}
    await Bun.sleep(250);
  }
  proc.kill();
  throw new Error("the API did not start");
}

let api = await startApi();
try {
  const owner = newKey();
  const account: string = (await post("/accounts", { owner: toHex(owner.publicKey) })).address;
  check("account opened", typeof account === "string", account);
  const drip = await post(`/account/${account}/faucet`);
  check("faucet", typeof drip.hash === "string", drip.hash ?? drip.error);

  const staff = newKey();
  const issued = await relayCall(
    API,
    {
      contract: account,
      fn: "add_context_rule",
      args: addCardRuleArgs(
        { token: dep.usdc_sac, verifier: dep.verifier_ed25519, policy: dep.card_policy },
        "Budi",
        {
          cardKey: staff.publicKey,
          approvers: [owner.publicKey],
          periodLimit: 10n * USDC_UNIT,
          approvalAbove: 5n * USDC_UNIT,
        },
      ),
    },
    signing(account, 0, [owner]),
    NETWORK.passphrase,
  );
  check("staff card issued", issued.ok);
  const rule = issued.ok ? Number((issued.value as { id: string }).id) : -1;
  const shop = MERCHANTS.find((m) => m.category === "office")?.address ?? "";
  const buy = {
    contract: dep.usdc_sac,
    fn: "transfer",
    args: [scAddr(account), scAddr(shop), i128(6n * USDC_UNIT)],
  };
  const asked = await requestApproval(
    API,
    buy,
    { account, ruleId: rule, key: staff },
    NETWORK.passphrase,
  );
  check("approval requested", asked.ok, JSON.stringify(asked));
  const endpoint = `https://push.example.invalid/${crypto.randomUUID()}`;
  const sub = await fetch(`${API}/account/${account}/push`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ endpoint, keys: { p256dh: "BPub", auth: "auth" } }),
  });
  check("a device subscribed to push", sub.ok, String(sub.status));
  const before = await get(`/account/${account}/approvals`);
  const noticesBefore = (await get(`/account/${account}/notices`)).notices?.length ?? 0;
  check("one approval waiting before the restart", before.approvals?.length === 1);

  api.kill();
  await api.exited;
  api = await startApi();
  console.log("  --   API restarted");

  const after = await get(`/account/${account}/approvals`);
  const req = after.approvals?.[0];
  check(
    "the same request is still waiting, with the same digest",
    after.approvals?.length === 1 &&
      req?.id === before.approvals[0].id &&
      req?.digest === before.approvals[0].digest,
    JSON.stringify(req),
  );
  const noticesAfter = (await get(`/account/${account}/notices`)).notices?.length ?? 0;
  check(
    "the notices are still there",
    noticesAfter > 0 && noticesAfter === noticesBefore,
    `${noticesBefore} then ${noticesAfter}`,
  );
  const db = new Database(STATE, { readonly: true });
  const push = db
    .query<{ body: string }, [string]>("SELECT body FROM kept WHERE kind = 'push' AND id = ?")
    .get(account);
  db.close();
  check("the push subscription is still kept", push?.body.includes(endpoint) === true);

  const start = BigInt((await get(`/account/${account}`)).balance.units);
  const approved = await approveRequest(API, req?.id ?? "", req?.digest ?? "", owner);
  check(
    "the owner approves after the restart, and it is sent",
    approved.ok,
    JSON.stringify(approved),
  );
  const end = BigInt((await get(`/account/${account}`)).balance.units);
  check("exactly 6 USDC left the account", start - end === 6n * USDC_UNIT, `${start - end}`);
  const done = await get(`/approvals/${req?.id}`);
  check("the request reads sent", done.status === "sent" && typeof done.hash === "string");
  const again = await approveRequest(API, req?.id ?? "", req?.digest ?? "", owner);
  check("approving it a second time is refused", !again.ok);
} finally {
  api.kill();
  for (const f of [STATE, `${STATE}-wal`, `${STATE}-shm`]) rmSync(f, { force: true });
}

console.log(failures === 0 ? "\nall as expected" : `\n${failures} failed`);
process.exit(failures === 0 ? 0 : 1);
