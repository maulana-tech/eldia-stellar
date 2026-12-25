import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: [
    "tendentiously-impalpable-dede.ngrok-free.dev",
    "tapeless-overbill-upcountry.ngrok-free.dev",
  ],
  // The shared Stellar package ships TypeScript source, not a build.
  transpilePackages: ["@eldia/stellar"],
  turbopack: {},
};

export default nextConfig;
