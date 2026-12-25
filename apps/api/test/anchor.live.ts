// Cash out, as far as a script can take it: a card account signs in to Stellar's test anchor with
// SEP-45 (the owner's key, under the owner's rule) and starts a SEP-24 withdrawal of USDC. The
// anchor's own screen, where a person types bank details, is the anchor's and is left to a person.
//
//   bun run dev            (in one terminal)
//   bun run live:anchor    (in another)

import {
  anchorToken,
  TESTNET as dep,
  NETWORK,
  newKey,
  startWithdrawal,
  TEST_ANCHOR,
  toHex,
  withdrawal,
} from "@eldia/stellar";

const API = process.env.API_URL ?? "http://localhost:3001";
let failures = 0;
const check = (label: string, ok: boolean, detail = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "  ok  " : "  FAIL"} ${label}${detail ? `  ${detail}` : ""}`);
};

const owner = newKey();
const res = await fetch(`${API}/accounts`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ owner: toHex(owner.publicKey) }),
});
const account = ((await res.json()) as { address: string }).address;
check("account opened", account?.startsWith("C"), account);

const signing = { account, ruleId: 0, keys: [owner], verifier: dep.verifier_ed25519 };
let token = "";
try {
  token = await anchorToken(TEST_ANCHOR, signing, NETWORK.passphrase);
} catch (e) {
  check("signed in to the anchor", false, (e as Error).message);
}
const claims = token
  ? JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString())
  : {};
check("signed in to the anchor as the account", claims.sub?.startsWith(account), claims.sub);

// A stranger's key cannot sign in as this account: the account's own check refuses it.
try {
  await anchorToken(TEST_ANCHOR, { ...signing, keys: [newKey()] }, NETWORK.passphrase);
  check("another key cannot sign in as the account", false, "it got a token");
} catch (e) {
  check("another key cannot sign in as the account", true, (e as Error).message);
}

if (token) {
  const started = await startWithdrawal(TEST_ANCHOR, token, account, {
    code: "USDC",
    issuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
  });
  check(
    "the anchor opens a withdrawal",
    started.url.startsWith("https://"),
    started.url.slice(0, 60),
  );
  const t = await withdrawal(TEST_ANCHOR, token, started.id);
  check("and it waits for the person, on the anchor's screen", t.status === "incomplete", t.status);
}

console.log(failures === 0 ? "\nall good" : `\n${failures} failed`);
process.exit(failures === 0 ? 0 : 1);
