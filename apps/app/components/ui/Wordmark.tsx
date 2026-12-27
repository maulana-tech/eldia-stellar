import Image from "next/image";
import { publicPath } from "../../lib/basePath";

/**
 * The mark and the word as the landing sets them: the square E, then ELDIA in small capitals,
 * medium weight, a little tracking. One place, so the sidebar, the way in and the splash agree.
 */
export function Wordmark({
  size = 24,
  hideWord = false,
  className = "",
}: {
  size?: number;
  /** The rail of icons keeps the mark alone; the word stays for screen readers. */
  hideWord?: boolean;
  className?: string;
}) {
  return (
    <span className={`inline-flex items-center gap-2 text-ink ${className}`}>
      <Image
        src={publicPath("/brand/eldia-mark.svg")}
        alt=""
        aria-hidden
        width={size}
        height={size}
        unoptimized
        priority
        style={{ width: size, height: size }}
      />
      <span
        className={`text-[14px] font-medium uppercase tracking-[0.06em] ${hideWord ? "sr-only" : ""}`}
      >
        Eldia
      </span>
    </span>
  );
}
