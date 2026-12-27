/* eslint-disable @next/next/no-img-element -- a tiny static icon that must paint the moment it
   appears; next/image defers it, and mishandles a local SVG. */
import type { AssetCode } from "@eldia/stellar";
import { publicPath } from "../../lib/basePath";

/** The assets an Eldia account holds: USDC, and any asset it can swap to (`SWAP_NAME`). */
export type TokenSym = AssetCode;

/**
 * Each token's own mark, as its issuer publishes it: AQUA from aqua.network's stellar.toml, USTRY
 * from the testnet issuer's own (sand.etherfuse.com). GOLD's issuer names no home domain, so it has
 * no published mark and is lettered rather than given someone else's.
 */
const FILE: Partial<Record<TokenSym, string>> = {
  USDC: "/tokens/usdc.svg",
  XLM: "/tokens/xlm.svg",
  EURC: "/tokens/eurc.svg",
  AQUA: "/tokens/aqua.png",
  USTRY: "/tokens/ustry.png",
};

/** Circular token logo. `object-cover` keeps non-circular source art inside the round badge. */
export function CoinBadge({
  token = "USDC",
  size = 40,
  className = "",
}: {
  token?: TokenSym;
  size?: number;
  className?: string;
}) {
  const file = FILE[token];
  if (!file) {
    return (
      <span
        role="img"
        aria-label={token}
        style={{ width: size, height: size, fontSize: Math.max(8, Math.round(size * 0.3)) }}
        className={`inline-flex shrink-0 items-center justify-center rounded-full border border-line bg-pill font-semibold tracking-tight text-ink ${className}`}
      >
        {token.slice(0, token.length > 4 ? 2 : 1)}
      </span>
    );
  }
  return (
    // biome-ignore lint/performance/noImgElement: static asset that must paint the moment the step appears; next/image defers it
    <img
      src={publicPath(file)}
      alt={token}
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={`shrink-0 rounded-full object-cover ${className}`}
    />
  );
}
