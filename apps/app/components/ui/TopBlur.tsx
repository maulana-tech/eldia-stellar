/**
 * A solid strip under the phone's status bar, so content scrolling up does not run beneath the
 * clock. Plain background rather than a blur: a frosted fade is decoration, and this only needs to
 * stop text from colliding with the system bar.
 */
export function TopBlur() {
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-x-0 top-0 z-[38] h-[env(safe-area-inset-top)] bg-bg"
    />
  );
}
