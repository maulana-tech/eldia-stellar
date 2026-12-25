"use client";
import { type ReactNode, useEffect, useRef } from "react";

/**
 * Small anchored menu for the desktop account avatar. Inline (not portaled), it is tiny and lives
 * inside the topbar's `relative` wrapper. Outside-click checks the menu's PARENT (the caller's
 * `.relative` wrapper that also holds the trigger), mirroring the mockup's `!closest('.acctwrap')`
 * so clicking the avatar toggles rather than double-fires. z-40: below the topbar, as in the mockup.
 */
export function Dropdown({
  open,
  onClose,
  label,
  role = "menu",
  width = "w-[300px]",
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  /** `dialog` for content that is not a list of actions, such as the alerts. */
  role?: "menu" | "dialog";
  width?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const wrap = ref.current?.parentElement;
      if (wrap && !wrap.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  const className = `absolute right-0 top-[calc(100%+10px)] z-40 ${width} rounded-card border border-line bg-card p-1.5 transition-[opacity,transform] duration-150 ${
    open ? "opacity-100" : "pointer-events-none -translate-y-1.5 opacity-0"
  }`;
  // Two literal roles rather than one from a variable, so the label is checked against each.
  return role === "dialog" ? (
    <div ref={ref} role="dialog" aria-label={label} aria-hidden={!open} className={className}>
      {children}
    </div>
  ) : (
    <div ref={ref} role="menu" aria-label={label} aria-hidden={!open} className={className}>
      {children}
    </div>
  );
}
