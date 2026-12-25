"use client";
import { LANGS } from "../../lib/i18n/messages";
import { useLanguage, useT } from "../../providers/LanguageProvider";
import { GROUPS } from "../ui/DesktopSidebar";
import { SubHeader } from "../ui/SubHeader";

/**
 * Settings: for now one, the language. Each language is named in itself, so someone who cannot
 * read the current one can still find theirs.
 */
export function SettingsPage() {
  const { lang, setLang } = useLanguage();
  const t = useT();
  return (
    <div className="flex flex-col">
      <SubHeader title={t("Settings")} />
      {/* On desktop the menus beside the choice, in the chosen language, so a change is seen at
          once rather than only in the sidebar. */}
      <div className="lg:grid lg:grid-cols-[minmax(0,460px)_minmax(0,1fr)] lg:items-start lg:gap-6">
        <section className="mt-2" aria-labelledby="language-heading">
          <h2 id="language-heading" className="mx-1 text-[14px] font-semibold">
            {t("Language")}
          </h2>
          <p className="mx-1 mt-0.5 text-[12.5px] text-muted">
            {t("The words in the app. Amounts, card numbers and addresses stay as they are.")}
          </p>
          <fieldset className="mt-3 overflow-hidden rounded-card border border-line bg-card">
            <legend className="sr-only">{t("Language")}</legend>
            {LANGS.map((l) => {
              const on = l.code === lang;
              return (
                <label
                  key={l.code}
                  lang={l.code}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 border-t border-line px-4 py-3.5 text-[14px] transition-colors first:border-t-0 hover:bg-pill has-[:focus-visible]:bg-pill"
                >
                  <input
                    type="radio"
                    name="language"
                    value={l.code}
                    checked={on}
                    onChange={() => setLang(l.code)}
                    className="sr-only"
                  />
                  <span className={on ? "font-semibold" : ""}>{l.name}</span>
                  <span
                    aria-hidden
                    className={`grid size-5 place-items-center rounded-full border ${
                      on ? "border-ink bg-ink" : "border-line-2"
                    }`}
                  >
                    {on ? <span className="size-2 rounded-full bg-card" /> : null}
                  </span>
                </label>
              );
            })}
          </fieldset>
          {lang === "en" ? null : (
            <p className="mx-1 mt-3 text-[12.5px] text-muted">
              {t(
                "The menus, Overview and Cards are translated so far. The other screens are still in English.",
              )}
            </p>
          )}
        </section>
        <MenuPreview />
      </div>
    </div>
  );
}

/** Every place in the sidebar, under its heading, as it reads in the chosen language. */
function MenuPreview() {
  const t = useT();
  return (
    <section
      aria-label={t("Language")}
      className="mt-2 hidden overflow-hidden rounded-card border border-line bg-card lg:block"
    >
      <div className="grid grid-cols-2 gap-x-6 gap-y-5 p-5 xl:grid-cols-3">
        {GROUPS.map((g) => (
          <div key={g.heading}>
            <p className="pb-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-muted">
              {t(g.heading)}
            </p>
            <ul className="space-y-1">
              {g.items.map((i) => (
                <li key={i.href} className="flex items-center gap-2.5 text-[14px] text-ink">
                  <span className="text-muted">{i.icon}</span>
                  {t(i.label)}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
