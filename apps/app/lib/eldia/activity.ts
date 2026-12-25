/**
 * One row in the activity list.
 *
 * Built by `useTransactions` from the USDC transfers `apps/api` reads off Stellar. `group` is what
 * the Transactions filter and the desktop drawer sort on; `cat` is always `"you"` and stays only
 * because `ActivityList` still renders the distinction.
 */
export interface ActivityItem {
  id: number;
  cat: "you" | "auto";
  kind: string;
  detail: string;
  when: string;
  /** Epoch ms. `when` is the rendered relative string; this is what date grouping sorts and splits
   *  on, because "3h ago" cannot tell you which day it was. */
  at?: number;
  flag?: boolean;
  /** Block explorer link for a row that came off a chain. */
  href?: string;
  /** Paid by one of the account's cards, or moved by the owner. For the transactions filter. */
  group?: "card" | "account";
}
