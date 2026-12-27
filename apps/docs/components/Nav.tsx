"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { DOCS, hrefOf } from "../lib/catalog";

/** The sidebar: every group and page, the current one marked. */
export function Nav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Documentation" className="grid gap-6 text-[13.5px]">
      {DOCS.map((group) => (
        <div key={group.title} className="grid gap-1">
          <p className="px-2.5 pb-1 text-[11.5px] font-semibold text-faint">{group.title}</p>
          <ul className="m-0 grid list-none gap-px p-0">
            {group.pages.map((page) => {
              const href = hrefOf(page.slug);
              const current = pathname === href;
              return (
                <li key={page.slug}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    aria-current={current ? "page" : undefined}
                    className={`block rounded-[8px] px-2.5 py-[7px] no-underline transition-colors ${
                      current
                        ? "bg-card font-medium text-ink ring-1 ring-line"
                        : "text-muted hover:bg-[rgba(17,19,22,.045)] hover:text-ink"
                    }`}
                  >
                    {page.title}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
