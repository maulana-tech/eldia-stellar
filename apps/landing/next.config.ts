import type { NextConfig } from "next";

/**
 * On Vercel one domain holds both sites: this one at `/`, and the cardholder app (`apps/app`, its
 * own Vercel project, built with `basePath: "/app"`) at `/app`. Every `/app/...` request is passed
 * on to that project's address, `APP_ZONE_URL`, so the browser never leaves this domain: the app's
 * passkeys and the links it hands out all belong to it. Unset (locally), nothing is passed on and
 * the app runs on its own port.
 *
 * The rewrites run before this site's own files (`beforeFiles`). Next 16 prefetches a page in
 * segments, and Vercel first turns such a request into a path like `/app/recover.segments/...`
 * that only the app holds: as an ordinary rewrite it came too late, and every prefetch of an app
 * page got this site's 404.
 */
const appZone = process.env.APP_ZONE_URL?.replace(/\/$/, "");

const nextConfig: NextConfig = {
  rewrites: () =>
    Promise.resolve({
      beforeFiles: appZone
        ? [
            { source: "/app", destination: `${appZone}/app` },
            { source: "/app/:path*", destination: `${appZone}/app/:path*` },
          ]
        : [],
      afterFiles: [],
      fallback: [],
    }),
};

export default nextConfig;
