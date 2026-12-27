"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { publicPath } from "../../lib/basePath";
import { LANDING_URL } from "../../lib/landingUrl";
import { useT } from "../../providers/LanguageProvider";

/**
 * The desktop navigation: a white column the full height of the window with a hairline on its
 * right, the name in a header of its own, a card search, the places grouped under small capital
 * headings with the current one on a grey ground, and the network at the foot.
 *
 * There is no Activity entry: the account's whole history, payments and markets, is on
 * Portfolio, Lana's choice, and `/transactions` sends a desktop visitor there.
 *
 * It lists places, with two exceptions Lana chose: Swap and Other chains, which move USDC into
 * another form and each have a page of its own. Markets (Trade, Swap, Pools, Portfolio, Fund) is a group
 * of its own, Lana's choice: four places, as Shield Swap lists them. Add money,
 * Send and New card are buttons on the page they belong to; repeating them here put the same
 * command on screen two or three times. Get paid and
 * Report are places: a shop keeps the first open on the counter, and the second is a page to read.
 *
 * It can be folded to a rail of icons (`collapsed`, toggled from the top bar and kept by
 * `DesktopShell`): the labels stay for screen readers and as a tooltip, the search and the foot go.
 *
 * Mobile never renders this; it keeps its bottom navigation.
 */

type Item = {
  href: string;
  label: string;
  icon: ReactNode;
  match: (path: string, panel: string | null) => boolean;
};

const icon = (d: string) => (
  <svg
    aria-hidden
    viewBox="0 0 24 24"
    className="size-4 shrink-0"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.7}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d={d} />
  </svg>
);

export const GROUPS: { heading: string; items: Item[] }[] = [
  {
    heading: "Money",
    items: [
      {
        href: "/home",
        label: "Overview",
        icon: icon("M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"),
        match: (p) => p === "/home",
      },
      {
        href: "/scheduled",
        label: "Scheduled",
        icon: icon(
          "M8 2v4M16 2v4M3 9h18M5 4h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM12 13v3l2 1",
        ),
        match: (p) => p === "/scheduled",
      },
      {
        href: "/chains",
        label: "Other chains",
        icon: icon("M4 12h16M14 6l6 6-6 6M10 6l-6 6 6 6"),
        match: (p) => p === "/chains",
      },
    ],
  },
  {
    heading: "Markets",
    items: [
      {
        href: "/trade",
        label: "Trade",
        icon: icon("M4 19h16M7 15l4-4 3 3 5-6"),
        match: (p) => p === "/trade",
      },
      {
        href: "/swap",
        label: "Swap",
        icon: icon("M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3"),
        match: (p) => p === "/swap",
      },
      {
        href: "/pools",
        label: "Pools",
        icon: icon("M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z"),
        match: (p) => p === "/pools" || p.startsWith("/pools/"),
      },
      {
        href: "/portfolio",
        label: "Portfolio",
        icon: icon("M12 3v9l7 4M21 12a9 9 0 1 1-9-9"),
        match: (p) => p === "/portfolio",
      },
      {
        href: "/fund",
        label: "Fund",
        icon: icon("M12 3v12M7 10l5 5 5-5M5 21h14"),
        match: (p) => p === "/fund",
      },
    ],
  },
  {
    heading: "Cards",
    items: [
      {
        href: "/cards",
        label: "Cards",
        icon: icon("M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18"),
        match: (p) => p === "/cards" || p.startsWith("/cards/"),
      },
      {
        href: "/agents",
        label: "Agents",
        icon: icon("M8 7V4h8v3M5 7h14v11H5zM9 12h.01M15 12h.01M9 16h6"),
        match: (p) => p === "/agents",
      },
      {
        href: "/agents/map",
        label: "Agent map",
        icon: icon(
          "M6 3v6M18 3v6M6 9a3 3 0 0 0 3 3h6a3 3 0 0 0 3-3M12 12v4M9 19a3 3 0 1 0 6 0 3 3 0 0 0-6 0",
        ),
        match: (p) => p === "/agents/map",
      },
    ],
  },
  {
    heading: "Business",
    items: [
      {
        href: "/request",
        label: "Get paid",
        icon: icon(
          "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM20 14v.01M14 20h.01M20 20h.01",
        ),
        match: (p) => p === "/request",
      },
      {
        href: "/reports",
        label: "Report",
        icon: icon("M14 3H6v18h12V7zM14 3v4h4M9 13h6M9 17h6"),
        match: (p) => p === "/reports",
      },
    ],
  },
  {
    heading: "Security",
    items: [
      {
        href: "/contacts",
        label: "Trusted contacts",
        icon: icon(
          "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8",
        ),
        match: (p) => p === "/contacts",
      },
    ],
  },
  {
    heading: "Account",
    items: [
      {
        href: "/settings",
        label: "Settings",
        icon: icon(
          "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1",
        ),
        match: (p) => p === "/settings",
      },
    ],
  },
];

