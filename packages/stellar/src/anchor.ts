import { xdr } from "@stellar/stellar-sdk";
import { type AccountSigning, credentialAddress, signEntries } from "./auth";

/**
 * Cash out and pay in through an anchor: SEP-45 to sign in as the card account (a contract, which
 * SEP-10 cannot do), then SEP-24 for the anchor's own screen. For a withdrawal the anchor ends up
 * asking for USDC sent to its account with a memo; that last step is an ordinary payment from the
 * account. For a deposit the anchor sends the USDC to the account itself: the test anchor
 * delivers to a contract address with no memo (checked on testnet 2026-12-25).
 *
 * Everything here runs where the owner key is: the browser, or a test. Anchors serve these
 * endpoints with CORS, so nothing goes through our API, and the token never reaches our server.
 */

export type AnchorInfo = {
  homeDomain: string;
  webAuth: string;
  transferServer: string;
  signingKey: string;
};

/** The test anchor Stellar runs. Its USDC is the testnet USDC the accounts hold. */
export const TEST_ANCHOR: AnchorInfo = {
  homeDomain: "testanchor.stellar.org",
  webAuth: "https://testanchor.stellar.org/sep45/auth",
  transferServer: "https://testanchor.stellar.org/sep24",
  signingKey: "GCHLHDBOKG2JWMJQBTLSL5XG6NO7ESXI2TAQKZXCXWXB5WI2X6W233PR",
};

async function json<T>(res: Response): Promise<T> {
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(body.error ?? `the anchor answered ${res.status}`);
  return body;
}

/**
 * Signs in to the anchor as `s.account` and returns its token. The anchor's challenge is a set of
 * auth entries for its web-auth contract: one already signed by the anchor, one for the account,
 * which the owner signs under the owner's rule like any other call.
 */
export async function anchorToken(
  anchor: AnchorInfo,
  s: AccountSigning,
  passphrase: string,
  fetcher: typeof fetch = fetch,
): Promise<string> {
  const q = new URLSearchParams({ account: s.account, home_domain: anchor.homeDomain });
  const challenge = await json<{ authorization_entries: string; network_passphrase?: string }>(
    await fetcher(`${anchor.webAuth}?${q}`),
  );
  if (challenge.network_passphrase && challenge.network_passphrase !== passphrase) {
    throw new Error("the anchor is on another network");
  }
  // An XDR array of auth entries, base64.
  const entries: xdr.SorobanAuthorizationEntry[] = xdr.decodeArray(
    xdr.SorobanAuthorizationEntry,
    challenge.authorization_entries,
    "base64",
  );
  if (entries.length === 0) throw new Error("the anchor's challenge has no entries");
  // Every entry must call only the anchor's web-auth verify; anything else is not a sign-in.
  for (const e of entries) {
    const fn = e.rootInvocation.function;
    if (
      fn.type !== "sorobanAuthorizedFunctionTypeContractFn" ||
      String(fn.contractFn.functionName) !== "web_auth_verify"
    ) {
      throw new Error("the anchor's challenge asks for something other than a sign-in");
    }
    if (e.rootInvocation.subInvocations.length > 0) {
      throw new Error("the anchor's challenge asks for more than a sign-in");
    }
  }
  const mine = entries.find((e) => credentialAddress(e) === s.account);
  const c = mine?.credentials;
  if (c?.type !== "sorobanCredentialsAddress") {
    throw new Error("the anchor's challenge has nothing for this account to sign");
  }
  // The anchor leaves the account's expiry for the client to fill in (0) and sets its own: the
  // signature is given the anchor's, so neither outlives the challenge.
  const until = Math.max(
    ...entries.map((e) =>
      e.credentials.type === "sorobanCredentialsAddress"
        ? Number(e.credentials.address.signatureExpirationLedger)
        : 0,
    ),
  );
  if (until === 0) throw new Error("the anchor's challenge has no expiry");
  const signed = await signEntries(entries, s, until, passphrase);
  if (signed.signed !== 1) throw new Error("the anchor's challenge did not name this account");
  const back = xdr.encodeArray(xdr.SorobanAuthorizationEntry, signed.entries, "base64");
  const r = await json<{ token: string }>(
    await fetcher(anchor.webAuth, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ authorization_entries: back }),
    }),
  );
  return r.token;
}

export type AnchorTransaction = {
  id: string;
  status: string;
  amount_in?: string;
  amount_out?: string;
  amount_fee?: string;
  fee_details?: { total: string; asset?: string };
  withdraw_anchor_account?: string;
  withdraw_memo?: string;
  withdraw_memo_type?: string;
  /** A deposit's destination, as the anchor recorded it. */
  to?: string;
  /** The anchor's Stellar transaction, once it has sent a deposit. */
  stellar_transaction_id?: string;
  more_info_url?: string;
  message?: string;
};

async function startInteractive(
  kind: "withdraw" | "deposit",
  anchor: AnchorInfo,
  token: string,
  account: string,
  asset: { code: string; issuer: string },
  fetcher: typeof fetch,
): Promise<{ id: string; url: string }> {
  const r = await json<{ id: string; url: string; type: string }>(
    await fetcher(`${anchor.transferServer}/transactions/${kind}/interactive`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ asset_code: asset.code, asset_issuer: asset.issuer, account }),
    }),
  );
  if (!r.id || !r.url?.startsWith("https://")) {
    throw new Error("the anchor did not give a screen to open");
  }
  return { id: r.id, url: r.url };
}

/** Starts a withdrawal: the anchor's screen to open, and the transaction to watch. */
export function startWithdrawal(
  anchor: AnchorInfo,
  token: string,
  account: string,
  asset: { code: string; issuer: string },
  fetcher: typeof fetch = fetch,
): Promise<{ id: string; url: string }> {
  return startInteractive("withdraw", anchor, token, account, asset, fetcher);
}

/**
 * Starts a deposit from a bank into `account`: the anchor's screen to open (where the person says
 * how much and pays the anchor), and the transaction to watch. The anchor then sends `asset` to the
 * account, so nothing is signed here beyond the sign-in.
 */
export function startDeposit(
  anchor: AnchorInfo,
  token: string,
  account: string,
  asset: { code: string; issuer: string },
  fetcher: typeof fetch = fetch,
): Promise<{ id: string; url: string }> {
  return startInteractive("deposit", anchor, token, account, asset, fetcher);
}

/** Statuses after which an anchor transaction will not move again. */
export const ANCHOR_FINAL = [
  "completed",
  "error",
  "expired",
  "refunded",
  "no_market",
  "too_small",
  "too_large",
] as const;

/** Where a withdrawal or a deposit stands, read from the anchor. */
export async function anchorTransaction(
  anchor: AnchorInfo,
  token: string,
  id: string,
  fetcher: typeof fetch = fetch,
): Promise<AnchorTransaction> {
  const r = await json<{ transaction: AnchorTransaction }>(
    await fetcher(`${anchor.transferServer}/transaction?id=${encodeURIComponent(id)}`, {
      headers: { authorization: `Bearer ${token}` },
    }),
  );
  return r.transaction;
}

/** A withdrawal's state. The same read as `anchorTransaction`, kept for the cash-out screen. */
export const withdrawal = anchorTransaction;
