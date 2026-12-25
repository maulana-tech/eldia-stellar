"use client";
import { useEffect, useState } from "react";
import { ActivityList } from "../../../components/activity/ActivityList";
import { SlidingTabs, SubHeader, TabPanel } from "../../../components/ui";
import { useTransactions } from "../../../hooks/useTransactions";

/** Every USDC movement on this account in the last seven days, newest first. */
const FILTERS = [
  { key: "all", label: "All" },
  { key: "card", label: "Cards" },
  { key: "account", label: "Account" },
] as const;

type FilterKey = (typeof FILTERS)[number]["key"];

const EMPTY_COPY: Record<FilterKey, { title: string; description: string }> = {
  all: {
    title: "No transactions yet",
    description: "Add money and everything that follows will show here.",
  },
  card: {
    title: "No card payments yet",
    description: "What your cards pay will show here, with the card that paid.",
  },
  account: {
    title: "Nothing in or out yet",
    description: "Money you add and send will show here.",
  },
};

export default function TransactionsPage() {
  const { loading, items } = useTransactions();
  const [filter, setFilter] = useState<FilterKey>("all");
  // Read after mount, never during render: deciding "Today" while rendering bakes the server's
  // clock into the HTML and makes the first client paint disagree with it.
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    // Through a frame rather than synchronously: setting state inside an effect body cascades a
    // render, and the lint rule that catches it is right.
    const frame = requestAnimationFrame(() => setNow(Date.now()));
    return () => cancelAnimationFrame(frame);
  }, []);

  const shown = filter === "all" ? items : items.filter((item) => item.group === filter);
  const empty = EMPTY_COPY[filter];

  return (
    <div className="pb-8">
      <div className="stagger">
        <SubHeader title="Transactions" />
        <SlidingTabs
          options={FILTERS}
          value={filter}
          onChange={setFilter}
          label="Filter transactions"
          className="mb-3.5"
        />
        {/* The full history is the one place day headings earn their space: it is long, and "3h ago"
            stops being useful the moment the list runs past yesterday. The three-row previews on
            Home stay ungrouped. */}
        {/* Keyed on the filter so the panel remounts and cross-fades. Without the key the rows
            swap in place and the change reads as the list glitching rather than as a new list. */}
        <TabPanel key={filter}>
          <ActivityList
            items={shown}
            loading={loading}
            grouped
            now={now}
            pageSize={12}
            emptyTitle={empty.title}
            emptyDescription={empty.description}
          />
        </TabPanel>
      </div>
    </div>
  );
}
