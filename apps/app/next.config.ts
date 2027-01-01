import type { NextConfig } from "next";

/**
 * No other site may frame these pages: a page in someone else's frame can be made to take a
 * click its owner never meant, and an account whose key is in this browser signs without a
 * prompt. The type and referrer headers are the usual two. No Permissions-Policy: the identity
 * check runs in Didit's frame and needs the camera.
 */
const SECURITY_HEADERS = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
];

const nextConfig: NextConfig = {
  // `/app` on Vercel, under the landing's domain; unset locally. See lib/basePath.ts.
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || undefined,
  allowedDevOrigins: [
    "tendentiously-impalpable-dede.ngrok-free.dev",
    "tapeless-overbill-upcountry.ngrok-free.dev",
  ],
  // The shared Stellar package ships TypeScript source, not a build.
  transpilePackages: ["@eldia/stellar"],
  turbopack: {},
  // Convert was renamed Swap; a saved link to the old page still lands on it.
  redirects: () => Promise.resolve([{ source: "/convert", destination: "/swap", permanent: true }]),
  headers: () => Promise.resolve([{ source: "/:path*", headers: SECURITY_HEADERS }]),
};

export default nextConfig;
