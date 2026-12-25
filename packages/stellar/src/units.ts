/**
 * USDC on Stellar has 7 decimals. Amounts are bigints in base units everywhere, and decimal
 * strings on the wire: `Number()` loses precision long before a balance gets large.
 */
export const USDC_DECIMALS = 7;
export const USDC_UNIT = 10_000_000n;

/** "12.50" from base units, truncated to `places`, never rounded up. */
export function formatUsdc(units: bigint, places = 2): string {
  const negative = units < 0n;
  const abs = negative ? -units : units;
  const whole = abs / USDC_UNIT;
  const frac = (abs % USDC_UNIT).toString().padStart(USDC_DECIMALS, "0").slice(0, places);
  const text = places > 0 ? `${whole}.${frac}` : `${whole}`;
  return negative ? `-${text}` : text;
}

/** Base units from what a person typed. Returns null for anything that is not a plain amount,
 *  including more than 7 decimals, so a caller can say so instead of guessing. */
export function parseUsdc(text: string): bigint | null {
  const t = text.trim();
  if (!/^\d+(\.\d*)?$|^\.\d+$/.test(t)) return null;
  const [whole = "0", frac = ""] = t.split(".");
  if (frac.length > USDC_DECIMALS) return null;
  return BigInt(whole || "0") * USDC_UNIT + BigInt(frac.padEnd(USDC_DECIMALS, "0") || "0");
}

/** A Stellar account (G...) or contract (C...) address. Checks the shape, not the checksum. */
export const isStellarAddress = (s: unknown): s is string =>
  typeof s === "string" && /^[GC][A-Z2-7]{55}$/.test(s);
