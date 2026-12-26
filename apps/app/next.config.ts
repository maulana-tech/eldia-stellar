import type { NextConfig } from "next";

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
};

export default nextConfig;
