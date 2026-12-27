import {
  cardViewDigest,
  gaianDigest,
  keyFromSeed,
  NETWORK,
  type SigningKey,
  type SwapAsset,
  standingOrderDigest,
  TESTNET,
  toHex,
} from "@eldia/stellar";

/**
 * The client for `apps/api`, the only backend this app talks to.
 *
 *   1. Never throws. Callers get a `Result`, so a dead backend degrades a screen instead of
 *      blanking it, and nobody can forget a `try`.
 *   2. Env-gated. With `NEXT_PUBLIC_ELDIA_API_URL` unset no request is issued at all, which is what
 *      keeps vitest and Playwright offline.
 *   3. Amounts stay strings: USDC base units, 7 decimals. Decode with BigInt, never Number.
 */

const RAW_BASE_URL = process.env.NEXT_PUBLIC_ELDIA_API_URL ?? "";

/** Origin of `apps/api`, without a trailing slash. `""` when unconfigured. */
export const ELDIA_API_URL = RAW_BASE_URL.replace(/\/+$/, "");
export const eldiaApiEnabled = (): boolean => ELDIA_API_URL !== "";

export const CONTRACTS = TESTNET;
export const PASSPHRASE = NETWORK.passphrase;
export const explorerTx = (hash: string) => `${NETWORK.explorerTx}${hash}`;
export const explorerAccount = (address: string) => `${NETWORK.explorerContract}${address}`;

const TIMEOUT_MS = 20_000;

export type Result<T> = { ok: true; value: T } | { ok: false; code: string; message: string };

export type KycState = {
  status: string;
  verified: boolean;
  sessionId: string | null;
  name: string | null;
  /** No identity service is configured, so nobody was checked. */
  unchecked?: boolean;
};

/** The account's own card. Masked here; the full number only from `getCard`. */
export type CardState = {
  issued: boolean;
  holder: string | null;
  number: string | null;
  accountNumber: string | null;
  expiry: string | null;
};

/** A card the account issued: one context rule, enforced by `card_policy`. */
export type IssuedCard = {
  ruleId: number;
  /** The card policy its rule names. Missing from an older API: the current policy then. */
  policy?: string;
  name: string;
  frozen: boolean;
  validUntilLedger: number | null;
  /** The card key, hex. */
  cardKey: string;
  approvers: string[];
  limits: { perTx: string; period: string; periodSecs: number; approvalAbove: string };
  merchants: string[];
  categories: string[];
  spent: string;
  available: string;
  resetsAt: number | null;
  /** Masked. */
  number: string;
  /**
   * The account the card lives in: the main account, or one of its pockets. Older API builds leave
   * it out, which means the main account.
   */
  account?: string;
  /** Set for a card with its own balance (a pocket): that balance. */
  pocket?: { balance: { units: string; usdc: string } } | null;
};

/**
 * What a card can spend now: what its limit leaves, or, for a card with its own balance, that
 * balance if it is less. A pocket card with 48 left on its limit and 3 in its pocket can pay 3.
 */
export function spendable(card: Pick<IssuedCard, "available" | "pocket">): bigint {
  const left = BigInt(card.available);
  if (!card.pocket) return left;
  const held = BigInt(card.pocket.balance.units);
  return held < left ? held : left;
}

/** Which account a card's rule is in. Two cards can share a rule id if one is in a pocket. */
export const cardHome = (card: Pick<IssuedCard, "account">, main: string) => card.account ?? main;
/** The card page for a card, naming its pocket when it has one. */
export const cardHref = (card: Pick<IssuedCard, "ruleId" | "pocket" | "account">) =>
  card.pocket && card.account
    ? `/cards/${card.ruleId}?in=${card.account}`
    : `/cards/${card.ruleId}`;