export function DesktopSidebar({
  search,
  collapsed = false,
}: {
  search?: ReactNode;
  /** Icons only, in a narrow rail. */
  collapsed?: boolean;
}) {
  const path = usePathname();
  const panel = useSearchParams().get("panel");
  const t = useT();
  return (
    <aside
      className={`hidden shrink-0 transition-[width] duration-200 lg:block ${collapsed ? "w-16" : "w-64"}`}
    >
      <div className="sticky top-0 flex h-svh flex-col overflow-hidden border-r border-line bg-card">
        {/* The logo opens the landing page; Overview in the list is the way home. */}
        <a
          href={LANDING_URL}
          className="flex h-14 shrink-0 items-center justify-center gap-2 border-b border-line px-4"
        >
          <Image
            src={publicPath("/brand/eldia-mark.svg")}
            alt=""
            aria-hidden
            width={22}
            height={22}
            unoptimized
            priority
            className="h-[22px] w-[22px]"
          />
          <span
            className={`text-[16px] font-bold tracking-[-0.02em] ${collapsed ? "sr-only" : ""}`}
          >
            Eldia
          </span>
        </a>
        {search && !collapsed ? <div className="p-3">{search}</div> : <div className="h-3" />}
        <nav
          aria-label="Primary"
          className={`flex-1 space-y-4 overflow-y-auto pb-3 ${collapsed ? "px-2" : "px-3"}`}
        >
          {GROUPS.map((g) => (
            <div key={g.heading}>
              {collapsed ? (
                <p className="sr-only">{t(g.heading)}</p>
              ) : (
                <p className="px-2.5 pb-1 text-[11px] font-medium uppercase tracking-[0.06em] text-muted">
                  {t(g.heading)}
                </p>
              )}
              <ul>
                {g.items.map((item) => {
                  const active = item.match(path, panel);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        title={collapsed ? t(item.label) : undefined}
                        className={`flex h-9 items-center gap-2.5 rounded-[8px] text-[14px] transition-colors ${
                          collapsed ? "justify-center px-0" : "px-2.5"
                        } ${
                          active
                            ? "bg-pill font-medium text-ink"
                            : "text-muted hover:bg-surface-2 hover:text-ink"
                        }`}
                      >
                        {item.icon}
                        <span className={collapsed ? "sr-only" : ""}>{t(item.label)}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        <dl
          className={`space-y-1.5 border-t border-line p-4 text-[11px] text-muted ${collapsed ? "hidden" : ""}`}
        >
          <div className="flex justify-between gap-3">
            <dt>network</dt>
            <dd className="text-ink">Stellar testnet</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt>money</dt>
            <dd className="text-warn">test USDC</dd>
          </div>
        </dl>
      </div>
    </aside>
  );
}

/**
 * The bar across the top of the column: where you are as a breadcrumb on the left, small facts
 * and who you are on the right. A hairline under it, the full width of the column.
 */
export function DesktopTopBar({
  current,
  account,
  chips,
  leading,
}: {
  current: string;
  account?: ReactNode;
  chips?: ReactNode;
  /** Before the breadcrumb: the button that folds the sidebar. */
  leading?: ReactNode;
}) {
  return (
    <header className="hidden min-h-12 items-center justify-between gap-2 border-b border-line bg-card px-4 py-2 lg:flex">
      <div className="flex min-w-0 items-center gap-3">
        {leading}
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-[14px]">
          <span className="text-muted">Eldia</span>
          {current ? (
            <>
              <span aria-hidden className="text-muted">
                /
              </span>
              <span className="truncate font-medium">{current}</span>
            </>
          ) : null}
        </nav>
      </div>
      <div className="flex items-center gap-1.5">
        {chips}
        {account}
      </div>
    </header>
  );
}

/** A small outlined fact in the top bar. */
export function TopChip({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-[26px] items-center rounded-[6px] border border-line bg-card px-2 text-[11px] text-muted">
      {children}
    </span>
  );
}

/**
 * A titled block on a dashboard: a title, a line saying what it holds, an optional action on the
 * right, then the content under a hairline.
 */
export function Panel({
  eyebrow,
  sub,
  action,
  children,
  className = "",
}: {
  /** The panel's title. */
  eyebrow: string;
  sub?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`min-w-0 overflow-hidden rounded-[var(--radius-card)] border border-line bg-card ${className}`}
    >
      <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
        <div className="min-w-0">
          <h2 className="text-[14px] font-semibold">{eyebrow}</h2>
          {sub ? <p className="mt-0.5 text-[12px] text-muted">{sub}</p> : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      {children}
    </section>
  );
}

/** A panel's action: a quiet text link with an arrow, or the same as a button. */
export function PanelAction({
  href,
  onClick,
  children,
}: {
  href?: string;
  onClick?: () => void;
  children: ReactNode;
}) {
  const cls =
    "inline-flex items-center gap-1 text-[12px] text-muted transition-colors hover:text-ink";
  const body = (
    <>
      {children}
      <span aria-hidden>→</span>
    </>
  );
  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {body}
    </button>
  );
}

/** A section heading between dashboard blocks: a title, a line under it, a link on the right. */
export function SectionHead({
  title,
  sub,
  href,
  link,
  className = "",
}: {
  title: string;
  sub?: string;
  href?: string;
  link?: string;
  className?: string;
}) {
  return (
    <div className={`flex items-end justify-between gap-4 ${className}`}>
      <div className="min-w-0">
        <h2 className="text-[18px] font-semibold">{title}</h2>
        {sub ? <p className="text-[14px] text-muted">{sub}</p> : null}
      </div>
      {href && link ? (
        <Link href={href} className="shrink-0 text-[14px] text-muted hover:text-ink">
          {link} <span aria-hidden>→</span>
        </Link>
      ) : null}
    </div>
  );
}
