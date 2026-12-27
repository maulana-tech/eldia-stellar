import Link from "next/link";
import { blob, DOCS, groupOf, hrefOf, neighbours } from "../lib/catalog";
import type { RenderedPage } from "../lib/load";
import { CodeCopy } from "./CodeCopy";
import { ArrowLeft, ArrowRight } from "./Icons";
import { Mermaid } from "./Mermaid";
import { Toc } from "./Toc";

/** One page: its group, title and summary, the body, where it is read from, and either side. */
export function Article({ rendered }: { rendered: RenderedPage }) {
  const { page, html, toc, files } = rendered;
  const group = groupOf(page);
  const { previous, next } = neighbours(page.slug);
  return (
    <div className="grid min-w-0 gap-10 xl:grid-cols-[minmax(0,1fr)_13rem]">
      <article className="min-w-0">
        <p className="m-0 text-[13px] font-medium text-accent">{group?.title}</p>
        <h1 className="mt-2 mb-0 text-[clamp(1.9rem,3.6vw,2.5rem)] font-bold leading-[1.08] tracking-[-0.03em] text-ink [text-wrap:balance]">
          {page.title}
        </h1>
        <p className="mt-3 mb-0 max-w-2xl text-[16.5px] leading-relaxed text-muted">
          {page.summary}
        </p>

        {page.slug === "" ? <Start /> : null}

        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: build-time markdown from this repository, not user input */}
        <div className="doc mt-10" dangerouslySetInnerHTML={{ __html: html }} />
        <Mermaid />
        <CodeCopy />

        <p className="mt-14 mb-0 border-t border-line pt-5 text-[12.5px] text-faint">
          Read from{" "}
          {files.map((f, i) => (
            <span key={f}>
              {i > 0 ? ", " : null}
              {blob(f) ? (
                <a
                  href={blob(f)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-muted underline decoration-faint underline-offset-[3px] hover:text-ink"
                >
                  {f}
                </a>
              ) : (
                <code>{f}</code>
              )}
            </span>
          ))}{" "}
          in the repository, not copied, so the two cannot disagree.
        </p>

        <nav aria-label="Previous and next" className="mt-6 grid gap-3 sm:grid-cols-2">
          {previous ? (
            <Link
              href={hrefOf(previous.slug)}
              className="grid gap-1 rounded-[12px] border border-line bg-card p-4 no-underline transition-colors hover:border-faint"
            >
              <span className="flex items-center gap-1 text-[12px] text-faint">
                <ArrowLeft /> Previous
              </span>
              <span className="text-[15px] font-semibold text-ink">{previous.title}</span>
            </Link>
          ) : (
            <span />
          )}
          {next ? (
            <Link
              href={hrefOf(next.slug)}
              className="grid gap-1 rounded-[12px] border border-line bg-card p-4 text-right no-underline transition-colors hover:border-faint"
            >
              <span className="flex items-center justify-end gap-1 text-[12px] text-faint">
                Next <ArrowRight />
              </span>
              <span className="text-[15px] font-semibold text-ink">{next.title}</span>
            </Link>
          ) : null}
        </nav>
      </article>
      <aside className="hidden xl:block">
        <div className="sticky top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto pb-6">
          <Toc toc={toc} />
        </div>
      </aside>
    </div>
  );
}

/** On the index only: a way into each group, its first pages named. */
function Start() {
  const groups = DOCS.slice(1);
  return (
    <div className="mt-8 grid gap-3 sm:grid-cols-2">
      {groups.map((g) => {
        const first = g.pages[0];
        if (!first) return null;
        return (
          <Link
            key={g.title}
            href={hrefOf(first.slug)}
            className="group grid content-start gap-1.5 rounded-[12px] border border-line bg-card p-4 no-underline transition-colors hover:border-faint"
          >
            <span className="flex items-center justify-between text-[14.5px] font-semibold text-ink">
              {g.title}
              <span className="text-faint transition-colors group-hover:text-ink">
                <ArrowRight />
              </span>
            </span>
            <span className="text-[13px] leading-snug text-muted">
              {g.pages
                .slice(0, 4)
                .map((p) => p.title)
                .join(", ")}
              {g.pages.length > 4 ? `, and ${g.pages.length - 4} more` : ""}
            </span>
          </Link>
        );
      })}
    </div>
  );
}
