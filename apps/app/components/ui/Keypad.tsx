"use client";
import { useEffect, useId } from "react";
import { TextMorph } from "torph/react";
import { useIsDesktop } from "../../hooks/useIsDesktop";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0"] as const;
const QUICK = [
  ["10%", 0.1],
  ["50%", 0.5],
  ["Max", 1],
] as const;
/** USDC and XLM both have seven decimals; a longer fraction is not an amount the chain can hold. */
const DECIMALS = 7;

/**
 * What a typed string becomes as an amount: digits and one point, a comma read as the point, no
 * leading zeros, at most seven decimals. An emptied field is "0", the value the pad starts from.
 */
export function cleanAmount(raw: string): string {
  const s = raw.replace(/,/g, ".").replace(/[^0-9.]/g, "");
  const dot = s.indexOf(".");
  let whole = dot === -1 ? s : s.slice(0, dot);
  const fraction =
    dot === -1
      ? undefined
      : s
          .slice(dot + 1)
          .replace(/\./g, "")
          .slice(0, DECIMALS);
  whole = whole.replace(/^0+(?=\d)/, "");
  if (fraction === undefined) return whole === "" ? "0" : whole;
  return `${whole === "" ? "0" : whole}.${fraction}`;
}

/**
 * Groups the integer part for display, leaving the value itself untouched.
 *
 * The keypad's state is the raw string the user typed, and it has to stay that way: it is parsed
 * into an on-chain amount, and separators in it would have to be stripped again everywhere
 * downstream. So grouping happens here, at the last possible moment, on the way to the screen.
 *
 * The fraction is passed through verbatim rather than reformatted, because a value being typed
 * passes through states a formatter would destroy: "12." would lose its point and "1.50" its
 * trailing zero, and both would fight the keystroke that produced them.
 */
function grouped(value: string): string {
  const [whole = "", fraction] = value.split(".");
  const withSeparators = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return fraction === undefined ? withSeparators : `${withSeparators}.${fraction}`;
}

/** True while the caret is somewhere a keystroke already belongs to. */
function typingElsewhere(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || target.isContentEditable;
}

