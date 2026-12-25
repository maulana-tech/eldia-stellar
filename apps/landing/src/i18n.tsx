"use client";

import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { MESSAGES } from "./messages";

/**
 * The page's words in each language, keyed by the English, the same six languages as the app's
 * settings page. A string not in `messages.ts` yet shows in English. The choice is kept in this
 * browser; the first visit follows the browser's own language when it is one of these.
 *
 * Every translation is a draft. Lana picks the words, in every language.
 */
export const LANGS = [
  { code: "en", name: "English", short: "EN" },
  { code: "zh", name: "中文（简体）", short: "中文" },
  { code: "id", name: "Bahasa Indonesia", short: "ID" },
  { code: "ja", name: "日本語", short: "日本語" },
  { code: "ko", name: "한국어", short: "한국어" },
  { code: "fr", name: "Français", short: "FR" },
] as const;

export type Lang = (typeof LANGS)[number]["code"];

const KEY = "eldia.landing.lang.v1";

const isLang = (s: string | null): s is Lang => LANGS.some((l) => l.code === s);

export type T = (text: string, vars?: Record<string, string | number>) => string;

export function translate(lang: Lang, text: string, vars?: Record<string, string | number>) {
  const out = lang === "en" ? text : (MESSAGES[lang][text] ?? text);
  return vars
    ? out.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m))
    : out;
}

const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void; t: T }>({
  lang: "en",
  setLang: () => {},
  t: (text, vars) => translate("en", text, vars),
});

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");

  useEffect(() => {
    const saved = localStorage.getItem(KEY);
    if (isLang(saved)) {
      setLangState(saved);
      return;
    }
    const browser = navigator.language.slice(0, 2).toLowerCase();
    if (isLang(browser)) setLangState(browser);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang === "zh" ? "zh-Hans" : lang;
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    localStorage.setItem(KEY, l);
    setLangState(l);
  }, []);

  const t = useCallback<T>((text, vars) => translate(lang, text, vars), [lang]);

  return <Ctx.Provider value={{ lang, setLang, t }}>{children}</Ctx.Provider>;
}

export const useLang = () => useContext(Ctx);
export const useT = () => useContext(Ctx).t;
