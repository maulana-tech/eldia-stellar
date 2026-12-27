"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { APP_URL, REPO } from "../lib/catalog";
import { CloseIcon, MenuIcon } from "./Icons";
import { Nav } from "./Nav";
import { Search, SearchButton } from "./Search";

/** The bar across the top: the mark, search, the repository and the app; on a phone, the menu. */
export function Header() {
  const [open, setOpen] = useState(false);
  const bar = useRef<HTMLElement>(null);
  const [below, setBelow] = useState(56);
  const pathname = usePathname();
  // A drawer left open across a navigation would cover the page it led to.
  // biome-ignore lint/correctness/useExhaustiveDependencies: close on every route change
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (open && bar.current) setBelow(bar.current.getBoundingClientRect().bottom);
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <header ref={bar} className="sticky top-0 z-40 border-b border-line bg-bg">
      <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-3 px-4 sm:px-6">
        <button
          type="button"
          className="-ml-1 rounded-[8px] p-1.5 text-ink lg:hidden"
          aria-label={open ? "Close the menu" : "Open the menu"}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? <CloseIcon /> : <MenuIcon />}
        </button>
        <Link
          href="/"
          className="flex items-center gap-2 text-ink no-underline"
          aria-label="Eldia docs"
        >
          {/* biome-ignore lint/performance/noImgElement: a 24px static mark */}
          <img src="/icon.svg" alt="" aria-hidden width={24} height={24} className="h-6 w-6" />
          <span className="text-[15px] font-bold tracking-[-0.02em]">Eldia</span>
        </Link>
        <span className="rounded-[6px] border border-line bg-card px-2 py-0.5 text-[12px] font-medium text-muted">
          Docs
        </span>
        <span className="hidden rounded-[6px] bg-accent/10 px-2 py-0.5 text-[12px] font-medium text-accent sm:inline">
          Testnet
        </span>
        <div className="ml-auto flex items-center gap-2.5">
          <div className="hidden md:block">
            <SearchButton />
          </div>
          {REPO ? (
            <a
              href={REPO}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden px-1.5 text-[13px] text-muted no-underline hover:text-ink sm:inline"
            >
              GitHub
            </a>
          ) : null}
          {APP_URL ? (
            <a
              href={APP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-[8px] bg-ink px-3.5 py-[7px] text-[13px] font-medium text-white no-underline hover:bg-ink-2"
            >
              Open the app
            </a>
          ) : null}
        </div>
      </div>
      <div className="px-4 pb-3 md:hidden">
        <SearchButton wide />
      </div>
      <Search />
      {open
        ? createPortal(
            <div
              className="fixed inset-x-0 bottom-0 z-40 overflow-y-auto border-t border-line bg-bg px-4 py-6 lg:hidden"
              style={{ top: below }}
            >
              <Nav onNavigate={() => setOpen(false)} />
            </div>,
            document.body,
          )
        : null}
    </header>
  );
}
