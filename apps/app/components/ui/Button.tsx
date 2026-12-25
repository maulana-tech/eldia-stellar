import type { ButtonHTMLAttributes } from "react";

type Variant = "ink" | "outline";
/**
 * `lg` is the phone button: full-bleed, 56px, thumb-sized. `md` is the desktop one.
 *
 * Not a preference. Measured at 1440px across seventeen finance sites, no desktop control renders
 * anywhere near the width this app was giving them: Repay came out 481×56 and Spend 252×56, for
 * labels of five letters. A pill that wide stops reading as a button and starts reading as a banner
 * you cannot click. `sm` is a dashboard header's row of actions. `lg` steps down to `md`'s height at
 * desktop width, so a form's main button is a web button there and a thumb-sized one on a phone. `lg` stays the default so every existing call site keeps the size it had.
 */
type Size = "sm" | "md" | "lg";

const base =
  "flex items-center justify-center gap-2 rounded-[8px] font-semibold transition-colors disabled:pointer-events-none disabled:opacity-40";
const sizes: Record<Size, string> = {
  sm: "h-9 px-4 text-[13px]",
  md: "h-11 px-5 text-[14px]",
  lg: "h-14 px-6 text-base lg:h-11 lg:text-[14px]",
};
const variants: Record<Variant, string> = {
  ink: "bg-ink text-white hover:bg-ink-2",
  outline: "border border-line-2 bg-card text-ink hover:bg-pill",
};

export function Button({
  variant = "ink",
  size = "lg",
  block = true,
  className = "",
  ...props
}: {
  variant?: Variant;
  size?: Size;
  /** Stretch to the container. True by default, because the phone screen is the common case. */
  block?: boolean;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={`${base} ${sizes[size]} ${block ? "w-full" : "w-auto"} ${variants[variant]} ${className}`}
      {...props}
    />
  );
}
