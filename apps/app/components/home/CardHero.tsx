"use client";
import { otherHoldings } from "../../lib/eldia/amount";
import type { EldiaAccount } from "../../lib/eldia/api";
import { CountUp } from "../ui";

/**
 * Home's headline figure: the account's USDC balance, read off the token contract by `apps/api`.
 *
 * USDC is the unit and the dollar at once, so there is no currency toggle: a second figure would
 * be the same number twice.
 *
 * Unread is a dash, never a zero. `0.00 USDC` is a claim about somebody's money that nothing here
 * would actually know.
 */
export function CardHero({ account }: { account: EldiaAccount | null }) {
  return (
    <div className="py-[26px]">
      <div className="text-[15px] font-medium text-muted">Balance</div>
      {account === null ? (
        <div className="mt-2 text-[clamp(26px,8vw,34px)] font-semibold leading-tight tracking-[-.02em]">
          —
        </div>
      ) : (
        <CountUp
          value={Number(account.balance.usdc)}
          format={(n) =>
            `${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDC`
          }
          className="mt-2 block whitespace-nowrap text-[clamp(32px,12vw,54px)] font-semibold leading-none tracking-[-.02em] [font-variant-numeric:tabular-nums]"
        />
      )}
      {otherHoldings(account) ? (
        <div className="mt-2 text-[13px] text-muted tabular-nums">
          {otherHoldings(account)?.replace(/^And/, "and")}
        </div>
      ) : null}
    </div>
  );
}
