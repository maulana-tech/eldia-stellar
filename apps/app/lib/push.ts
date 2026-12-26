import { BASE_PATH } from "./basePath";
import { dropPush, getConfig, savePush } from "./eldia/api";

/**
 * Web push for this browser: the service worker, the browser's permission, and a subscription
 * the API keeps for this account. Each step can be missing (an old browser, a refused permission,
 * an API without keys), and each returns why rather than throwing.
 */

export const pushSupported = () =>
  typeof window !== "undefined" &&
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;

/** VAPID keys arrive base64url; the browser wants the raw bytes. */
export function keyBytes(base64url: string): Uint8Array {
  const pad = "=".repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function registration() {
  return (
    (await navigator.serviceWorker.getRegistration(`${BASE_PATH}/`)) ??
    (await navigator.serviceWorker.register(`${BASE_PATH}/sw.js`, { scope: `${BASE_PATH}/` }))
  );
}

export async function pushIsOn(): Promise<boolean> {
  if (!pushSupported() || Notification.permission !== "granted") return false;
  const reg = await navigator.serviceWorker.getRegistration(`${BASE_PATH}/`);
  return Boolean(await reg?.pushManager.getSubscription());
}

export async function turnOnPush(address: string): Promise<string | null> {
  if (!pushSupported()) return "This browser cannot show notifications.";
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return "Notifications are blocked for this site.";
  const cfg = await getConfig();
  const key = cfg.ok ? cfg.value.vapidPublicKey : undefined;
  if (!key) return "The server is not set up to send notifications.";
  try {
    const reg = await registration();
    const sub =
      (await reg.pushManager.getSubscription()) ??
      (await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes(key) as BufferSource,
      }));
    const saved = await savePush(address, sub.toJSON());
    return saved.ok ? null : saved.message;
  } catch {
    return "This browser could not subscribe to notifications.";
  }
}

export async function turnOffPush(address: string): Promise<void> {
  if (!pushSupported()) return;
  const reg = await navigator.serviceWorker.getRegistration(`${BASE_PATH}/`);
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await dropPush(address, sub.endpoint);
  await sub.unsubscribe();
}