export type EldiaAccount = {
  address: string;
  /** Accounts of the owner's with a card of their own in each. Older API builds leave it out. */
  pockets?: { address: string; balance: { units: string; usdc: string }; cards: number }[];
  kyc: KycState;
  balance: { units: string; usdc: string };
  /** XLM from a conversion. Older API builds leave it out. */
  xlm?: { units: string; xlm: string };
  eurc?: { units: string; eurc: string };
  /** Every asset it can swap, in base units (`SWAP_ASSETS`). Missing from an older API. */
  holdings?: Partial<Record<SwapAsset, string>>;
  card: CardState;
  cards: IssuedCard[];
};

export type ActivityEntry = {
  id: string;
  direction: "in" | "out";
  amount: string;
  /** Missing from an older API, which meant USDC. Cards only ever spend USDC. */
  asset?: "USDC" | "EURC";
  /** A move between the account and one of its pockets: the owner's money either way. */
  internal?: boolean;
  counterparty: string;
  counterpartyName: string | null;
  txHash: string;
  ledger: number;
  at: string;
  /** `account` is where the card lives, the main account or a pocket. */
  card: { ruleId: number; name: string | null; account?: string } | null;
};

export type Merchant = {
  name: string;
  category: string;
  /** What it receives. An `xlm` merchant is paid USDC through `merchant_pay`, converted. */
  settles: "usdc" | "xlm";
  address: string;
};

export type FullCard = {
  address: string;
  holder: string | null;
  number: string;
  masked: string;
  accountNumber: string;
  cvv: string;
  expiry: string;
};