export function Keypad({
  value,
  onChange,
  symbol,
  onQuick,
  invalid = false,
  hint,
  unit,
}: {
  value: string;
  onChange: (next: string) => void;
  symbol: string;
  /** 10%, 50% and Max of something. Left out where there is nothing to take a share of. */
  onQuick?: (pct: number) => void;
  invalid?: boolean;
  hint?: string;
  /** The asset, shown inside the desktop field: "USDC", "XLM". */
  unit?: string;
}) {
  const isDesktop = useIsDesktop();
  const press = (k: string) => {
    if (k === ".") {
      if (!value.includes(".")) onChange(`${value}.`);
      return;
    }
    onChange(value === "0" ? k : value + k);
  };
  const back = () => onChange(value.length > 1 ? value.slice(0, -1) : "0");
  const display = grouped(value);

  /**
   * The physical keyboard, which this had no answer to at all.
   *
   * The pad is buttons, not an `<input>`, so a laptop user typing "250" got nothing: the digits
   * went to the page and vanished. The on-screen pad is right for a phone and is not a reason to
   * refuse a keyboard when there is one.
   *
   * Bound to the window rather than to a focused element, because nothing here is focusable by
   * default and asking someone to click the number first would be a stranger interaction than the
   * one being fixed. The guard is what keeps that safe: a keystroke aimed at a real input, or
   * carrying a modifier (so browser shortcuts still work), is left alone.
   */
  useEffect(() => {
    // On desktop the amount is a real field, which takes the keyboard itself.
    if (isDesktop) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (typingElsewhere(event.target)) return;

      if (event.key === "Backspace") {
        event.preventDefault();
        back();
        return;
      }
      if (/^[0-9]$/.test(event.key) || event.key === "." || event.key === ",") {
        event.preventDefault();
        // A comma is the decimal separator on most of the world's keyboards, and the numeric
        // keypad emits whichever the layout says. Both mean the same thing here.
        press(event.key === "," ? "." : event.key);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  if (isDesktop) {
    return (
      <AmountField
        value={value}
        onChange={onChange}
        onQuick={onQuick}
        invalid={invalid}
        hint={hint}
        unit={unit}
      />
    );
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex flex-1 flex-col justify-center">
        {/*
          The size steps down as the figure grows, rather than the figure running off the screen.

          A quick-select used to produce twenty characters at 18 decimals and this was a fixed 60px,
          so the number simply left the viewport on the right. `quickAmount` stops that at the
          source, but somebody can still type a long figure, and a keypad whose display can overflow
          is a keypad that can hide what it is about to send.
        */}
        <div
          className={`text-center font-semibold leading-none tracking-[-.03em] [font-variant-numeric:tabular-nums] ${
            display.length > 15
              ? "text-[30px]"
              : display.length > 11
                ? "text-[40px]"
                : display.length > 8
                  ? "text-[50px]"
                  : "text-[60px]"
          } ${invalid ? "text-neg" : ""}`}
        >
          <span>{symbol}</span>
          {/* `cursorIndex` at the end of the string is what makes this read as typing: torph
              matches digits by place value, so without it appending a digit re-shuffles every
              column and "12" -> "125" animates as three numbers changing instead of one arriving. */}
          {/* The testid sits on the wrapper: TextMorph owns its own element and does not forward
              arbitrary props onto it. */}
          <span data-testid="keypad-value">
            <TextMorph as="span" numbers cursorIndex={display.length} className="inline-block">
              {display}
            </TextMorph>
          </span>
          <span
            className={`ml-[3px] inline-block w-[2px] animate-pulse align-[-7px] ${
              display.length > 15 ? "h-[26px]" : display.length > 11 ? "h-[34px]" : "h-[50px]"
            } ${invalid ? "bg-neg" : "bg-ink"}`}
          />
        </div>
        {hint !== undefined && (
          <div className="mt-3 h-5 text-center text-[13.5px] font-medium text-neg">
            {invalid ? hint : ""}
          </div>
        )}
      </div>
      {onQuick ? (
        <div className="mb-2 flex gap-2.5">
          {QUICK.map(([label, pct]) => (
            <button
              type="button"
              key={label}
              onClick={() => onQuick(pct)}
              className="h-[52px] flex-1 rounded-[8px] bg-pill text-[15px] font-semibold text-ink"
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}
      <div className="mb-3.5 grid grid-cols-3 gap-0.5">
        {KEYS.map((k) => (
          <button
            type="button"
            key={k}
            onClick={() => press(k)}
            className="h-14 rounded-[8px] text-2xl font-medium text-ink active:bg-pill"
          >
            {k}
          </button>
        ))}
        <button
          type="button"
          aria-label="Backspace"
          onClick={back}
          className="grid h-14 place-items-center rounded-[8px] active:bg-pill"
        >
          <svg
            aria-hidden="true"
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M20 6H9l-6 6 6 6h11a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1z" />
            <path d="M15 10l-4 4M11 10l4 4" />
          </svg>
        </button>
      </div>
    </div>
  );
}

/**
 * The amount on desktop: a field typed into like any other on the web, rather than the phone's
 * 60px figure over a pad of buttons a mouse has no use for. Same value, same `onChange`, so the
 * screens around it do not know which one they got.
 */
function AmountField({
  value,
  onChange,
  onQuick,
  invalid,
  hint,
  unit,
}: {
  value: string;
  onChange: (next: string) => void;
  onQuick?: (pct: number) => void;
  invalid: boolean;
  hint?: string;
  unit?: string;
}) {
  const id = useId();
  return (
    <div className="my-5">
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[13px] font-medium text-ink">
          Amount
        </label>
        {hint ? (
          <span className={`text-[12.5px] ${invalid ? "text-neg" : "text-muted"}`}>{hint}</span>
        ) : null}
      </div>
      <div
        className={`flex h-14 items-center gap-3 rounded-[8px] border bg-card px-4 focus-within:border-ink ${
          invalid ? "border-neg" : "border-line-2"
        }`}
      >
        <input
          id={id}
          // A pasted or typed figure is cleaned on the way in, so the value stays one the chain
          // can hold. An untouched "0" shows as the placeholder rather than as a digit to delete.
          value={value === "0" ? "" : value}
          onChange={(e) => onChange(cleanAmount(e.target.value))}
          placeholder="0.00"
          inputMode="decimal"
          autoComplete="off"
          // biome-ignore lint/a11y/noAutofocus: the amount is the one thing this screen asks for.
          autoFocus
          className={`min-w-0 flex-1 bg-transparent text-[22px] font-semibold tabular-nums outline-none placeholder:text-faint ${
            invalid ? "text-neg" : "text-ink"
          }`}
        />
        {unit ? <span className="text-[14px] font-semibold text-muted">{unit}</span> : null}
      </div>
      {onQuick ? (
        <div className="mt-2.5 flex gap-2">
          {QUICK.map(([label, pct]) => (
            <button
              type="button"
              key={label}
              onClick={() => onQuick(pct)}
              className="h-8 rounded-[8px] border border-line-2 bg-card px-3 text-[12.5px] font-semibold text-ink transition-colors hover:bg-pill"
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
