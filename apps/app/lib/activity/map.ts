/**
 * "3h ago", and nothing else.
 *
 * Still pure and still takes `now` from the caller: reading the clock during render bakes a
 * timestamp into the SSR HTML and desyncs the first client paint.
 */

/** A screen's `t`, for a time said in the chosen language. Without one the English is kept. */
type Say = (text: string, vars: Record<string, number>) => string;
const english: Say = (text, vars) => text.replace(/\{n\}/, String(vars.n));

export function relativeTime(ts: number | undefined, now: number, t: Say = english): string {
  if (ts === undefined) return "";
  const minutes = Math.floor(Math.max(0, now - ts) / 60_000);
  if (minutes < 1) return t("just now", {});
  if (minutes < 60) return t("{n}m ago", { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t("{n}h ago", { n: hours });
  return t("{n}d ago", { n: Math.floor(hours / 24) });
}
