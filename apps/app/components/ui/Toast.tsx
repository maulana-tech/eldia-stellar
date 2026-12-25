/**
 * `done` draws the check mark. Leave it off for a toast that tells the reader what to do next
 * rather than confirming something happened: a tick beside "Add money first" says the wrong thing.
 */
export function Toast({
  open,
  message,
  done = true,
}: {
  open: boolean;
  message: string;
  done?: boolean;
}) {
  return (
    <div
      role="status"
      className={`absolute inset-x-5 bottom-[104px] z-[80] flex items-center gap-3 rounded-[12px] bg-ink px-4 py-3.5 text-sm font-medium text-white transition lg:fixed lg:inset-x-auto lg:right-6 lg:bottom-6 lg:w-auto lg:max-w-[360px] ${open ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0"}`}
    >
      {done ? (
        <span className="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full bg-white/15">
          <svg
            aria-hidden="true"
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#fff"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M20 6 9 17l-5-5" />
          </svg>
        </span>
      ) : null}
      {message}
    </div>
  );
}
