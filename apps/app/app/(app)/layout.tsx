"use client";
import { usePathname } from "next/navigation";
import { type ReactNode, type TouchEvent, useRef, useState } from "react";
import { AuthGate } from "../../components/AuthGate";
import { DesktopShell } from "../../components/desktop/DesktopShell";
import { BottomNav, TopBlur } from "../../components/ui";
import { useIsDesktop } from "../../hooks/useIsDesktop";
import { useNav } from "../../hooks/useNav";
import { desktopTitle } from "../../lib/eldia/desktopRoutes";

const SHELL_ROUTES = ["/home", "/cards", "/account"] as const;
type ShellRoute = (typeof SHELL_ROUTES)[number];
type SwipeStart = { x: number; y: number };

export default function AppLayout({ children }: { children: ReactNode }) {
  const nav = useNav();
  const isDesktop = useIsDesktop();
  const pathname = usePathname();
  const swipeStart = useRef<SwipeStart | null>(null);
  const [enterDirection, setEnterDirection] = useState<"next" | "prev">("next");
  const routeIndex = SHELL_ROUTES.indexOf(pathname as ShellRoute);

  const onTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    if (isDesktop || routeIndex === -1 || event.touches.length !== 1) return;
    const touch = event.touches[0];
    if (!touch) return;
    swipeStart.current = { x: touch.clientX, y: touch.clientY };
  };

  const onTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const start = swipeStart.current;
    swipeStart.current = null;
    if (isDesktop || routeIndex === -1 || !start) return;
    const touch = event.changedTouches[0];
    if (!touch) return;

    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    const mostlyHorizontal = Math.abs(dx) > Math.abs(dy) * 1.35;
    const committed = Math.abs(dx) >= 68 && mostlyHorizontal;
    if (!committed) return;

    const nextIndex = dx < 0 ? routeIndex + 1 : routeIndex - 1;
    const nextRoute = SHELL_ROUTES[nextIndex];
    if (!nextRoute) return;

    setEnterDirection(dx < 0 ? "next" : "prev");
    nav.forward(nextRoute);
  };

  return (
    <AuthGate>
      <div
        className="relative min-h-dvh"
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        onTouchCancel={() => {
          swipeStart.current = null;
        }}
      >
        {/* Mobile-only strip under the status bar */}
        <div className="lg:hidden">
          <TopBlur />
        </div>

        <DesktopShell title={desktopTitle(pathname)} columnClassName="px-5 pb-[120px] pt-14">
          <div
            key={pathname}
            className={`mx-auto w-full max-w-[1200px] lg:max-w-none ${
              isDesktop ? "" : `page-enter ${enterDirection === "prev" ? "page-enter-prev" : ""}`
            }`}
          >
            {children}
          </div>
        </DesktopShell>

        {/* Mobile-only bottom nav */}
        <div className="lg:hidden">
          <BottomNav />
        </div>
      </div>
    </AuthGate>
  );
}
