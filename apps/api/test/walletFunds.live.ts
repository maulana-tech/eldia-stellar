// Money from a person's own Stellar wallet into their Eldia account, against a running API and
// testnet, through HTTP only. The wallet (a fresh G... key, played by stellar-sdk) starts empty:
// test XLM from friendbot, test USDC bought with it, then 1.00 USDC and 2 XLM moved into the
// account the same wallet owns. Each step is read back on both sides. Then what the endpoint
// refuses: a payment it did not build, a transfer to a contract that is not a card account, an
// unsigned transaction, and a wallet without the USDC it tries to move.
//
//   bun run dev                 (in one terminal)
//   bun run live:wallet-funds   (in another)

import { NETWORK } from "@eldia/stellar";
import {
  Asset,
  BASE_FEE,
  Horizon,
  Keypair,
  Operation,
  TransactionBuilder,
} from "@stellar/stellar-sdk";

const API = process.env.API_URL ?? "http://localhost:3001";
let failures = 0;
const check = (label: string, ok: boolean, detail = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "  ok  " : "  FAIL"} ${label}${detail ? `  ${detail}` : ""}`);
};
const call = async (path: string, body?: unknown) => {
  const res = await fetch(`${API}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, ...((await res.json()) as any) };
};
const sign = (xdr: string, kp: Keypair) => {
  const tx = TransactionBuilder.fromXDR(xdr, NETWORK.passphrase);
  tx.sign(kp);
  return tx.toXDR();
};

const kp = Keypair.random();
const me = kp.publicKey();
console.log(`wallet ${me}`);

let w = await call(`/wallet/${me}`);
check("a new wallet does not exist yet", w.exists === false && w.usdc === null);

w = await call(`/wallet/${me}/fund`, {});
check("friendbot funds it with test XLM", w.exists === true && BigInt(w.xlm) > 0n, w.xlm);

const buy = await call(`/wallet/${me}/prepare`, { kind: "buy" });
const bought = await call("/wallet/submit", { xdr: sign(buy.xdr, kp) });
check(
  "the wallet buys test USDC with its XLM",
  bought.ok === true && bought.kind === "buy",
  bought.error ?? "",
);
w = await call(`/wallet/${me}`);
check("it holds exactly 20.00 USDC", w.usdc === "200000000", String(w.usdc));

const owned = await call("/accounts", { wallet: me });
const account: string = owned.address;
check(
  "the same wallet owns an Eldia account",
  typeof account === "string" && account.startsWith("C"),
  account,
);

const before = BigInt((await call(`/account/${account}`)).balance.units);
const dep = await call(`/wallet/${me}/prepare`, {
  kind: "deposit",
  asset: "usdc",
  account,
  amount: "10000000",
});
const sent = await call("/wallet/submit", { xdr: sign(dep.xdr, kp) });
check(
  "the wallet moves 1.00 USDC into it",
  sent.ok === true && sent.kind === "deposit",
  sent.error ?? "",
);
const after = BigInt((await call(`/account/${account}`)).balance.units);
check("the account gained exactly 1.00", after - before === 10_000_000n, `${before} -> ${after}`);
w = await call(`/wallet/${me}`);
check("the wallet holds exactly 19.00", w.usdc === "190000000", String(w.usdc));

const xlmBefore = BigInt(
  (await call(`/account/${account}`)).xlm.units ?? (await call(`/account/${account}`)).xlm,
);
const depX = await call(`/wallet/${me}/prepare`, {
  kind: "deposit",
  asset: "xlm",
  account,
  amount: "20000000",
});
const sentX = await call("/wallet/submit", { xdr: sign(depX.xdr, kp) });
const xlmAfterRaw = (await call(`/account/${account}`)).xlm;
const xlmAfter = BigInt(xlmAfterRaw.units ?? xlmAfterRaw);
check(
  "2 XLM moves in too, exactly",
  sentX.ok === true && xlmAfter - xlmBefore === 20_000_000n,
  `${xlmBefore} -> ${xlmAfter}`,
);

// Refusals: nothing below may be sent.
const horizon = new Horizon.Server(NETWORK.horizonUrl);
const src = await horizon.loadAccount(me);
const pay = new TransactionBuilder(src, { fee: BASE_FEE, networkPassphrase: NETWORK.passphrase })
  // To an account that exists, so the network would take it: only the endpoint can refuse it.
  .addOperation(
    Operation.payment({
      destination: "GB6CSIX3SHAKNB6CP7NBK73UELSYNBSXKGTLRCSOI5QYWS3HJBVORSBL",
      asset: Asset.native(),
      amount: "1",
    }),
  )
  .setTimeout(60)
  .build();
pay.sign(kp);
const r1 = await call("/wallet/submit", { xdr: pay.toXDR() });
check(
  "a payment Eldia did not build is refused, by Eldia",
  r1.status === 400 && r1.error === "not a transaction Eldia builds",
  r1.error,
);

const r2 = await call(`/wallet/${me}/prepare`, {
  kind: "deposit",
  asset: "usdc",
  account: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
  amount: "10000000",
});
check(
  "a transfer to a contract that is not a card account is refused",
  r2.status === 400,
  r2.error,
);

const unsigned = await call(`/wallet/${me}/prepare`, {
  kind: "deposit",
  asset: "usdc",
  account,
  amount: "10000000",
});
const r3 = await call("/wallet/submit", { xdr: unsigned.xdr });
check(
  "an unsigned transaction is refused",
  r3.status === 400 && r3.error === "the wallet has not signed it",
  r3.error,
);

const r4 = await call(`/wallet/${me}/prepare`, {
  kind: "deposit",
  asset: "usdc",
  account,
  amount: "1000000000",
});
check("more USDC than the wallet holds is refused", r4.status === 400, r4.error);

const final = BigInt((await call(`/account/${account}`)).balance.units);
check("after the refusals the account still holds the same", final === after, `${final}`);
w = await call(`/wallet/${me}`);
check("and the wallet still holds 19.00", w.usdc === "190000000", String(w.usdc));

console.log(failures ? `\n${failures} failed` : "\nall good");
process.exit(failures ? 1 : 0);