async function request<T>(path: string, init?: RequestInit): Promise<Result<T>> {
  if (!eldiaApiEnabled()) {
    return { ok: false, code: "disabled", message: "NEXT_PUBLIC_ELDIA_API_URL is not set" };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${ELDIA_API_URL}${path}`, { ...init, signal: controller.signal });
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      const message =
        body && typeof body === "object" && "error" in body
          ? String((body as { error: unknown }).error)
          : `HTTP ${res.status}`;
      return { ok: false, code: "http", message };
    }
    if (body === null) return { ok: false, code: "parse", message: "response was not JSON" };
    return { ok: true, value: body as T };
  } catch (e) {
    const aborted = e instanceof DOMException && e.name === "AbortError";
    return {
      ok: false,
      code: aborted ? "timeout" : "unavailable",
      message: aborted ? "the backend did not answer in time" : "could not reach the backend",
    };
  } finally {
    clearTimeout(timer);
  }
}

const post = (body: unknown = {}): RequestInit => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

/** Opens the card account owned by `ownerHex`, or finds it: the address is a function of the key. */
export const openAccount = (ownerHex: string) =>
  request<{ address: string; created: boolean; hash?: string }>(
    "/accounts",
    post({ owner: ownerHex }),
  );

/** Opens (or finds) the account owned by a Stellar wallet, from its `G...` address. */
export const openWalletAccount = (wallet: string) =>
  request<{ address: string; created: boolean; hash?: string }>("/accounts", post({ wallet }));

/** Opens the account owned by a passkey: its public key, and its user id as the deploy salt. */
export const openPasskeyAccount = (passkeyHex: string, saltHex: string) =>
  request<{ address: string; created: boolean; hash?: string }>(
    "/accounts",
    post({ passkey: passkeyHex, salt: saltHex }),
  );

/** Where a passkey's account is, from its user id. */
export const findPasskeyAccount = (saltHex: string) =>
  request<{ address: string; exists: boolean; publicKey: string | null }>(
    `/accounts/passkey/${saltHex}`,
  );

export const getAccount = (address: string) => request<EldiaAccount>(`/account/${address}`);

/** What Swap moves between: `SwapAsset` from `@eldia/stellar`. */
export type Asset = SwapAsset;

/** Soroswap's price for selling `amount` base units of `from` for the other asset. */
/** Soroswap's price for `amount` of `from` in `to`, along the route the relayer pays for. */
export const getQuote = (
  from: Asset,
  amount: bigint,
  to: Asset = from === "usdc" ? "xlm" : "usdc",
) => request<{ amountOut: string }>(`/swap/quote?from=${from}&to=${to}&amount=${amount}`);

/** What the owner did to a card, from `card_policy`'s own events. */
export type CardChange = {
  /** The account the card is in: the main account or a pocket. */
  account?: string;
  id: string;
  ruleId: number;
  kind: "issued" | "frozen" | "unfrozen" | "limits" | "removed";
  txHash: string;
  ledger: number;
  at: string;
  limits?: { perTx: string; period: string; periodSecs: number; approvalAbove: string };
};

export const getActivity = (address: string) =>
  request<{ address: string; items: ActivityEntry[]; changes?: CardChange[] }>(
    `/account/${address}/activity`,
  );

export const getMerchants = () => request<{ merchants: Merchant[] }>("/merchants");

/** Opens (or resumes) a Didit session; the verdict arrives later through the webhook. */
export const startKyc = (address: string) =>
  request<{ sessionId: string; url: string }>(`/account/${address}/kyc`, post());

/** Testnet USDC from the API's faucet. */
export const requestFaucet = (address: string) =>
  request<{ hash: string; amount: string }>(`/account/${address}/faucet`, post());

/**
 * The full card: unmasked number, CVV, expiry. A second endpoint on purpose, so a screen that
 * lists cards never holds a number. Call it only when the holder asks to see it.
 */
export async function getCard(
  address: string,
  ruleId: number | undefined,
  pocket: string | undefined,
  /** The owner's key on this device: the API shows a full number only to a signature by it. */
  owner: SigningKey,
): Promise<Result<FullCard>> {
  const at = Date.now();
  const digest = cardViewDigest({ address, rule: ruleId ?? null, pocket: pocket ?? null, at });
  let signature: Uint8Array;
  try {
    signature = await owner.sign(digest);
  } catch {
    return {
      ok: false,
      code: "http",
      message: "The card stays hidden until you confirm it is you.",
    };
  }
  const q = new URLSearchParams();
  if (ruleId !== undefined) q.set("rule", String(ruleId));
  if (pocket) q.set("in", pocket);
  const query = q.toString();
  return request<FullCard>(`/account/${address}/card${query ? `?${query}` : ""}`, {
    headers: {
      "x-eldia-at": String(at),
      "x-eldia-key": toHex(owner.publicKey),
      "x-eldia-signature": toHex(signature),
    },
  });
}

export type ScheduleRun = {
  at: number;
  ok: boolean;
  txHash: string | null;
  /** A refusal's `CardError` name, or why it was not sent. */
  code: string | null;
};

/** A standing order: the API pays `amount` to `to` once a period, with a card made for it. */
export type Schedule = {
  id: string;
  address: string;
  account: string;
  ruleId: number;
  name: string;
  to: string;
  /** Base units. */
  amount: string;
  periodSecs: number;
  nextAt: number;
  status: "active" | "ended";
  createdAt: number;
  runs?: ScheduleRun[];
  /** How many payments went through, all of them. */
  paidCount?: number;
};

export const getSchedules = (address: string) =>
  request<{ address: string; schedules: Schedule[] }>(`/account/${address}/schedules`);

/** The owner's signature over a digest, in the three headers `ownerSigned` reads on the API. */
async function signedBy(owner: SigningKey, digestAt: (at: number) => Uint8Array) {
  const at = Date.now();
  const signature = await owner.sign(digestAt(at));
  return {
    "x-eldia-at": String(at),
    "x-eldia-key": toHex(owner.publicKey),
    "x-eldia-signature": toHex(signature),
  };
}

/**
 * Hands the API a card made for one standing order, with its key. The API checks the card's rule
 * says exactly this order before keeping it, and pays the first one at once.
 */
export async function startSchedule(
  address: string,
  o: {
    account: string;
    ruleId: number;
    seed: Uint8Array;
    to: string;
    amount: bigint;
    periodSecs: number;
    /** Unix ms of the first payment, for a day after today; left out, the first is paid now. */
    startsAt?: number;
  },
  owner: SigningKey,
): Promise<Result<{ schedule: Schedule; first: ScheduleRun | null }>> {
  let headers: Record<string, string>;
  try {
    headers = await signedBy(owner, (at) =>
      standingOrderDigest({
        action: "start",
        address,
        account: o.account,
        rule: o.ruleId,
        cardKey: toHex(keyFromSeed(o.seed).publicKey),
        to: o.to,
        amount: o.amount,
        periodSecs: o.periodSecs,
        ...(o.startsAt === undefined ? {} : { startsAt: o.startsAt }),
        at,
      }),
    );
  } catch {
    return { ok: false, code: "http", message: "Nothing was set up: you did not confirm it." };
  }
  const init = post({
    account: o.account,
    ruleId: o.ruleId,
    seed: toHex(o.seed),
    to: o.to,
    amount: o.amount.toString(),
    periodSecs: o.periodSecs,
    ...(o.startsAt === undefined ? {} : { startsAt: o.startsAt }),
  });
  return request(`/account/${address}/schedules`, {
    ...init,
    headers: { ...(init.headers as Record<string, string>), ...headers },
  });
}

export async function stopSchedule(
  address: string,
  id: string,
  owner: SigningKey,
): Promise<Result<{ schedule: Schedule }>> {
  let headers: Record<string, string>;
  try {
    headers = await signedBy(owner, (at) =>
      standingOrderDigest({ action: "stop", address, id, at }),
    );
  } catch {
    return { ok: false, code: "http", message: "It keeps paying: you did not confirm it." };
  }
  const init = post();
  return request(`/account/${address}/schedules/${id}/stop`, {
    ...init,
    headers: { ...(init.headers as Record<string, string>), ...headers },
  });
}

/** Opens the account's next pocket: an account of its own for one card, with the same owner key. */
export const openPocket = (address: string) =>
  request<{ address: string; hash: string }>(`/account/${address}/pockets`, post());

/** The ledger the network is on now. Card expiry is kept as a ledger sequence, not a time. */
/** Circle's CCTP, through the API: the fee, where a burn from here stands, receiving one. */
export const getCctpFee = (domain: number, amount: bigint) =>
  request<{ maxFee: string }>(`/cctp/fee?domain=${domain}&amount=${amount}`);

export type CctpOut = {
  attested: boolean;
  minted: boolean;
  mintTx: string | null;
  mintUrl: string | null;
};
export const getCctpOut = (domain: number, hash: string) =>
  request<CctpOut>(`/cctp/out/${domain}/${hash}`);

export type CctpIn =
  | { status: "pending" }
  | { status: "received"; hash: string; account: string; amount: string };
export const receiveCctp = (domain: number, hash: string) =>
  request<CctpIn>("/cctp/receive", post({ domain, hash }));

export const getConfig = () =>
  request<{ relayer: string; latestLedger: number; vapidPublicKey?: string }>("/config");

/** Something the owner was told about: a card paid, was refused, or asks for approval. */
export type Notice = {
  id: string;
  at: number;
  kind: "paid" | "refused" | "approval";
  ruleId: number;
  title: string;
  body: string;
  txHash: string | null;
};

export const getNotices = (address: string) =>
  request<{ address: string; notices: Notice[] }>(`/account/${address}/notices`);

export const savePush = (address: string, subscription: unknown) =>
  request<{ ok: true }>(`/account/${address}/push`, post(subscription));

export const dropPush = (address: string, endpoint: string) =>
  request<{ ok: true }>(`/account/${address}/push`, { ...post({ endpoint }), method: "DELETE" });

/** About five seconds a ledger on Stellar. Expiry is shown as a date from this, so roughly. */
export const LEDGERS_PER_DAY = 17_280;

export type Approval = {
  id: string;
  account: string;
  ruleId: number;
  to: string;
  amount: string;
  createdAt: number;
  status: "pending" | "sent" | "declined" | "failed";
  hash: string | null;
  reason: string | null;
  /** What the owner's key signs, hex. Only on the owner's list. */
  digest: string | null;
};

export const getApprovals = (address: string) =>
  request<{ approvals: Approval[] }>(`/account/${address}/approvals`);
export const getApproval = (id: string) => request<Approval>(`/approvals/${id}`);
export const declineApproval = (id: string) =>
  request<{ ok: true }>(`/approvals/${id}/decline`, post());

/** A key with the verifier that checks it, hex: an ed25519 key or a passkey. */
export type KeyHex = { verifier: string; publicKey: string };

/** The account's trusted contacts, as the chain has them. */
export type RecoverySetup = {
  ruleId: number;
  /** Their ed25519 public keys, hex. */
  guardians: string[];
  threshold: number;
  delaySecs: number;
  /** A move to a new key that was started and is waiting out the delay, or ready to finish. */
  pending: { newOwner: KeyHex; readyAt: number } | null;
};

/** A request for the trusted contacts to sign: starting a recovery, or finishing it. */
export type RecoveryRequest = {
  id: string;
  account: string;
  step: "start" | "finish";
  newOwner: KeyHex;
  threshold: number;
  guardians: string[];
  /** Public keys, hex, of the contacts who have signed. */
  signed: string[];
  status: "pending" | "sent" | "failed";
  hash: string | null;
  reason: string | null;
  createdAt: number;
  /** What a contact's key signs, hex. Null once the request is no longer waiting. */
  digest: string | null;
  /** The pockets that move with the account, each signed for on its own. Missing from an older API. */
  pockets?: { account: string; status: string; hash: string | null; digest: string | null }[];
};

/** Each of the account's pockets: whether the contacts' rule is on it, and a recovery waits there. */
export type RecoveryPocket = {
  address: string;
  covered: boolean;
  pending: boolean;
  /** The pocket's own contacts rule, if it has one. */
  ruleId: number | null;
};

export const getRecovery = (address: string) =>
  request<{ setup: RecoverySetup | null; requests: RecoveryRequest[]; pockets?: RecoveryPocket[] }>(
    `/account/${address}/recovery`,
  );

/** Asks the contacts to start, or finish, moving `account` to `newOwner`. A refusal from the chain
 *  comes back as its code (for instance `TooEarly`), not as an HTTP error. */
export async function askRecovery(
  account: string,
  step: "start" | "finish",
  newOwner: KeyHex,
): Promise<Result<{ id: string }>> {
  const r = await request<{ ok: boolean; id?: string; refused?: { code: string } }>(
    "/recoveries",
    post({ account, step, newOwner }),
  );
  if (!r.ok) return r;
  if (r.value.id) return { ok: true, value: { id: r.value.id } };
  return { ok: false, code: r.value.refused?.code ?? "refused", message: "refused" };
}

export const getRecoveryRequest = (id: string) => request<RecoveryRequest>(`/recoveries/${id}`);

export const signRecoveryRequest = (
  id: string,
  publicKey: string,
  signature: string,
  /** The same agreement for each pocket in the request. */
  pockets: { account: string; signature: string }[] = [],
) =>
  request<{
    ok: boolean;
    sent?: boolean;
    hash?: string;
    signed?: number;
    refused?: { code: string };
    pockets?: { account: string; sent: boolean; hash: string | null }[];
  }>(`/recoveries/${id}/sign`, post({ publicKey, signature, pockets }));

/** What a person's own Stellar wallet holds. `usdc`/`eurc` are null without a trustline. */
export type WalletHoldings = {
  address: string;
  exists: boolean;
  xlm: string;
  usdc: string | null;
  eurc: string | null;
};
export type WalletAsset = "usdc" | "eurc" | "xlm";

export const getWalletHoldings = (wallet: string) => request<WalletHoldings>(`/wallet/${wallet}`);

/** Test XLM for the wallet from friendbot, for its fees and reserve. */
export const fundWallet = (wallet: string) =>
  request<WalletHoldings>(`/wallet/${wallet}/fund`, post());

/** A transaction for the wallet itself to sign: test USDC bought with its XLM, or a move in. */
export const prepareWalletTx = (
  wallet: string,
  body:
    | { kind: "buy" }
    | { kind: "trust"; asset: "usdc" | "eurc" }
    | { kind: "deposit"; asset: WalletAsset; account: string; amount: string },
) => request<{ xdr: string }>(`/wallet/${wallet}/prepare`, post(body));

/** Sends what the wallet signed, once the API has checked it is one it builds. */
export const submitWalletTx = (xdr: string) =>
  request<{ ok: true; kind: "trust" | "buy" | "deposit"; hash: string }>(
    "/wallet/submit",
    post({ xdr }),
  );

// ---- paying a bank's QR code through Gaian ----------------------------------------------------

export type GaianStatus =
  | { available: false; reason: string }
  | {
      available: true;
      sandbox: boolean;
      rates: { country: string; name: string; currency: string; perUsdc: string }[];
    };
export type GaianMarket = {
  country: string;
  name: string;
  status: "APPROVED" | "PENDING" | "NOT_STARTED" | "REJECTED";
  ready: boolean;
  words: string;
};
export type GaianQr = {
  country: string;
  countryName: string;
  beneficiaryName: string | null;
  bankName: string | null;
  amount: string | null;
  currency: string | null;
  ready: boolean;
  words: string;
};
export type GaianQuote = {
  quoteId: string;
  country: string;
  countryName: string;
  beneficiaryName: string | null;
  bankName: string | null;
  fiatAmount: string;
  fiatCurrency: string;
  /** What the wallet pays, USDC base units. */
  units: string;
  feeUsd: string;
  expiresAt: number;
  wallet: string;
  /** What the wallet holds now, base units; null when it cannot hold USDC yet. */
  walletUsdc: string | null;
};
export type GaianOrder = {
  orderId: string;
  createdAt: number;
  countryName: string;
  beneficiaryName: string | null;
  fiatAmount: string;
  fiatCurrency: string;
  units: string;
  status: number;
  terminal: boolean;
  paid: boolean;
  sentence: string;
  hash: string | null;
};

export const getGaianStatus = () => request<GaianStatus>("/gaian");

// One owner signature covers every Gaian step for a few minutes, so a passkey is asked once.
const GAIAN_PROOF_MS = 4 * 60_000;
let gaianProof: { address: string; at: number; headers: Record<string, string> } | null = null;
async function gaianHeaders(address: string, owner: SigningKey) {
  if (
    !gaianProof ||
    gaianProof.address !== address ||
    Date.now() - gaianProof.at > GAIAN_PROOF_MS
  ) {
    gaianProof = {
      address,
      at: Date.now(),
      headers: await signedBy(owner, (at) => gaianDigest(address, at)),
    };
  }
  return gaianProof.headers;
}

async function gaianCall<T>(address: string, owner: SigningKey, path: string, body?: unknown) {
  const headers = { "content-type": "application/json", ...(await gaianHeaders(address, owner)) };
  return request<T>(
    `/account/${address}/gaian${path}`,
    body === undefined ? { headers } : { method: "POST", headers, body: JSON.stringify(body) },
  );
}

export const getGaianVerification = (address: string, owner: SigningKey) =>
  gaianCall<{ linked: boolean; markets: GaianMarket[] }>(address, owner, "");
export const gaianVerificationLink = (address: string, owner: SigningKey) =>
  gaianCall<{ url: string }>(address, owner, "/verify", {});
export const readGaianQr = (address: string, owner: SigningKey, qr: string) =>
  gaianCall<GaianQr>(address, owner, "/qr", { qr });
export const getGaianQuote = (
  address: string,
  owner: SigningKey,
  body: { qr: string; amount: string; wallet: string },
) => gaianCall<GaianQuote>(address, owner, "/quote", body);
export const placeGaianOrder = (address: string, owner: SigningKey, quoteId: string) =>
  gaianCall<{ orderId: string; xdr: string }>(address, owner, "/order", { quoteId });
export const payGaianOrder = (address: string, owner: SigningKey, orderId: string, xdr: string) =>
  gaianCall<GaianOrder>(address, owner, "/pay", { orderId, xdr });
export const getGaianOrders = (address: string, owner: SigningKey) =>
  gaianCall<GaianOrder[]>(address, owner, "/orders");
