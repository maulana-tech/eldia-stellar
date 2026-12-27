import type { AssetCode } from "@eldia/stellar";
import type { ReactNode } from "react";
import { CoinBadge } from "./CoinBadge";

/**
 * A tinted box around one amount: its label, the figure typed into it, the asset on the right, and a
 * line under it. Swap uses two of them; Get paid one for the amount and the same shape for its note.
 */
export function AssetBox({
  label,
  token,
  side,
  children,
  footer,
}: {
  label: string;
  /** Something else beside the figure, in the badge's place: a chain to choose, say. */
  side?: ReactNode;
  /** The asset beside the figure. Omitted for a box that holds no amount, such as a note. */
  token?: AssetCode;
  children: ReactNode;
  /** The line under the figure, across the whole box. */
  footer?: ReactNode;
}) {
  return (
    <section
      aria-label={label}
      className="rounded-card border border-line bg-pill px-5 pb-4 pt-3.5 focus-within:border-line-2"
    >
      <div className="mb-2.5 text-[12.5px] font-medium text-muted">{label}</div>
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">{children}</div>
        {side ? (
          <div className="shrink-0">{side}</div>
        ) : token ? (
          <span className="flex h-10 shrink-0 items-center gap-2 rounded-[8px] border border-line bg-card pl-2 pr-3 text-[14px] font-semibold text-ink">
            <CoinBadge token={token} size={22} />
            {token}
          </span>
        ) : null}
      </div>
      {footer ? <div className="mt-3">{footer}</div> : null}
    </section>
  );
}
