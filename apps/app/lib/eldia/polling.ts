/**
 * How often a screen re-asks. Stellar closes a ledger every five seconds, but nothing on screen
 * changes unless somebody pays, and this app is told about its own payments directly.
 */

/** Something is in flight and somebody is watching it land. */
export const POLL_ACTIVE = 10_000;

/** Nothing is pending. */
export const POLL_IDLE = 60_000;

export function pollInterval(pending: boolean): number {
  return pending ? POLL_ACTIVE : POLL_IDLE;
}
