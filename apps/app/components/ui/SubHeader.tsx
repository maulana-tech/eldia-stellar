"use client";
import { useRouter } from "next/navigation";
import { useAfterHeader } from "./AfterHeader";

/**
 * `onBack` replaces going back in history, for a screen that is a step inside one page.
 *
 * On a phone: the back button left, the title centred, as a full-screen step. On desktop the screen
 * sits in the dashboard shell, so the title reads like Overview's: semibold, left-aligned,
 * with the back button before it.
 */
export function SubHeader({ title, onBack }: { title: string; onBack?: () => void }) {
  const router = useRouter();
  const after = useAfterHeader();
  return (
    <>
      <div className="relative mb-[18px] flex h-11 items-center justify-center lg:mb-5 lg:h-auto lg:justify-start lg:gap-3">
        <button
          type="button"
          aria-label="Back"
          onClick={() => (onBack ? onBack() : router.back())}
          className="absolute left-0 grid h-[42px] w-[42px] place-items-center rounded-[8px] border border-line bg-card lg:static lg:h-8 lg:w-8 lg:shrink-0"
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
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
        <h1 className="text-lg font-semibold lg:text-[24px] lg:font-semibold lg:leading-none lg:tracking-[-.02em]">
          {title}
        </h1>
      </div>
      {after ? <div className="mb-6">{after}</div> : null}
    </>
  );
}
