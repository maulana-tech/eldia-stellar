/**
 * Cutting markdown into the pieces the pages are made of. Pure: no files, no rendering. A heading
 * inside fenced code is not a heading (the README has `# 1. The contracts` inside a shell block),
 * so every walk tracks fences.
 */

const FENCE = /^\s*(```|~~~)/;

export type Split = {
  /** Before the first `## `, without the `# ` title line. */
  preamble: string;
  sections: { heading: string; body: string }[];
};

/** Splits a file at its `## ` headings, outside code. */
export function splitSections(md: string): Split {
  let inFence = false;
  let titleDropped = false;
  const preamble: string[] = [];
  const sections: { heading: string; lines: string[] }[] = [];
  for (const line of md.split("\n")) {
    if (FENCE.test(line)) inFence = !inFence;
    if (!inFence && /^## /.test(line)) {
      sections.push({ heading: line.slice(3).trim(), lines: [] });
      continue;
    }
    if (!inFence && !titleDropped && sections.length === 0 && /^# /.test(line)) {
      titleDropped = true;
      continue;
    }
    const last = sections[sections.length - 1];
    if (last) last.lines.push(line);
    else preamble.push(line);
  }
  return {
    preamble: preamble.join("\n").trim(),
    sections: sections.map((s) => ({ heading: s.heading, body: s.lines.join("\n").trim() })),
  };
}

/** GitHub's heading anchors: lower case, punctuation gone, spaces to dashes. */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/<[^>]+>/g, "")
    .replace(/[`*_~[\]()"'.:,;!?/\\@#$%^&+=<>{}|]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

/** Gives a repeated anchor a numeric suffix, as GitHub does. */
export function uniqueSlugger() {
  const seen = new Map<string, number>();
  return (text: string) => {
    const base = slugify(text) || "section";
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return n === 0 ? base : `${base}-${n}`;
  };
}

/** `a/b/../c.md` is `a/c.md`: a link relative to a file in the repository. */
export function resolveRelative(fromFile: string, target: string): string {
  const parts = fromFile.split("/").slice(0, -1);
  for (const seg of target.split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") parts.pop();
    else parts.push(seg);
  }
  return parts.join("/");
}

/** Markdown to plain words, for the search index. */
export function plainText(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/[#>*_|]/g, " ")
    .replace(/-{3,}/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** h2 and h3 outside code: what the renderer puts in the page's contents. */
export function countHeadings(md: string): number {
  let inFence = false;
  let n = 0;
  for (const line of md.split("\n")) {
    if (FENCE.test(line)) inFence = !inFence;
    else if (!inFence && /^#{2,3} /.test(line)) n++;
  }
  return n;
}
