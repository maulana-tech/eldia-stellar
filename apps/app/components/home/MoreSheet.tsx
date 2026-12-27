"use client";
import type { ReactNode } from "react";
import { BottomSheet } from "../ui";

/**
 * What the `···` pill opens: the things a cardholder can do that have nowhere else to sit on Home.
 */

function Row({
  icon,
  title,
  description,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-[13px] rounded-[8px] px-3 py-3 text-left transition-colors hover:bg-pill"
    >
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[8px] bg-pill text-ink-2">
        {icon}
      </span>
      <span className="min-w-0 grow">
        <span className="block text-[14px] font-semibold">{title}</span>
        <span className="mt-0.5 block text-[12.5px] text-muted">{description}</span>
      </span>
      <svg
        aria-hidden="true"
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        className="shrink-0 text-faint"
      >
        <path d="M9 6l6 6-6 6" />
      </svg>
    </button>
  );
}

const icon = (d: string) => (
  <svg
    aria-hidden="true"
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d={d} />
  </svg>
);

export function MoreSheet({
  open,
  onClose,
  onNavigate,
}: {
  open: boolean;
  onClose: () => void;
  onNavigate: (href: string) => void;
}) {
  const go = (href: string) => {
    onClose();
    onNavigate(href);
  };

  return (
    <BottomSheet open={open} onClose={onClose} label="More">
      <div className="px-3 pb-2 pt-1">
        <Row
          icon={icon("M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01")}
          title="All transactions"
          description="Money in, money out, and what each card paid"
          onClick={() => go("/transactions")}
        />
        <Row
          icon={icon(
            "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM20 14v.01M14 20h.01M20 20h.01",
          )}
          title="Get paid"
          description="Show a code with the amount, and see it arrive"
          onClick={() => go("/request")}
        />
        <Row
          icon={icon(
            "M8 2v4M16 2v4M3 9h18M5 4h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM12 13v3l2 1",
          )}
          title="Scheduled payments"
          description="The same amount to one person, every week or month"
          onClick={() => go("/scheduled")}
        />
        <Row
          icon={icon("M4 19h16M7 15l4-4 3 3 5-6")}
          title="Trade"
          description="Buy or sell XLM, EURC, AQUA and more, priced in dollars"
          onClick={() => go("/trade")}
        />
        <Row
          icon={icon("M7 4v16M7 4 3 8M7 4l4 4M17 20V4M17 20l-4-4M17 20l4-4")}
          title="Swap"
          description="Swap USDC, XLM, EURC and more at Soroswap's price"
          onClick={() => go("/swap")}
        />
        <Row
          icon={icon("M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z")}
          title="Pools"
          description="Add to a Soroswap pool, whose fees stay with its shares"
          onClick={() => go("/pools")}
        />
        <Row
          icon={icon("M12 3v9l7 4M21 12a9 9 0 1 1-9-9")}
          title="Portfolio"
          description="What the account holds in dollars, and its whole history"
          onClick={() => go("/portfolio")}
        />
        <Row
          icon={icon("M12 3v12M7 10l5 5 5-5M5 21h14")}
          title="Fund"
          description="Bring USDC to Stellar from another chain, or add it another way"
          onClick={() => go("/fund")}
        />
        <Row
          icon={icon("M4 12h16M14 6l6 6-6 6M10 6 4 12l6 6")}
          title="Other chains"
          description="USDC to and from Ethereum, Base and Arc, through Circle"
          onClick={() => go("/chains")}
        />
        <Row
          icon={icon("M3 10l9-6 9 6M5 10v8M19 10v8M9 10v8M15 10v8M3 20h18")}
          title="Cash out"
          description="USDC to a bank account, through an anchor"
          onClick={() => go("/withdraw")}
        />
        <Row
          icon={icon("M3 7h18v12H3zM3 11h18M7 15h4")}
          title="Cards given to you"
          description="Pay with a card someone shared with this device"
          onClick={() => go("/hold")}
        />
        <Row
          icon={icon(
            "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8",
          )}
          title="Trusted contacts"
          description="Who can help you get back in if you lose this device"
          onClick={() => go("/contacts")}
        />
        <Row
          icon={icon("M8 7V4h8v3M5 7h14v11H5zM9 12h.01M15 12h.01M9 16h6")}
          title="Agents"
          description="What every agent card spent, per service and per day"
          onClick={() => go("/agents")}
        />
        <Row
          icon={icon("M14 3H6v18h12V7zM14 3v4h4M9 13h6M9 17h6")}
          title="Share a report"
          description="A read-only link to the cards and payments, and a CSV"
          onClick={() => go("/reports")}
        />
        <Row
          icon={icon("M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6")}
          title="Get test USDC"
          description="Testnet only, from the faucet"
          onClick={() => go("/deposit")}
        />
      </div>
    </BottomSheet>
  );
}
