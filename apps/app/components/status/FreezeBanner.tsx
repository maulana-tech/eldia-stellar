export function FreezeBanner({ onReview }: { onReview: () => void }) {
  return (
    <button
      type="button"
      onClick={onReview}
      aria-label="Review paused pool"
      className="mb-4 flex w-full items-center gap-3 rounded-card border border-line bg-card p-[13px_14px] text-left"
    >
      <span className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-[8px] bg-warn-soft text-warn">
        <svg
          aria-hidden="true"
          width="19"
          height="19"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
          <path d="M12 9v4M12 17h.01" />
        </svg>
      </span>
      <div className="min-w-0 flex-1">
        <div className="font-semibold">Your earning is paused</div>
        <div className="text-[12.5px] text-muted">Tap to review and approve the move</div>
      </div>
      <svg
        aria-hidden="true"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="text-faint"
      >
        <path d="M9 6l6 6-6 6" />
      </svg>
    </button>
  );
}
