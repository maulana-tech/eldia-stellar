"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { SearchIcon } from "./Icons";

export type SearchEntry = {
  href: string;
  page: string;
  group: string;
  heading: string;
  text: string;
};

/**
 * ⌘K or Ctrl+K search over every page and heading. The index is a static file (`/search.json`,
 * built with the site) fetched the first time the dialog opens, so no page pays for it until
 * someone searches.
 */
const OPEN = "eldia:docs-search";

/** A button that opens the one search dialog; there may be several on a page. */
export function SearchButton({ wide = false }: { wide?: boolean }) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(OPEN))}
      className={`flex items-center gap-2 rounded-[8px] border border-line bg-card px-3 py-[7px] text-left text-[13px] text-muted transition-colors hover:border-faint hover:text-ink ${
        wide ? "w-full" : "w-60"
      }`}
    >
      <SearchIcon />
      <span className="flex-1">Search the docs</span>
      <kbd className="rounded-[5px] border border-line px-1.5 font-mono text-[11px] text-faint">
        ⌘K
      </kbd>
    </button>
  );
}

/** Highlights each word searched for in a line of text. */
function Marked({ text, words }: { text: string; words: string[] }) {
  if (!words.length) return <>{text}</>;
  const re = new RegExp(
    `(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`,
    "gi",
  );
  const parts = text.split(re);
  let at = 0;
  return (
    <>
      {parts.map((p) => {
        const key = `${at}`;
        at += p.length;
        return words.some((w) => w === p.toLowerCase()) ? (
          <mark key={key} className="rounded-[3px] bg-accent/15 px-0.5 text-ink">
            {p}
          </mark>
        ) : (
          <span key={key}>{p}</span>
        );
      })}
    </>
  );
}

/** The dialog, mounted once: it owns ⌘K and answers every button. */
export function Search() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState<SearchEntry[] | null>(null);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const show = useCallback(() => setOpen(true), []);
  useEffect(() => {
    window.addEventListener(OPEN, show);
    return () => window.removeEventListener(OPEN, show);
  }, [show]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    document.body.style.overflow = "hidden";
    if (!index)
      fetch("/search.json")
        .then((r) => r.json())
        .then(setIndex)
        .catch(() => setIndex([]));
    return () => {
      document.body.style.overflow = "";
    };
  }, [open, index]);

  const words = useMemo(() => query.toLowerCase().split(/\s+/).filter(Boolean), [query]);
  const results = useMemo(() => {
    if (!index || words.length === 0) return [];
    return index
      .map((e) => {
        const title = `${e.page} ${e.heading}`.toLowerCase();
        const body = e.text.toLowerCase();
        if (!words.every((w) => title.includes(w) || body.includes(w))) return null;
        const score = words.reduce(
          (s, w) => s + (title.includes(w) ? 10 : 0) + (body.includes(w) ? 1 : 0),
          0,
        );
        return { e, score };
      })
      .filter((x): x is { e: SearchEntry; score: number } => x !== null)
      .sort((a, b) => b.score - a.score)
      .slice(0, 12)
      .map((x) => x.e);
  }, [index, words]);

  const go = (href: string) => {
    setOpen(false);
    setQuery("");
    router.push(href);
  };
  const snippet = (text: string) => {
    const w = words[0] ?? "";
    const at = w ? text.toLowerCase().indexOf(w) : -1;
    const start = Math.max(0, at - 50);
    return `${start > 0 ? "…" : ""}${text.slice(start, start + 150)}${text.length > start + 150 ? "…" : ""}`;
  };

  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 grid items-start justify-items-center px-4 pt-[12vh]">
      <button
        type="button"
        aria-label="Close search"
        tabIndex={-1}
        className="absolute inset-0 bg-[rgba(17,19,22,.35)]"
        onClick={() => setOpen(false)}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search the docs"
        className="relative w-full max-w-xl overflow-hidden rounded-[12px] border border-line bg-card text-ink"
      >
        <div className="flex items-center gap-2 border-b border-line px-4">
          <SearchIcon className="text-faint" />
          <input
            ref={input}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((a) => Math.min(a + 1, results.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => Math.max(a - 1, 0));
              } else if (e.key === "Enter" && results[active]) {
                go(results[active].href);
              }
            }}
            placeholder="Freeze a card, approvals, x402, swap…"
            aria-label="Search"
            className="h-12 flex-1 bg-transparent text-[15px] outline-none placeholder:text-faint"
          />
          <kbd className="rounded-[5px] border border-line px-1.5 font-mono text-[11px] text-faint">
            esc
          </kbd>
        </div>
        <ul className="m-0 max-h-[55vh] list-none overflow-y-auto p-2">
          {query && index && results.length === 0 ? (
            <li className="px-3 py-6 text-center text-[13.5px] text-muted">
              Nothing matches "{query}".
            </li>
          ) : null}
          {results.map((r, i) => (
            <li key={`${r.href}|${r.heading}`}>
              <Link
                href={r.href}
                onClick={() => go(r.href)}
                onMouseEnter={() => setActive(i)}
                className={`grid gap-0.5 rounded-[8px] px-3 py-2.5 no-underline ${
                  i === active ? "bg-[rgba(17,19,22,.05)]" : ""
                }`}
              >
                <span className="text-[11.5px] text-faint">
                  {r.group} · {r.page}
                </span>
                <span className="text-[14px] font-medium text-ink">
                  <Marked text={r.heading} words={words} />
                </span>
                <span className="line-clamp-2 text-[12.5px] text-muted">
                  <Marked text={snippet(r.text)} words={words} />
                </span>
              </Link>
            </li>
          ))}
          {!query ? (
            <li className="px-3 py-6 text-center text-[13.5px] text-muted">
              Search every page and heading.
            </li>
          ) : null}
        </ul>
      </div>
    </div>,
    document.body,
  );
}
