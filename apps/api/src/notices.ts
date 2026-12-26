import { formatUsdc, MERCHANTS } from "@eldia/stellar";
import { scValToNative, type xdr } from "@stellar/stellar-sdk";
import webpush from "web-push";
import { kept } from "./kept";

/**
 * What the owner hears about without opening the app: a card paid, a card was refused, a payment
 * waits for approval. Kept in SQLite (`kept.ts`) with the push subscriptions, so a restart keeps
 * both; nothing on chain depends on them. Each one can also go out as a web push to every device that asked for it.
 *
 * A refusal is only ever seen here. It is decided in simulation and never broadcast, so there is
 * no event for it on chain; the relayer is the one place that knows a card tried and was stopped.
 *
 * The words are drafts for Lana to pick, kept in this one file.
 */

export type Notice = {
  id: string;
  account: string;
  at: number;
  kind: "paid" | "refused" | "approval";
  ruleId: number;
  title: string;
  body: string;
  txHash: string | null;
};

const KEEP = 50;
const notices = new Map<string, Notice[]>();
const subscriptions = new Map<string, webpush.PushSubscription[]>();
for (const [a, l] of kept.all<[string, Notice[]]>("notices")) notices.set(a, l);
for (const [a, l] of kept.all<[string, webpush.PushSubscription[]]>("push"))
  subscriptions.set(a, l);
const keepNotices = (a: string) => kept.put("notices", a, [a, notices.get(a) ?? []]);
const keepPush = (a: string) => kept.put("push", a, [a, subscriptions.get(a) ?? []]);

/** Why a card was stopped, short enough for a notification line. */
const WHY: Record<string, string> = {
  PeriodLimitExceeded: "its limit is used up",
  PerTxLimitExceeded: "it is more than the card pays at once",
  DestinationNotAllowed: "the card cannot pay there",
  Frozen: "the card is frozen",
  ApprovalRequired: "it needs your approval",
  PastValidUntil: "the card has expired",
  NotAllowed: "the card can only make payments",
  "#10": "there is not enough money for it",
};

const nameOf = (address: string | null) =>
  address === null
    ? "someone"
    : (MERCHANTS.find((m) => m.address === address)?.name ??
      `${address.slice(0, 4)}…${address.slice(-4)}`);

export function paidText(card: string, amount: bigint, to: string | null) {
  return { title: `${card} paid`, body: `${formatUsdc(amount)} USDC to ${nameOf(to)}.` };
}

export function refusedText(card: string, code: string, amount: bigint | null, to: string | null) {
  const what = amount === null ? "A payment" : `${formatUsdc(amount)} USDC`;
  return {
    title: `${card} was refused`,
    body: `${what} to ${nameOf(to)}: ${WHY[code] ?? code}.`,
  };
}

export function approvalText(card: string, amount: bigint, to: string) {
  return {
    title: `${card} asks for approval`,
    body: `${formatUsdc(amount)} USDC to ${nameOf(to)}. Open Eldia to approve or decline.`,
  };
}

/**
 * The rule an auth entry was signed under: the first of `context_rule_ids` in its signature. Null
 * for anything that is not a smart account's signed entry.
 */
export function signedRule(entry: xdr.SorobanAuthorizationEntry): number | null {
  try {
    const c = entry.credentials;
    const signature =
      c.type === "sorobanCredentialsAddress"
        ? c.address.signature
        : c.type === "sorobanCredentialsAddressV2"
          ? c.addressV2.signature
          : null;
    if (!signature) return null;
    const sig = scValToNative(signature) as {
      context_rule_ids?: number[];
    };
    const id = sig?.context_rule_ids?.[0];
    return typeof id === "number" ? id : null;
  } catch {
    return null;
  }
}

// VAPID: a pair from the environment, or one made now. A made pair is fine for a dev server; a
// restart makes a new one and devices that subscribed have to again.
const vapid =
  process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY
    ? { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY }
    : webpush.generateVAPIDKeys();
if (!process.env.VAPID_PUBLIC_KEY) {
  console.warn("VAPID keys unset: web push uses a pair made at start, so it resets on restart.");
}
webpush.setVapidDetails("mailto:noreply@eldia.invalid", vapid.publicKey, vapid.privateKey);
export const vapidPublicKey = vapid.publicKey;

type Sender = (sub: webpush.PushSubscription, payload: string) => Promise<unknown>;
let send: Sender = (sub, payload) => webpush.sendNotification(sub, payload, { TTL: 3600 });
/** Tests swap the sender, so a push is checked without a push service. */
export const setSender = (s: Sender) => {
  send = s;
};

export function notify(n: Omit<Notice, "id" | "at">): Notice {
  const notice = { ...n, id: crypto.randomUUID(), at: Date.now() };
  const list = notices.get(n.account) ?? [];
  list.unshift(notice);
  notices.set(n.account, list.slice(0, KEEP));
  keepNotices(n.account);
  const payload = JSON.stringify({ title: notice.title, body: notice.body, url: "/home" });
  for (const sub of subscriptions.get(n.account) ?? []) {
    send(sub, payload).catch((e: { statusCode?: number }) => {
      // Gone: the browser dropped the subscription. Forget it.
      if (e?.statusCode === 404 || e?.statusCode === 410) unsubscribe(n.account, sub.endpoint);
    });
  }
  return notice;
}

export const noticesFor = (account: string) => notices.get(account) ?? [];

export function subscribe(account: string, sub: unknown): void {
  const s = sub as webpush.PushSubscription;
  if (typeof s?.endpoint !== "string" || !s.endpoint.startsWith("https://")) {
    throw new Error("a push subscription has an https endpoint");
  }
  if (typeof s.keys?.p256dh !== "string" || typeof s.keys?.auth !== "string") {
    throw new Error("a push subscription has its keys");
  }
  const list = (subscriptions.get(account) ?? []).filter((x) => x.endpoint !== s.endpoint);
  subscriptions.set(account, [...list, s].slice(-5));
  keepPush(account);
}

export function unsubscribe(account: string, endpoint: string): void {
  subscriptions.set(
    account,
    (subscriptions.get(account) ?? []).filter((x) => x.endpoint !== endpoint),
  );
  keepPush(account);
}

export const subscribedAccounts = () =>
  [...subscriptions.entries()].filter(([, l]) => l.length > 0).map(([a]) => a);
