// Paying a bank QR code through Gaian, against Gaian's sandbox and testnet, as far as it can go
// without a person's identity check. Starts its own API with the Gaian keys from its env or the root `.env`.
// Creates one sandbox Gaian user per run; moves no money.
//
//   bun run live:gaian
//
// What it proves: the signed requests are accepted, every Gaian route refuses anyone but the
// owner, the sandbox's VietQR is read, a price is refused until the identity check passes (with
// Gaian's reason, in our words), and an order cannot be placed from a price that was never given.
// What it cannot prove, and says: a whole payment, which needs an approved identity check.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gaianDigest, newKey, toHex } from "@eldia/stellar";
import { Keypair } from "@stellar/stellar-sdk";

const SANDBOX_VIETQR =
  "00020101021238600010A00000072701300006970407011697040000000000180208QRIBFTTA53037045802VN63047A5B";
const PORT = Number(process.env.GAIAN_PORT ?? 3018);
const API = `http://localhost:${PORT}`;

let failures = 0;
const check = (label: string, ok: boolean, detail = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "  ok  " : "  FAIL"} ${label}${detail ? `  ${detail}` : ""}`);
};

// The Gaian keys, handed to the API it starts and never printed: from this process's own env when
// it has them (on a server, `set -a; . /etc/eldia/api.env; set +a` first), else from the root .env.
const ROOT_ENV = join(import.meta.dir, "../../../.env");
const fromFile = existsSync(ROOT_ENV)
  ? Object.fromEntries(
      readFileSync(ROOT_ENV, "utf8")
        .split("\n")
        .map((l) => l.match(/^(GAIAN_[A-Z_]+)=(.*)$/))
        .filter((m): m is RegExpMatchArray => m !== null)
        .map((m) => [m[1], (m[2] ?? "").replace(/^"|"$/g, "")]),
    )
  : {};
const rootEnv: Record<string, string> = process.env.GAIAN_API_KEY
  ? Object.fromEntries(
      ["GAIAN_API_URL", "GAIAN_API_KEY", "GAIAN_API_SECRET"]
        .filter((k) => process.env[k])
        .map((k) => [k, process.env[k] as string]),
    )
  : fromFile;
if (!rootEnv.GAIAN_API_KEY) throw new Error("no GAIAN_API_KEY in this env or in the root .env");

const proc = Bun.spawn(["bun", "src/index.ts"], {
  cwd: join(import.meta.dir, ".."),
  env: {
    ...process.env,
    ...rootEnv,
    PORT: String(PORT),
    STATE_DB_PATH: ":memory:",
    EVENTS_DB_PATH: ":memory:",
    SCHEDULES_DB_PATH: ":memory:",
    NODE_ENV: "development",
  },
  stdout: "ignore",
  stderr: "ignore",
});
for (let i = 0; i < 80; i++) {
  try {
    if ((await fetch(`${API}/health`)).ok) break;
  } catch {}
  await Bun.sleep(250);
}

const json = async (r: Response) => ({
  status: r.status,
  body: (await r.json().catch(() => null)) as any,
});
const owner = newKey();
const proof = async (address: string, key = owner) => {
  const at = Date.now();
  return {
    "x-eldia-at": String(at),
    "x-eldia-key": toHex(key.publicKey),
    "x-eldia-signature": toHex(await key.sign(gaianDigest(address, at))),
  };
};
const call = async (address: string, path: string, body?: unknown, key = owner) =>
  json(
    await fetch(`${API}/account/${address}/gaian${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { "content-type": "application/json", ...(await proof(address, key)) },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );

try {
  const status = await json(await fetch(`${API}/gaian`));
  check(
    "Gaian is on, and the signed request is accepted",
    status.body?.available === true,
    JSON.stringify(status.body).slice(0, 160),
  );
  console.log(`  --   the sandbox quotes ${status.body?.rates?.length ?? 0} countries right now`);

  const opened = await json(
    await fetch(`${API}/accounts`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ owner: toHex(owner.publicKey) }),
    }),
  );
  const account: string = opened.body?.address;
  check("account opened", typeof account === "string", account);

  const unsigned = await json(await fetch(`${API}/account/${account}/gaian`));
  check(
    "without the owner's signature, refused",
    unsigned.status === 401,
    JSON.stringify(unsigned.body),
  );
  const stranger = await call(account, "", undefined, newKey());
  check(
    "with another key's signature, refused",
    stranger.status === 403,
    JSON.stringify(stranger.body),
  );

  const before = await call(account, "");
  check(
    "no Gaian user until one is needed",
    before.status === 200 && before.body?.linked === false,
  );

  const link = await call(account, "/verify", {});
  check(
    "a link to Gaian's own identity page",
    typeof link.body?.url === "string" && link.body.url.startsWith("https://"),
    link.body?.url ? new URL(link.body.url).host : JSON.stringify(link.body),
  );
  const after = await call(account, "");
  check(
    "now linked, every country not started",
    after.body?.linked === true &&
      after.body.markets.length > 0 &&
      after.body.markets.every((m: { ready: boolean }) => !m.ready),
    `${after.body?.markets?.length ?? 0} countries`,
  );

  const qr = await call(account, "/qr", { qr: SANDBOX_VIETQR });
  check(
    "the sandbox QR is read: who it pays, in which country",
    qr.body?.country === "VN" && typeof qr.body?.beneficiaryName === "string",
    `${qr.body?.beneficiaryName ?? JSON.stringify(qr.body)}, ${qr.body?.bankName ?? ""}`,
  );
  check(
    "and it says it cannot be paid yet, in words",
    qr.body?.ready === false && /Vietnam/.test(qr.body?.words ?? ""),
    qr.body?.words,
  );

  const junk = await call(account, "/qr", { qr: "hello" });
  check("text that is not a QR is refused", junk.status === 400, junk.body?.error);

  const wallet = Keypair.random().publicKey();
  const price = await call(account, "/quote", { qr: SANDBOX_VIETQR, amount: "50000", wallet });
  check(
    "a price is refused until the identity check passes",
    price.status === 400,
    price.body?.error,
  );

  const order = await call(account, "/order", { quoteId: "not-a-price" });
  check("an order from a price never given is refused", order.status === 400, order.body?.error);
  const paid = await call(account, "/pay", { orderId: "not-an-order", xdr: "x" });
  check("paying an order that does not exist is refused", paid.status === 400, paid.body?.error);
  const list = await call(account, "/orders");
  check("no orders", Array.isArray(list.body) && list.body.length === 0);

  console.log(
    "  --   not checked here: a whole payment. It needs one sandbox identity check approved.",
  );
} finally {
  proc.kill();
}

console.log(failures === 0 ? "\nall as expected" : `\n${failures} failed`);
process.exit(failures === 0 ? 0 : 1);
