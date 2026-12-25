/**
 * Two small readings for a dashboard row: a ring with a percentage in it, and a thin bar. Both take
 * a share from 0 to 1 and colour it by how close it is to the end: green, then blue, amber, red.
 */
const tone = (share: number) =>
  share >= 0.9
    ? "var(--color-bad)"
    : share >= 0.6
      ? "var(--color-warn)"
      : share > 0
        ? "var(--color-accent)"
        : "var(--color-ok)";

export function Ring({ share, label }: { share: number; label: string }) {
  const r = 15;
  const c = 2 * Math.PI * r;
  const pct = Math.round(Math.min(1, Math.max(0, share)) * 100);
  return (
    <svg viewBox="0 0 36 36" className="size-10" role="img" aria-label={label}>
      <circle cx="18" cy="18" r={r} fill="none" stroke="var(--color-line)" strokeWidth="3" />
      <circle
        cx="18"
        cy="18"
        r={r}
        fill="none"
        stroke={tone(share)}
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={`${(pct / 100) * c} ${c}`}
        transform="rotate(-90 18 18)"
      />
      <text
        x="18"
        y="18"
        textAnchor="middle"
        dominantBaseline="central"
        className="fill-ink text-[10px] font-medium"
      >
        {pct}
      </text>
    </svg>
  );
}

export function Bar({ share }: { share: number }) {
  const w = Math.min(100, Math.max(0, share * 100));
  return (
    <div className="h-1.5 w-24 overflow-hidden rounded-full bg-pill">
      <div className="h-full rounded-full" style={{ width: `${w}%`, background: tone(share) }} />
    </div>
  );
}
