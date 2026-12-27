import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Marked, type Tokens } from "marked";
import { createHighlighter, type Highlighter } from "shiki";
import { ALL_PAGES, blob, type DocPage, hrefOf, LINKS } from "./catalog";
import {
  countHeadings,
  plainText,
  resolveRelative,
  splitSections,
  uniqueSlugger,
} from "./markdown";

/**
 * Reads each page from its source files and renders it to HTML at build time (every route is
 * static), with heading anchors, the page's contents, highlighted code, callouts and links rewritten
 * for this site. The markdown is this repository's own, reviewed like the code, which is what makes
 * rendering it as HTML acceptable: nothing a user wrote passes through here.
 */

/**
 * The repository root, found by walking up until the documents are there. Not
 * `import.meta.dirname`, which is undefined once Turbopack has bundled this, and not a fixed
 * `../..` from the working directory, which is `apps/docs` under `next dev` and can differ under a
 * build.
 */
const ROOT = findRoot();

function findRoot(): string {
  let dir = /*turbopackIgnore: true*/ process.cwd();
  for (let i = 0; i < 8; i++) {
    if (
      existsSync(join(/*turbopackIgnore: true*/ dir, "README.md")) &&
      existsSync(join(/*turbopackIgnore: true*/ dir, "apps", "docs", "content"))
    ) {
      return dir;
    }
    const up = dirname(dir);
    if (up === dir) break;
    dir = up;
  }
  throw new Error(`docs: no repository root above ${process.cwd()}`);
}

export type TocEntry = { id: string; text: string; depth: 2 | 3 };
export type RenderedPage = {
  page: DocPage;
  html: string;
  toc: TocEntry[];
  /** Per heading, its words, for search. */
  chunks: { id: string | null; heading: string; text: string }[];
  /** The source files, for "Source" at the foot. */
  files: string[];
};

type Piece = { file: string; markdown: string };

/** The markdown a page is made of, in order, each piece knowing its file. */
export function piecesOf(page: DocPage): Piece[] {
  const out: Piece[] = [];
  for (const src of page.sources) {
    const split = splitSections(
      readFileSync(join(/*turbopackIgnore: true*/ ROOT, src.file), "utf8"),
    );
    if (src.preamble && split.preamble) out.push({ file: src.file, markdown: split.preamble });
    const wanted = src.sections ?? [];
    const chosen = wanted.includes("*")
      ? split.sections
      : wanted.map((h) => {
          const s = split.sections.find((x) => x.heading === h);
          // A heading renamed in its file fails the build here, not a page with a hole in it.
          if (!s) throw new Error(`${src.file} has no "## ${h}"`);
          return s;
        });
    for (const s of chosen) out.push({ file: src.file, markdown: `## ${s.heading}\n\n${s.body}` });
  }
  return out;
}

