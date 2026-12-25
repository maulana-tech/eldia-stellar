import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LANGS, SOURCE, translate } from "../messages";
import { PAGES } from "../pages";

// The screens translated so far. Every `t("...")` on them is read from the source, so a sentence
// added to one of them without a translation fails here instead of staying English in five languages.
const SCREENS = [
  "components/home/DesktopOverview.tsx",
  "components/home/OverviewBlocks.tsx",
  "app/(app)/home/page.tsx",
  "app/(app)/cards/page.tsx",
];
const root = join(__dirname, "../../..");
const used = SCREENS.flatMap((f) =>
  [...readFileSync(join(root, f), "utf8").matchAll(/\bt\("((?:[^"\\]|\\.)*)"/g)].map((m) =>
    (m[1] ?? "").replace(/\\"/g, '"'),
  ),
);
const others = LANGS.filter((l) => l.code !== "en").map((l) => l.code);
const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("screen translations", () => {
  it("reads the screens' words", () => {
    expect(used.length).toBeGreaterThan(30);
  });

  it("have every word those screens show", () => {
    const shell = SOURCE as readonly string[];
    expect(used.filter((w) => !shell.includes(w) && !(w in PAGES))).toEqual([]);
  });

  it("carry the same placeholders in every language", () => {
    for (const [en, entry] of Object.entries(PAGES)) {
      for (const code of others) {
        expect(holes(entry[code as keyof typeof entry]), `${code}: ${en}`).toEqual(holes(en));
      }
    }
  });

  it("fill a placeholder in, and leave English as it is", () => {
    expect(translate("id", "{n} frozen", { n: 2 })).toBe("2 dibekukan");
    expect(translate("en", "{n} frozen", { n: 2 })).toBe("2 frozen");
    expect(translate("ja", "Recent payments")).toBe("最近の支払い");
    expect(translate("ja", "Nothing here")).toBe("Nothing here");
  });
});
