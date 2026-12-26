/* eslint-disable @next/next/no-img-element -- a tiny static icon that must paint the moment it
   appears; next/image defers it, and mishandles a local SVG. */
import { publicPath } from "../../lib/basePath";

/** The assets an Eldia account holds: USDC, and XLM or EURC after a swap. */
export type TokenSym = "USDC" | "XLM" | "EURC";

const FILE: Record<TokenSym, string> = {
  USDC: "/tokens/usdc.svg",
  XLM: "/tokens/xlm.svg",
  EURC: "/tokens/eurc.svg",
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
  return (
    // biome-ignore lint/performance/noImgElement: static asset that must paint the moment the step appears; next/image defers it
    <img
      src={publicPath(FILE[token])}
      alt={token}
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={`shrink-0 rounded-full object-cover ${className}`}
    />
  );
}
