"use client";
import { type ReactNode, useCallback, useEffect, useId, useRef, useState } from "react";

/**
 * A tile's label as a dark badge flush with its left edge: the badge's outline curves out into the
 * edge above and below, so it reads as part of the tile rather than a chip placed on it. The shape
 * is measured from the label, so a longer one stretches it. Desktop only: on a phone the label is
 * plain text and the shape is not drawn.
 */
export function FlushBadge({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [dims, setDims] = useState({ w: 170, h: 28 });
  const id = useId().replace(/:/g, "");

  const measure = useCallback(() => {
    const el = ref.current;
    if (el && el.offsetWidth > 0 && el.offsetHeight > 0) {
      setDims({ w: el.offsetWidth, h: el.offsetHeight });
    }
  }, []);
  useEffect(() => {
    measure();
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    if (ro && ref.current) ro.observe(ref.current);
    return () => ro?.disconnect();
  }, [measure]);

  const flare = 16;
  const total = dims.h + flare * 2;
  const r = dims.h / 2;
  const end = Math.max(flare + 4, dims.w - r);
  const d = [
    "M 0 0",
    `Q 0 ${flare} ${flare} ${flare}`,
    `L ${end} ${flare}`,
    `A ${r} ${r} 0 0 1 ${end} ${flare + dims.h}`,
    `L ${flare} ${flare + dims.h}`,
    `Q 0 ${flare + dims.h} 0 ${total}`,
    "Z",
  ].join(" ");

  return (
    <span ref={ref} className={`relative z-[1] inline-flex items-center ${className}`}>
      <svg
        className="flush-badge-shape hidden lg:block"
        viewBox={`0 0 ${dims.w} ${total}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`fb-${id}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#24262b" />
            <stop offset="55%" stopColor="#111316" />
            <stop offset="100%" stopColor="#1c1e22" />
          </linearGradient>
        </defs>
        <path d={d} fill={`url(#fb-${id})`} />
      </svg>
      {children}
    </span>
  );
}
