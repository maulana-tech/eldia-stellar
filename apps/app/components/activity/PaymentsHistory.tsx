"use client";
import { useState } from "react";
import { useTransactions } from "../../hooks/useTransactions";
import { Segmented } from "../ui";
import { ActivityList } from "./ActivityList";

const TABS = ["All", "Cards", "Account"] as const;
type Tab = (typeof TABS)[number];
/** Tab to the ActivityItem.group it filters to (All is the UI-only sentinel). Same three the phone's
 *  Transactions page uses. */
const TAB_CAT: Record<Tab, "card" | "account" | null> = {
  All: null,
  Cards: "card",
  Account: "account",
};
const EMPTY_COPY: Record<Tab, { title: string; description: string }> = {
  All: {
    title: "No transactions yet",
    description: "Add money and everything that follows will show here.",
  },
  Cards: {
    title: "No card payments yet",
    description: "What your cards pay will show here, with the card that paid.",
  },
  Account: {
    title: "Nothing in or out yet",
    description: "Money you add and send will show here.",
  },
};

/**
 * The account's payments: what its cards paid, and money in and out. On desktop this is
 * Portfolio's Payments tab (it was a drawer on Home); the phone's Transactions page is the same feed.
 */
export function PaymentsHistory() {
  const { loading, items } = useTransactions();
  const [tab, setTab] = useState<Tab>("All");
  const cat = TAB_CAT[tab];
  const shown = cat === null ? items : items.filter((a) => a.group === cat);
  const empty = EMPTY_COPY[tab];
  return (
    <div className="px-4 py-3">
      <Segmented options={TABS} value={tab} onChange={setTab} label="Filter" variant="period" />
      <div className="mt-2">
        <ActivityList
          items={shown}
          loading={loading}
          divider={false}
          emptyTitle={empty.title}
          emptyDescription={empty.description}
        />
      </div>
    </div>
  );
}
