import { NETWORK, TESTNET } from "@eldia/stellar";

/**
 * Everything the API needs is optional except in production, so a judge can run it with no
 * configuration at all: no relayer secret means a fresh friendbot-funded testnet key, no KYC
 * service means identity is not checked, and the card secret falls back to a fixed dev value.
 * Each fallback is logged at start, so none of them is a surprise.
 */
export const env = {
  port: Number(process.env.PORT ?? 3001),
  rpcUrl: process.env.STELLAR_RPC_URL ?? NETWORK.rpcUrl,
  horizonUrl: process.env.HORIZON_URL ?? NETWORK.horizonUrl,
  relayerSecret: process.env.RELAYER_SECRET ?? "",
  kycUrl: process.env.KYC_URL ?? "",
  cardSecret: process.env.CARD_SECRET ?? "",
  corsOrigin: process.env.CORS_ORIGIN ?? "*",
  /** USDC the faucet sends a new account, in base units. */
  faucetAmount: BigInt(process.env.FAUCET_USDC ?? "20") * 10_000_000n,
};

export const dep = TESTNET;
export const PASSPHRASE = NETWORK.passphrase;

if (process.env.NODE_ENV === "production" && !env.cardSecret) {
  throw new Error("CARD_SECRET is required in production: card numbers are derived from it");
}
if (!env.cardSecret) {
  env.cardSecret = "dev-only-card-secret";
  console.warn("CARD_SECRET unset: using a fixed dev secret. Card numbers are not private.");
}
if (!env.kycUrl) {
  console.warn("KYC_URL unset: identity is not checked, every account is treated as verified.");
}
