"use client";

import { useTranslation } from "@/lib/language-context";

/** Also used by the landing page, so the application look applies only inside `data-ui="app"`. */
export default function LanguageSwitcher() {
  const { locale, setLocale } = useTranslation();

  return (
    <div className="flex items-center gap-1 rounded-full border border-ink/[0.1] bg-cream/80 p-0.5 in-data-[ui=app]:rounded-control in-data-[ui=app]:border-border-strong in-data-[ui=app]:bg-canvas">
      {(["en", "ru"] as const).map((code) => (
        <button
          key={code}
          type="button"
          aria-pressed={locale === code}
          onClick={() => setLocale(code)}
          className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors in-data-[ui=app]:min-h-8 in-data-[ui=app]:min-w-9 in-data-[ui=app]:pointer-coarse:min-h-11 in-data-[ui=app]:pointer-coarse:min-w-11 in-data-[ui=app]:rounded-[6px] in-data-[ui=app]:px-2 in-data-[ui=app]:text-caption in-data-[ui=app]:font-semibold ${
            locale === code ? "bg-orange text-ink in-data-[ui=app]:bg-ink in-data-[ui=app]:text-cream" : "text-ink-soft hover:text-ink"
          }`}
        >
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
