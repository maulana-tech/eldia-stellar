/**
 * What desktop does with each `(flow)` route: render it, or send it to a drawer.
 *
 * **A route in neither list silently vanishes.** `FlowLayout` falls through to
 * `router.replace("/home")`, so the screen never renders and the button that led there looks like
 * it did not register. That shipped twice in this app. The test reads every `page.tsx` under
 * `app/(flow)` off disk and checks each one resolves by a rule, so a new screen cannot be missed.
 */

/** Rendered in place at desktop width, inside the flow column. */
export function rendersOnDesktop(path: string): boolean {
  return (
    path === "/send" ||
    path === "/swap" ||
    path === "/request" ||
    path === "/reports" ||
    path === "/agents" ||
    path === "/agents/map" ||
    path === "/withdraw" ||
    path === "/cards/new" ||
    path === "/contacts" ||
    path === "/settings" ||
    path === "/chains" ||
    path === "/scheduled" ||
    /^\/cards\/\d+$/.test(path)
  );
}

/** Routes whose desktop equivalent is a panel on Home. */
export const PANEL_ROUTES: { match: (path: string) => boolean; to: string }[] = [
  { match: (p) => p === "/deposit", to: "/home?panel=deposit" },
  { match: (p) => p === "/transactions", to: "/home?panel=activity" },
];

/**
 * Flow screens laid out as a dashboard on desktop, across the whole column. The rest are a form or
 * a keypad, which read best at a form's width.
 */
export function wideOnDesktop(path: string): boolean {
  return (
    path === "/request" ||
    path === "/scheduled" ||
    path === "/settings" ||
    path === "/reports" ||
    path === "/agents" ||
    path === "/agents/map" ||
    /^\/cards\/\d+$/.test(path)
  );
}

/** What the desktop top bar calls the page at `path`. */
export function desktopTitle(path: string): string {
  if (path === "/home") return "Overview";
  if (path === "/cards" || path.startsWith("/cards/")) return "Cards";
  return (
    {
      "/account": "Account",
      "/send": "Send",
      "/swap": "Swap",
      "/request": "Get paid",
      "/scheduled": "Scheduled payments",
      "/contacts": "Trusted contacts",
      "/reports": "Report",
      "/agents": "Agents",
      "/agents/map": "Agent map",
      "/withdraw": "Cash out",
      "/settings": "Settings",
      "/chains": "Other chains",
    }[path] ?? ""
  );
}

/** Where a desktop visitor on `path` should end up, or null to render in place. */
export function desktopTarget(path: string): string | null {
  if (rendersOnDesktop(path)) return null;
  return PANEL_ROUTES.find((r) => r.match(path))?.to ?? "/home";
}