let highlighter: Promise<Highlighter> | null = null;
const LANGS = ["ts", "tsx", "js", "json", "bash", "sh", "rust", "toml", "http"];
const shiki = () => {
  highlighter ??= createHighlighter({ themes: ["github-light"], langs: LANGS });
  return highlighter;
};

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Every heading anchor on every page, so a `#anchor` link written on one page finds another. */
let anchorIndex: Map<string, string> | null = null;
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one walk over every page's headings, fences tracked.
function anchors(): Map<string, string> {
  if (anchorIndex) return anchorIndex;
  const map = new Map<string, string>();
  for (const page of ALL_PAGES) {
    const slug = uniqueSlugger();
    for (const piece of piecesOf(page)) {
      let inFence = false;
      for (const line of piece.markdown.split("\n")) {
        if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
        const m = inFence ? null : /^(#{2,4}) (.+)$/.exec(line);
        if (m?.[2]) {
          const id = slug(m[2]);
          if (!map.has(id)) map.set(id, hrefOf(page.slug));
        }
      }
    }
  }
  anchorIndex = map;
  return map;
}

/** Where a link written in `file` goes on this site. */
export function rewriteHref(href: string, file: string, page: DocPage): string {
  if (/^(https?:|mailto:)/.test(href) || href.startsWith("/")) return href;
  if (href.startsWith("#")) {
    const at = anchors().get(href.slice(1));
    return at && at !== hrefOf(page.slug) ? `${at}${href}` : href;
  }
  const [target = "", hash = ""] = href.split("#");
  const resolved = resolveRelative(file, target);
  const mapped = LINKS[resolved];
  if (mapped) return hash ? `${mapped}#${hash}` : mapped;
  const there = blob(resolved);
  return there ? `${there}${hash ? `#${hash}` : ""}` : "";
}

const CALLOUTS = { note: "Note", tip: "Tip", warning: "Warning" } as const;

const cache = new Map<string, Promise<RenderedPage>>();
export function renderPage(page: DocPage): Promise<RenderedPage> {
  let hit = cache.get(page.slug);
  if (!hit) {
    hit = render(page);
    cache.set(page.slug, hit);
  }
  return hit;
}

async function render(page: DocPage): Promise<RenderedPage> {
  const hl = await shiki();
  const slug = uniqueSlugger();
  const toc: TocEntry[] = [];
  const chunks: RenderedPage["chunks"] = [];
  let html = "";

  for (const piece of piecesOf(page)) {
    const marked = new Marked({ gfm: true });
    marked.use({
      renderer: {
        heading({ tokens, depth, text }: Tokens.Heading) {
          const inner = this.parser.parseInline(tokens);
          const id = slug(text);
          if (depth === 2 || depth === 3) toc.push({ id, text: plainText(text), depth });
          return `<h${depth} id="${id}"><a class="anchor" href="#${id}" aria-hidden="true" tabindex="-1">#</a>${inner}</h${depth}>`;
        },
        code({ text, lang }: Tokens.Code) {
          const language = (lang ?? "").split(/\s/)[0] ?? "";
          // Left for the browser: `Mermaid` turns these into diagrams once the page is on screen.
          if (language === "mermaid") {
            return `<pre><code class="language-mermaid">${escapeHtml(text)}</code></pre>`;
          }
          const known = LANGS.includes(language) ? language : null;
          const body = known
            ? hl.codeToHtml(text, { lang: known, theme: "github-light" })
            : `<pre class="shiki"><code>${escapeHtml(text)}</code></pre>`;
          return `<div class="code" data-lang="${known ?? "text"}">${body}<button type="button" class="copy" aria-label="Copy">Copy</button></div>`;
        },
        link({ href, tokens, title }: Tokens.Link) {
          const inner = this.parser.parseInline(tokens);
          const to = rewriteHref(href, piece.file, page);
          if (!to) return `<span>${inner}</span>`;
          const external = /^https?:/.test(to);
          const t = title ? ` title="${escapeHtml(title)}"` : "";
          const ext = external ? ' target="_blank" rel="noopener noreferrer"' : "";
          return `<a href="${escapeHtml(to)}"${t}${ext}>${inner}</a>`;
        },
        blockquote({ tokens }: Tokens.Blockquote) {
          const inner = this.parser.parse(tokens);
          const m = /^<p>\[!(NOTE|TIP|WARNING)\]\s*/.exec(inner);
          if (!m?.[1]) return `<blockquote>${inner}</blockquote>`;
          const kind = m[1].toLowerCase() as keyof typeof CALLOUTS;
          return `<div class="callout" data-kind="${kind}" role="note"><p class="callout-title">${CALLOUTS[kind]}</p><p>${inner.slice(m[0].length)}</div>`;
        },
        table(token: Tokens.Table) {
          const head = token.header
            .map((c) => `<th>${this.parser.parseInline(c.tokens)}</th>`)
            .join("");
          const rows = token.rows
            .map(
              (r) =>
                `<tr>${r.map((c) => `<td>${this.parser.parseInline(c.tokens)}</td>`).join("")}</tr>`,
            )
            .join("");
          const blankHead = token.header.every((c) => !c.text.trim());
          return `<div class="table"><table>${blankHead ? "" : `<thead><tr>${head}</tr></thead>`}<tbody>${rows}</tbody></table></div>`;
        },
      },
    });
    html += await marked.parse(piece.markdown);

    // One search chunk per heading, with the words under it, on the same rule as the contents.
    const seenBefore = toc.length - countHeadings(piece.markdown);
    let current: { id: string | null; heading: string; lines: string[] } = {
      id: null,
      heading: page.title,
      lines: [],
    };
    let k = 0;
    let inFence = false;
    for (const line of piece.markdown.split("\n")) {
      if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
      const m = inFence ? null : /^#{2,3} (.+)$/.exec(line);
      if (m?.[1]) {
        chunks.push({
          id: current.id,
          heading: current.heading,
          text: plainText(current.lines.join("\n")),
        });
        current = { id: toc[seenBefore + k]?.id ?? null, heading: plainText(m[1]), lines: [] };
        k++;
      } else current.lines.push(line);
    }
    chunks.push({
      id: current.id,
      heading: current.heading,
      text: plainText(current.lines.join("\n")),
    });
  }

  return {
    page,
    html,
    toc,
    chunks: chunks.filter((c) => c.text),
    files: [...new Set(page.sources.map((s) => s.file))],
  };
}
