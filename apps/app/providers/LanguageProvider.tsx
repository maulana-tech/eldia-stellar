"use client";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { isLang, type Lang, translate } from "../lib/i18n/messages";

/** This device's language, kept in the browser like the sidebar's state. */
export const LANG_KEY = "eldia.lang.v1";

type Ctx = { lang: Lang; setLang: (lang: Lang) => void };
const LanguageContext = createContext<Ctx>({ lang: "en", setLang: () => {} });

/**
 * The chosen language. The server renders English, and the stored choice is read after mount
 * (through a frame, as the clock is), so the first HTML never disagrees with what hydrates.
 */
export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const stored = localStorage.getItem(LANG_KEY);
      if (isLang(stored)) setLangState(stored);
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    // Screen readers and the browser's own font fallback for Chinese, Japanese and Korean go by it.
    document.documentElement.lang = lang === "zh" ? "zh-Hans" : lang;
  }, [lang]);
  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    localStorage.setItem(LANG_KEY, next);
  }, []);
  return <LanguageContext.Provider value={{ lang, setLang }}>{children}</LanguageContext.Provider>;
}

export const useLanguage = () => useContext(LanguageContext);

/** `t("Overview")`: the English text in the chosen language. */
export function useT() {
  const { lang } = useLanguage();
  return useCallback(
    (text: string, vars?: Record<string, string | number>) => translate(lang, text, vars),
    [lang],
  );
}
