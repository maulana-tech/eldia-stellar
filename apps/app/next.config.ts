import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: [
    "tendentiously-impalpable-dede.ngrok-free.dev",
    "tapeless-overbill-upcountry.ngrok-free.dev",
  ],
  // The shared Stellar package ships TypeScript source, not a build.
  transpilePackages: ["@eldia/stellar"],
  turbopack: {},
  // Convert was renamed Swap; a saved link to the old page still lands on it.
  async redirects() {
    return [{ source: "/convert", destination: "/swap", permanent: true }];
  },
};

export default nextConfig;
