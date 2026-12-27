"use client";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect } from "react";
import { AuthGate } from "../../components/AuthGate";
import { DesktopShell } from "../../components/desktop/DesktopShell";
import { AccountFigures, asideFor, FlowAside } from "../../components/desktop/FlowAside";
import { AfterHeader } from "../../components/ui/AfterHeader";
import { useIsDesktop } from "../../hooks/useIsDesktop";
import {
  centeredOnDesktop,
  desktopTarget,
  desktopTitle,
  wideOnDesktop,
} from "../../lib/eldia/desktopRoutes";

/**
 * The flow screens. On a phone each is a full screen with its own back button. On desktop each sits
 * in the same shell as Overview, sidebar and top bar included. Add money and Activity are drawers on
 * Overview there, so those two URLs are sent to the drawer; every other route renders in place.
 */
/**
 * Which routes render here and which redirect is `lib/eldia/desktopRoutes.ts`, so the decision
 * can be tested as a function rather than by rendering this layout once per path.
 */
export default function FlowLayout({ children }: { children: ReactNode }) {
  const isDesktop = useIsDesktop();
  const pathname = usePathname();
  const router = useRouter();

  // One call, so a caller cannot consult one list and forget the other.
  const target = desktopTarget(pathname);
  const aside = asideFor(pathname);

  useEffect(() => {
    if (!isDesktop || target === null) return;
    router.replace(target);
  }, [isDesktop, target, router]);

  return (
    <AuthGate>
      <DesktopShell title={desktopTitle(pathname)}>
        {/*
          `flex flex-col` so a screen inside can fill this column with `flex-1` instead of restating
          the padding set here. `min-h-dvh` with `border-box` makes this content box exactly
          `100dvh - 92px` on a phone (`pt-[52px]` plus `pb-10`), so a `flex-1` child fills it.

          On desktop the screen sits in the shell's column under the top bar, at a width a form or a
          form reads well at (460px, a swap card's width), with the account beside it taking the rest of
          the row: the form is one short column, what it changes is the wider one. The column is
          only as tall as its content there, so a button pinned with `mt-auto` follows the form
          instead of sinking to the bottom of the window.
        */}
        <div
          className={`lg:flex lg:items-start lg:gap-6 ${centeredOnDesktop(pathname) ? "lg:justify-center" : ""}`}
        >
          <div
            className={`relative flex min-h-dvh w-full flex-col bg-bg px-5 pb-10 pt-[52px] lg:min-h-0 lg:px-0 lg:pb-0 lg:pt-2 ${
              wideOnDesktop(pathname)
                ? "lg:max-w-none"
                : centeredOnDesktop(pathname)
                  ? "lg:w-[600px] lg:max-w-[600px] lg:shrink-0 lg:pt-6"
                  : "lg:w-[460px] lg:max-w-[460px] lg:shrink-0"
            }`}
          >
            <AfterHeader.Provider
              value={isDesktop && centeredOnDesktop(pathname) ? <AccountFigures /> : null}
            >
              {isDesktop && target !== null ? null : children}
            </AfterHeader.Provider>
          </div>
          {/* Beside a form, what it will change: the account's figures and its cards or payments.
              Mounted on desktop only, so a phone never renders or fetches it. */}
          {isDesktop && aside ? (
            <aside className="sticky top-6 mt-[60px] min-w-0 flex-1">
              <FlowAside kind={aside} />
            </aside>
          ) : null}
        </div>
      </DesktopShell>
    </AuthGate>
  );
}
