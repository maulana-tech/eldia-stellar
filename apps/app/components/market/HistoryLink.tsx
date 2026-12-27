"use client";
import Link from "next/link";

/**
 * The account's own history lives in one place, Portfolio: every swap, buy, sell, deposit and
 * withdrawal together. Trade, Swap and a pool point there instead of keeping a list of their own.
 */
export function HistoryLink({ className = "" }: { className?: string }) {
  return (
    <Link
      href="/portfolio"
      className={`shrink-0 text-[12.5px] font-medium text-muted hover:text-ink ${className}`}
    >
      Your history is in Portfolio <span aria-hidden>→</span>
    </Link>
  );
}
