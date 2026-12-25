import type { ActivityItem } from "../../lib/eldia/activity";

/** Three kinds, from the account's side of a USDC transfer. */
function humanize(item: ActivityItem): { title: string; description: string } {
  switch (item.kind) {
    case "received":
      return { title: "Received", description: item.detail };
    case "sent":
      return { title: "Sent", description: item.detail };
    case "card-paid":
      return { title: "Card payment", description: item.detail };
    default:
      return { title: item.detail, description: "" };
  }
}

function ActivityIcon({ kind }: { kind: string }) {
  const common = {
    width: 17,
    height: 17,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };

  switch (kind) {
    case "received":
      return (
        // biome-ignore lint/a11y/noSvgWithoutTitle: decorative, aria-hidden comes from the spread
        <svg {...common}>
          <path d="M12 3v12" />
          <path d="m7 10 5 5 5-5" />
          <path d="M5 21h14" />
        </svg>
      );
    case "sent":
    case "card-paid":
      return (
        // biome-ignore lint/a11y/noSvgWithoutTitle: decorative, aria-hidden comes from the spread
        <svg {...common}>
          <path d="M12 21V9" />
          <path d="m7 14 5-5 5 5" />
          <path d="M5 3h14" />
        </svg>
      );
    default:
      return (
        // biome-ignore lint/a11y/noSvgWithoutTitle: decorative, aria-hidden comes from the spread
        <svg {...common}>
          <path d="M12 5v14M5 12h14" />
        </svg>
      );
  }
}

export function ActivityRow({
  item,
  first,
  divider = true,
}: {
  item: ActivityItem;
  first: boolean;
  divider?: boolean;
}) {
  const copy = humanize(item);
  const className = `flex items-center gap-[13px] py-3.5 ${first || !divider ? "" : "border-t border-line"}`;

  const body = (
    <>
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[8px] bg-pill text-pill-ink">
        <ActivityIcon kind={item.kind} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 text-[13.5px] font-semibold">{copy.title}</div>
          {item.when && <div className="shrink-0 text-xs font-medium text-muted">{item.when}</div>}
        </div>
        {copy.description && <div className="mt-0.5 text-xs text-muted">{copy.description}</div>}
      </div>
    </>
  );

  // On-chain rows carry `href`; fixture rows do not and stay plain divs. The anchor inherits colour
  // and carries no underline, so a row that links looks exactly like a row that does not.
  return item.href ? (
    <a
      href={item.href}
      target="_blank"
      rel="noreferrer"
      className={`${className} text-inherit no-underline`}
    >
      {body}
    </a>
  ) : (
    <div className={className}>{body}</div>
  );
}
