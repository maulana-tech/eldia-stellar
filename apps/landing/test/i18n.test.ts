import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { LANGS } from "../src/i18n";
import { MESSAGES } from "../src/messages";

/*
 * Every language must have the same words as every other, and every literal the page passes to
 * `t()` must be among them. A key missing in one language shows that string in English there,
 * which is easy to miss on a page that is otherwise translated.
 */

const SRC = join(import.meta.dir, "..", "src");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return path.endsWith(".tsx") ? [path] : [];
  });
}

const literals = new Set<string>();
for (const file of files(SRC)) {
  const text = readFileSync(file, "utf8");
  for (const m of text.matchAll(/\bt\(\s*"((?:[^"\\]|\\.)*)"/g)) {
    literals.add(m[1].replace(/\\"/g, '"'));
  }
}

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const others = LANGS.map((l) => l.code).filter((c) => c !== "en") as (keyof typeof MESSAGES)[];

describe("landing translations", () => {
  test("the page has literals to translate", () => {
    expect(literals.size).toBeGreaterThan(100);
  });

  for (const lang of others) {
    test(`${lang}: covers every t() literal in the page`, () => {
      const missing = [...literals].filter((k) => !(k in MESSAGES[lang]));
      expect(missing).toEqual([]);
    });

    test(`${lang}: has the same keys as every other language`, () => {
      expect(Object.keys(MESSAGES[lang]).sort()).toEqual(Object.keys(MESSAGES.zh).sort());
    });

    test(`${lang}: keeps every placeholder and uses no em dash`, () => {
      for (const [key, value] of Object.entries(MESSAGES[lang])) {
        expect({ key, p: placeholders(value) }).toEqual({ key, p: placeholders(key) });
        expect(value.includes("\u2014")).toBe(false);
      }
    });
  }
});
