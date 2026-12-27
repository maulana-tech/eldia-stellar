"use client";
import { type ReactNode, useEffect, useState } from "react";
import { createPortal } from "react-dom";

/**
 * A sheet from the bottom on a phone, a centred dialog on a desktop: a window that wide has no
 * thumb to reach for the bottom edge, and a panel across the whole width reads as a phone screen
 * blown up. The same markup either way, so every sheet in the app gets this from here.
 */
export function BottomSheet({
  open,
  onClose,
  children,
  label,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  label?: string;
}) {
  const [mounted, setMounted] = useState(false);
  // Mount flag gates createPortal to client-only; SSR has no document.body.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setMounted(true), []);

  // Escape closes, the same as Dialog and Drawer. Without it the only way out
  // of this sheet is a mouse on the scrim.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!mounted) return null;

  return createPortal(
    <>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: presentational scrim; the keyboard path out is Escape, handled above */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: same */}
      <div
        data-testid="scrim"
        onClick={onClose}
        className={`fixed inset-0 z-50 bg-black/40 transition-opacity ${open ? "opacity-100" : "pointer-events-none opacity-0"}`}
      />
      <div
        data-testid="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={label}
        aria-hidden={!open}
        className={`fixed inset-x-0 bottom-0 z-[51] max-h-[90%] overflow-y-auto rounded-t-sheet border-t border-line bg-card px-5 pb-6 pt-2 transition-[transform,opacity] lg:inset-0 lg:m-auto lg:h-fit lg:max-h-[85vh] lg:w-[min(440px,calc(100vw-48px))] lg:rounded-card lg:border lg:p-6 ${open ? "translate-y-0 lg:opacity-100" : "pointer-events-none translate-y-full lg:translate-y-2 lg:opacity-0"}`}
      >
        <div className="mx-auto mb-4 mt-1.5 h-1 w-9 rounded-full bg-line-2 lg:hidden" />
        {children}
      </div>
    </>,
    document.body,
  );
}
