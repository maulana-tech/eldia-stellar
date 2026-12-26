/**
 * Where the app is mounted. On Vercel it lives at `/app` under the landing's domain
 * (`NEXT_PUBLIC_BASE_PATH=/app`, which `next.config.ts` passes to `basePath`), so one domain holds
 * the marketing site and the app. Locally and in the tests it is unset and the app is at `/`.
 *
 * `next/link` and `router.push` add the base path themselves. Everything else that names a path
 * of ours has to add it here: a `next/image` or `<img>` src, the service worker, and every link we
 * hand to someone else (a card, a trusted contact, a payment request, a report), which is built
 * from `appOrigin()` rather than `window.location.origin`.
 */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** A file under `public/`, at the address it is actually served from. */
export const publicPath = (path: string) => `${BASE_PATH}${path}`;

/** The app's own address, for links that open it: the origin plus the base path. */
export const appOrigin = () =>
  typeof window === "undefined" ? "" : `${window.location.origin}${BASE_PATH}`;
