"use client";
import { type FormEvent, useState } from "react";
import { useCardAccount } from "../../hooks/useCardAccount";
import { useNav } from "../../hooks/useNav";
import { cardHref } from "../../lib/eldia/api";
import { findCard } from "../../lib/eldia/overview";
import { useT } from "../../providers/LanguageProvider";

/**
 * The sidebar's search: type a card's name, press Enter, land on that card. Names are matched as
 * the owner wrote them, ignoring case; an exact name wins over one that only contains the text.
 */
export function CardSearch() {
  const { account } = useCardAccount();
  const nav = useNav();
  const t = useT();
  const [q, setQ] = useState("");
  const [missed, setMissed] = useState(false);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const card = findCard(account?.cards ?? [], q);
    if (!q.trim()) return;
    if (!card) {
      setMissed(true);
      return;
    }
    setQ("");
    nav.forward(cardHref(card));
  };

  return (
    <search>
      <form onSubmit={submit}>
        <label className="flex h-9 items-center gap-2 rounded-[8px] border border-line bg-surface-2 px-2.5 focus-within:border-accent">
          <svg
            aria-hidden
            viewBox="0 0 24 24"
            className="size-4 shrink-0 text-muted"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            strokeLinecap="round"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setMissed(false);
            }}
            placeholder={t("Find a card")}
            aria-label={t("Find a card")}
            list="eldia-card-names"
            className="min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-muted"
          />
          <kbd className="rounded-[4px] border border-line px-1 text-[10px] text-muted">↵</kbd>
        </label>
        <datalist id="eldia-card-names">
          {(account?.cards ?? []).map((c) => (
            <option key={`${c.account ?? ""}#${c.ruleId}`} value={c.name} />
          ))}
        </datalist>
        {missed ? (
          <p className="mt-1.5 px-1 text-[12px] text-muted">No card by that name.</p>
        ) : null}
      </form>
    </search>
  );
}
