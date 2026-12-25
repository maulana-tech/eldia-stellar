"use client";
import { useState } from "react";
import { useTransactions } from "../../hooks/useTransactions";
import { ActivityList } from "../activity/ActivityList";
import { Segmented } from "../ui";
import { Drawer } from "../ui/Drawer";

const TABS = ["All", "Cards", "Account"] as const;
type Tab = (typeof TABS)[number];
/** Tab → the ActivityItem.group it filters to (All is the UI-only sentinel). Same three the mobile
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

/** Desktop activity drawer: the mobile Transactions page in a drawer. */
export function ActivityDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { loading, items } = useTransactions();
  const [tab, setTab] = useState<Tab>("All");
  const cat = TAB_CAT[tab];
  const shown = cat === null ? items : items.filter((a) => a.group === cat);
  const empty = EMPTY_COPY[tab];
  return (
    <Drawer open={open} onClose={onClose} label="Activity">
      <div className="flex items-center justify-between border-b border-line px-[22px] pb-3.5 pt-5">
        <span className="text-[17px] font-semibold">Activity</span>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="grid h-[34px] w-[34px] place-items-center rounded-[8px] bg-pill text-ink-2"
        >
          <svg
            aria-hidden="true"
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
      <div className="flex-1 overflow-auto px-[22px] py-5">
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
    </Drawer>
  );
}
