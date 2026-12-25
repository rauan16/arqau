"use client";

import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from "react";
import { usePathname } from "next/navigation";
import { locales, Locale } from "@/lib/i18n";

type LanguageContextValue = {
  locale: Locale;
  /** The visitor's own choice; null while the page's default is shown. */
  chosen: Locale | null;
  setLocale: (locale: Locale) => void;
  t: typeof locales.en;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

const STORAGE_KEY = "arqau-locale";
/** Written by LanguageSync as `<user id>:<locale>`. */
export const SYNCED_KEY = "arqau-locale-synced";

/** First-time visitors see these pages in Russian and all others in English. */
const RUSSIAN_FIRST = ["/login", "/signup", "/invite", "/invite/register", "/onboarding"];

/** People who used ARQAU without touching the switch have no saved choice, only the language that was synced. */
function savedLocale(): Locale | null {
  const saved = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(SYNCED_KEY)?.split(":").pop();
  return saved === "en" || saved === "ru" ? saved : null;
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [chosen, setChosen] = useState<Locale | null>(null);
  const locale = chosen ?? (RUSSIAN_FIRST.includes(pathname ?? "") ? "ru" : "en");

  // This client-only initialization avoids hydration mismatch while preserving the saved locale.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setChosen(savedLocale());
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  function setLocale(value: Locale) {
    setChosen(value);
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY, value);
    }
  }

  return (
    <LanguageContext.Provider value={{ locale, chosen, setLocale, t: locales[locale] as typeof locales.en }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useTranslation() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useTranslation must be used within LanguageProvider");
  return ctx;
}

/** Picks the text for the current language: `tx("Save", "Сохранить")`. */
export function useText() {
  const locale = useLocale();
  return useCallback((en: string, ru: string) => (locale === "ru" ? ru : en), [locale]);
}

export function useLocale() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useLocale must be used within LanguageProvider");
  return ctx.locale;
}
