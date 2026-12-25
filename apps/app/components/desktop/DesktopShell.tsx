"use client";
import { type ReactNode, Suspense, useEffect, useState } from "react";
import { useIsDesktop } from "../../hooks/useIsDesktop";
import { useT } from "../../providers/LanguageProvider";
import { DesktopSidebar, DesktopTopBar, TopChip } from "../ui";
import { AccountMenu } from "./AccountMenu";
import { AlertsMenu } from "./AlertsMenu";
import { CardSearch } from "./CardSearch";

/**
 * Every signed-in page on desktop: the sidebar of places, then a column with the top bar (a
 * breadcrumb, and who you are) across its full width, and the page under it. The tabs (Overview,
 * Cards, Account) and the flow screens (Send, Swap, Trusted contacts…) both sit in it, so
 * opening a screen from the sidebar never drops the sidebar.
 *
 * Below `lg` the sidebar and top bar are hidden by CSS and the column is the whole screen, so phones
 * render exactly what they did. The sidebar reads `?panel=`, hence the Suspense boundary, which
 * keeps the static prerender. AccountMenu and the card search mount only once a desktop viewport is
 * confirmed, so their hooks never run on a phone.
 *
 * The sidebar folds to icons from the top bar's first button, and this device remembers it under
 * `eldia.sidebar.v1`. Read after mount, so the server's HTML is always the open sidebar.
 */
const SIDEBAR_KEY = "eldia.sidebar.v1";
export function DesktopShell({
  title,
  columnClassName = "",
  children,
}: {
  title: string;
  /** The column's own spacing, which differs between the tab pages and the flow screens on a phone. */
  columnClassName?: string;
  children: ReactNode;
}) {
  const isDesktop = useIsDesktop();
  const t = useT();
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() =>
      setCollapsed(localStorage.getItem(SIDEBAR_KEY) === "collapsed"),
    );
    return () => cancelAnimationFrame(frame);
  }, []);
  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    localStorage.setItem(SIDEBAR_KEY, next ? "collapsed" : "open");
  };
  return (
    <div className="lg:flex">
      <Suspense fallback={null}>
        <DesktopSidebar search={isDesktop ? <CardSearch /> : undefined} collapsed={collapsed} />
      </Suspense>
      <div className={`min-w-0 flex-1 ${columnClassName} lg:px-0 lg:pb-0 lg:pt-0`}>
        <DesktopTopBar
          current={t(title)}
          leading={<SidebarToggle collapsed={collapsed} onToggle={toggle} />}
          chips={<TopChip>testnet</TopChip>}
          account={
            isDesktop ? (
              <>
                <AlertsMenu />
                <AccountMenu />
              </>
            ) : undefined
          }
        />
        {/* Centred at a dashboard's width, so a wide window adds margin on both sides rather than
            stretching every row and leaving a form alone on the left. */}
        <div className="lg:mx-auto lg:w-full lg:max-w-[1440px] lg:px-6 lg:pb-16 lg:pt-6">
          {children}
        </div>
      </div>
    </div>
  );
}

/** Folds the sidebar to icons, or opens it again. */
function SidebarToggle({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const t = useT();
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={t(collapsed ? "Open the sidebar" : "Close the sidebar")}
      aria-expanded={!collapsed}
      className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px] text-ink-2 transition-colors hover:bg-pill"
    >
      <svg
        aria-hidden="true"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M9 4v16" />
        <path d={collapsed ? "M13 10l2 2-2 2" : "M15 10l-2 2 2 2"} />
      </svg>
    </button>
  );
}
