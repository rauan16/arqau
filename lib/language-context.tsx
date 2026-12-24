"use client";

import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from "react";
import { locales, Locale } from "@/lib/i18n";

type LanguageContextValue = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: typeof locales.en;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

const STORAGE_KEY = "arqau-locale";

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("en");

  // This client-only initialization avoids hydration mismatch while preserving the saved locale.
  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "en" || stored === "ru") {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLocaleState(stored);
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  function setLocale(value: Locale) {
    setLocaleState(value);
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY, value);
    }
  }

  return (
    <LanguageContext.Provider value={{ locale, setLocale, t: locales[locale] as typeof locales.en }}>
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
