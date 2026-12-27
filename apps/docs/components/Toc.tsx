"use client";
import { useEffect, useState } from "react";
import type { TocEntry } from "../lib/load";

/** "On this page", with the heading in view marked. */
export function Toc({ toc }: { toc: TocEntry[] }) {
  const [current, setCurrent] = useState<string | null>(toc[0]?.id ?? null);
  useEffect(() => {
    const headings = toc
      .map((t) => document.getElementById(t.id))
      .filter((h): h is HTMLElement => h !== null);
    if (headings.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setCurrent(visible[0].target.id);
      },
      { rootMargin: "-80px 0px -70% 0px" },
    );
    for (const h of headings) observer.observe(h);
    return () => observer.disconnect();
  }, [toc]);

  if (toc.length < 2) return null;
  return (
    <nav aria-label="On this page" className="grid gap-2.5 text-[13px]">
      <p className="text-[11.5px] font-semibold text-faint">On this page</p>
      <ul className="m-0 grid list-none gap-1 border-l border-line p-0">
        {toc.map((t) => (
          <li key={t.id}>
            <a
              href={`#${t.id}`}
              className={`-ml-px block border-l py-[3px] leading-snug no-underline transition-colors ${
                t.depth === 3 ? "pl-6" : "pl-3"
              } ${
                current === t.id
                  ? "border-ink text-ink"
                  : "border-transparent text-muted hover:text-ink"
              }`}
            >
              {t.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
