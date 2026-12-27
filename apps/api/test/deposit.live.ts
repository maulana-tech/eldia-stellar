// A deposit from a bank, end to end on testnet: a card account signs in to Stellar's test anchor
// with SEP-45 (the owner's key, under the owner's rule), starts a SEP-24 deposit of USDC to itself,
// and fills in the anchor's own screen. The anchor then sends the USDC to the contract address,
// and the account's balance is read back: it must move once, by exactly what the anchor reports.
//
// The anchor's screen (anchor-ref-ui) is a page over two calls to the anchor's business server:
// POST /start trades the screen's token for a session, POST /submit sends the form. This script
// makes those two calls itself, with the fields the screen asks for. The bank is pretend.
//
//   bun run dev             (in one terminal)
//   bun run live:deposit    (in another)

import {
  ANCHOR_FINAL,
  type AnchorTransaction,
  anchorToken,
  anchorTransaction,
  TESTNET as dep,
  NETWORK,
  newKey,
  startDeposit,
  TEST_ANCHOR,
  toHex,
} from "@eldia/stellar";

const API = process.env.API_URL ?? "http://localhost:3001";
/** The business server behind the test anchor's screen, as that screen's own code names it. */
const ANCHOR_SCREEN_SERVER = "https://anchor-reference-server-testanchor.stellar.org";
const USDC = { code: "USDC", issuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5" };
const AMOUNT = "2";

let failures = 0;
const check = (label: string, ok: boolean, detail = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "  ok  " : "  FAIL"} ${label}${detail ? `  ${detail}` : ""}`);
};
const done = () => {
  console.log(failures === 0 ? "\nall good" : `\n${failures} failed`);
  process.exit(failures === 0 ? 0 : 1);
};

/** USDC as the anchor writes it ("1.8"), in base units. */
const units = (s: string | undefined): bigint | null => {
  const m = s?.match(/^(\d{1,12})(?:\.(\d{1,7}))?$/);
  return m ? BigInt(m[1] ?? "0") * 10_000_000n + BigInt((m[2] ?? "").padEnd(7, "0")) : null;
};

const owner = newKey();
const res = await fetch(`${API}/accounts`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ owner: toHex(owner.publicKey) }),
});
const account = ((await res.json()) as { address: string }).address;
check("account opened", account?.startsWith("C"), account);
const balance = async () =>
  BigInt(
    ((await (await fetch(`${API}/account/${account}`)).json()) as { balance: { units: string } })
      .balance.units,
  );

const signing = { account, ruleId: 0, keys: [owner], verifier: dep.verifier_ed25519 };
let token = "";
try {
  token = await anchorToken(TEST_ANCHOR, signing, NETWORK.passphrase);
} catch (e) {
  check("signed in to the anchor", false, (e as Error).message);
  done();
}
check("signed in to the anchor", token.length > 0);

// A token the anchor did not issue starts nothing.
try {
  await startDeposit(TEST_ANCHOR, "not-a-token", account, USDC);
  check("a deposit without the account's token is refused", false, "the anchor started one");
} catch (e) {
  check("a deposit without the account's token is refused", true, (e as Error).message);
}

const before = await balance();
check("the account starts empty", before === 0n, before.toString());

const started = await startDeposit(TEST_ANCHOR, token, account, USDC);
check("the anchor opens a deposit", started.url.startsWith("https://"), started.url.slice(0, 60));
const first = await anchorTransaction(TEST_ANCHOR, token, started.id);
check(
  "it waits for the person, on the anchor's screen",
  first.status === "incomplete",
  first.status,
);

// The anchor's screen: its token for a session, then the deposit form.
const screenToken = new URL(started.url).searchParams.get("token");
const session = (await (
  await fetch(`${ANCHOR_SCREEN_SERVER}/start`, {
    method: "POST",
    headers: { authorization: `Bearer ${screenToken}` },
  })
).json()) as { sessionId?: string };
check("the anchor's screen opens a session", Boolean(session.sessionId));
const submitted = await fetch(`${ANCHOR_SCREEN_SERVER}/submit`, {
  method: "POST",
  headers: { authorization: `Bearer ${session.sessionId}`, "content-type": "application/json" },
  body: JSON.stringify({
    amount: AMOUNT,
    name: "Test",
    surname: "Holder",
    email: "test@example.com",
  }),
});
check("the deposit form is accepted", submitted.ok, String(submitted.status));

let tx: AnchorTransaction = first;
for (let i = 0; i < 60; i++) {
  tx = await anchorTransaction(TEST_ANCHOR, token, started.id);
  if ((ANCHOR_FINAL as readonly string[]).includes(tx.status)) break;
  await Bun.sleep(3000);
}
check(
  "the anchor reports the deposit completed",
  tx.status === "completed",
  `${tx.status} ${(tx as { message?: string }).message ?? ""} ${(tx as { stellar_transaction_id?: string }).stellar_transaction_id ?? ""}`,
);
check("to this account, a contract address, with no memo", tx.to === account, tx.to);
const out = units(tx.amount_out);
check(
  "the anchor says what it sent",
  out !== null && out > 0n,
  `in ${tx.amount_in}, fee ${tx.fee_details?.total ?? tx.amount_fee}, out ${tx.amount_out}`,
);

// The anchor saying so is not the money arriving: read the account until the balance moves.
let after = before;
for (let i = 0; i < 20 && after === before; i++) {
  await Bun.sleep(3000);
  after = await balance();
}
check(
  "the balance moved by exactly what the anchor sent",
  out !== null && after - before === out,
  `${before} -> ${after}, anchor ${out}`,
);
// Once: a while later it has not moved again.
await Bun.sleep(10_000);
const later = await balance();
check("and only once", later === after, `${after} -> ${later}`);

done();
