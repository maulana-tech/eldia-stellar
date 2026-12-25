import { describe, expect, it } from "vitest";
import { TABS } from "../../../components/ui/BottomNav";
import { GROUPS } from "../../../components/ui/DesktopSidebar";
import { desktopTitle } from "../../eldia/desktopRoutes";
import { LANGS, MESSAGES, SOURCE, translate } from "../messages";

// Every word of the shell, read from the shell itself: a place added to the sidebar without a
// translation would stay English in every language, and nothing else would notice.
const shell = [
  ...GROUPS.flatMap((g) => [g.heading, ...g.items.map((i) => i.label)]),
  ...TABS.map((t) => t.label),
  ...[
    "/home",
    "/cards",
    "/account",
    "/send",
    "/swap",
    "/request",
    "/contacts",
    "/reports",
    "/agents",
    "/agents/map",
    "/withdraw",
    "/settings",
    "/chains",
  ].map(desktopTitle),
];

describe("translations", () => {
  it("cover every word in the sidebar, the tabs and the top bar", () => {
    const missing = shell.filter((w) => !(SOURCE as readonly string[]).includes(w));
    expect(missing).toEqual([]);
  });

  it.each(LANGS.filter((l) => l.code !== "en").map((l) => l.code))(
    "%s has every message, none left in English by mistake",
    (code) => {
      const table = MESSAGES[code as Exclude<typeof code, "en">];
      for (const m of SOURCE) {
        expect(table[m]?.trim()).toBeTruthy();
      }
      // "Agents" is the same word in French; anything longer that matches the English was missed.
      const untouched = SOURCE.filter((m) => m.length > 8 && table[m] === m);
      expect(untouched).toEqual([]);
    },
  );

  it("leaves English, and text with no translation yet, as it is", () => {
    expect(translate("en", "Overview")).toBe("Overview");
    expect(translate("ja", "Overview")).toBe("概要");
    expect(translate("ja", "2.00 USDC")).toBe("2.00 USDC");
  });
});
