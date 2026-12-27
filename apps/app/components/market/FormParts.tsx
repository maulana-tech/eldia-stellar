"use client";
import { type ReactNode, useState } from "react";

/**
 * The pieces of Swap's form, shared so Trade and the pools read as the same form: two tinted boxes
 * (`AssetBox`) with a button on the seam between them, the figure in 32px, the action under them,
 * then a line with the rate and Details, which opens the figures.
 */

/** The class of the figure typed into, or read, in a box. */
export const FIGURE =
  "w-full min-w-0 bg-transparent text-[32px] font-semibold leading-none tracking-[-.02em] tabular-nums text-ink outline-none placeholder:text-faint";

const FLIP = "M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3";
const PLUS = "M12 5v14M5 12h14";
const DOWN = "M12 5v14M6 13l6 6 6-6";

/**
 * Sits on the seam between the two boxes, so it reads as turning one into the other. With
 * `onClick` it turns the form round; without, it only says how the boxes relate (and, plus, or
 * becomes).
 */
export function Seam({
  onClick,
  label,
  icon = "flip",
  disabled,
}: {
  onClick?: () => void;
  label: string;
  icon?: "flip" | "plus" | "down";
  disabled?: boolean;
}) {
  const glyph = (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icon === "flip" ? FLIP : icon === "plus" ? PLUS : DOWN} />
    </svg>
  );
  const cls =
    "absolute left-1/2 top-1/2 grid h-10 w-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-[8px] border-4 border-bg bg-card text-ink";
  return (
    <div className="relative z-10 h-1.5">
      {onClick ? (
        <button
          type="button"
          onClick={onClick}
          disabled={disabled}
          aria-label={label}
          className={`${cls} transition-colors hover:bg-pill`}
        >
          {glyph}
        </button>
      ) : (
        <span role="img" aria-label={label} className={cls}>
          {glyph}
        </span>
      )}
    </div>
  );
}

/** The quick amounts in a box's footer, as Swap draws them. */
export function QuickAmounts({
  choices,
  onPick,
  disabled,
  active,
}: {
  choices: readonly (readonly [string, number])[];
  onPick: (share: number) => void;
  disabled?: boolean;
  /** The share now chosen, drawn pressed: Withdraw keeps one. */
  active?: number;
}) {
  return (
    <span className="flex gap-1">
      {choices.map(([label, share]) => (
        <button
          key={label}
          type="button"
          onClick={() => onPick(share)}
          disabled={disabled}
          aria-pressed={active === undefined ? undefined : active === share}
          className={`h-7 rounded-[8px] px-2 font-semibold transition-colors ${
            active === share ? "bg-ink text-white" : "text-ink hover:bg-card"
          }`}
        >
          {label}
        </button>
      ))}
    </span>
  );
}

/** The line under the action: the rate on the left, Details on the right, opening `children`. */
export function DetailsLine({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="mt-3 flex items-center justify-between gap-3 text-[12.5px] text-muted">
        <span className="min-w-0 truncate tabular-nums">{summary}</span>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((d) => !d)}
          className="flex shrink-0 items-center gap-1 font-medium text-ink"
        >
          Details
          <svg
            aria-hidden="true"
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`transition-transform ${open ? "rotate-180" : ""}`}
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      </div>
      {open ? (
        <div className="mt-2 rounded-card border border-line bg-card px-4 py-2">{children}</div>
      ) : null}
    </>
  );
}

/** Two choices over the form (Buy or Sell, Add or Withdraw), as a segmented control. */
export function FormTabs<T extends string>({
  value,
  options,
  onChange,
  label,
  disabled,
}: {
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (v: T) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <div
      className="mb-3 grid gap-1 rounded-[8px] border border-line bg-card p-1"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
      role="tablist"
      aria-label={label}
    >
      {options.map(([v, l]) => (
        <button
          key={v}
          type="button"
          role="tab"
          aria-selected={value === v}
          disabled={disabled}
          onClick={() => onChange(v)}
          className={`h-9 whitespace-nowrap rounded-[8px] font-semibold transition-colors ${
            options.length > 2 ? "px-0.5 text-[12px]" : "px-1 text-[14px]"
          } ${value === v ? "bg-ink text-white" : "text-muted hover:text-ink"}`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
