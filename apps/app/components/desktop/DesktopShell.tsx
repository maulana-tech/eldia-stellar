"use client";
import { type ReactNode, Suspense } from "react";
import { useIsDesktop } from "../../hooks/useIsDesktop";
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
 */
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
  return (
    <div className="lg:flex">
      <Suspense fallback={null}>
        <DesktopSidebar search={isDesktop ? <CardSearch /> : undefined} />
      </Suspense>
      <div className={`min-w-0 flex-1 ${columnClassName} lg:px-0 lg:pb-0 lg:pt-0`}>
        <DesktopTopBar
          current={title}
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
