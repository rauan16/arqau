"use client";

import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import KeepLanguageLink from "@/components/app/KeepLanguageLink";
import { useText, useTranslation } from "@/lib/language-context";
import { AccessLink } from "./parts";

/** The sections of the page, for the menu and the footer. */
export function useSections(): [string, string][] {
  const tx = useText();
  return [
    ["#problem", tx("Problem", "Проблема")],
    ["#research", tx("Research", "Исследование")],
    ["#solution", tx("Solution", "Решение")],
    ["#how-it-works", tx("Early pay", "Досрочная выплата")],
    ["#employers", tx("For companies", "Компаниям")],
    ["#pricing", tx("Access", "Доступ")],
    ["#faq", tx("FAQ", "Вопросы")],
  ];
}

/** EN / RU as plain text, the way the hero layout sets it. */
function Languages() {
  const { locale, setLocale } = useTranslation();
  return (
    <div className="flex items-center text-[15px] font-medium tracking-[0.06em]">
      {(["en", "ru"] as const).map((code, index) => (
        <span key={code} className="flex items-center">
          {index > 0 && <span aria-hidden="true" className="text-ink-soft">/</span>}
          <button type="button" aria-pressed={locale === code} onClick={() => setLocale(code)} className={`min-h-11 min-w-11 cursor-pointer transition-colors hover:text-ink ${locale === code ? "font-semibold text-ink" : "text-ink-soft"}`}>
            {code.toUpperCase()}
          </button>
        </span>
      ))}
    </div>
  );
}

export default function Navbar() {
  const tx = useText();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const links = useSections();
  const login = (className: string) => <KeepLanguageLink href="/login" className={className}>{tx("Log in", "Войти")}</KeepLanguageLink>;

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 24);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  // Over the hero the bar is only the wordmark and the actions. The sections join it once the page moves.
  const solid = scrolled || open;
  return (
    <header className={`fixed inset-x-0 top-0 z-50 border-b transition-colors ${solid ? "border-border bg-cream" : "border-transparent"}`} onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); }}>
      <div className={`land-wrap flex items-center justify-between gap-6 transition-[height] motion-reduce:transition-none ${solid ? "h-16" : "h-16 lg:h-[88px]"}`}>
        <a href="#top" onClick={() => setOpen(false)} className="py-2 text-[24px] font-medium leading-none tracking-[0.26em]">ARQAU</a>
        <nav aria-label={tx("Main", "Главное меню")} className={`hidden items-center gap-6 transition-opacity focus-within:pointer-events-auto focus-within:opacity-100 xl:flex ${solid ? "" : "pointer-events-none opacity-0"}`}>
          {links.map(([href, label]) => <a key={href} href={href} className="whitespace-nowrap py-3 text-[15px] font-medium text-ink-soft transition-colors hover:text-ink">{label}</a>)}
        </nav>
        <div className="flex items-center gap-2 md:gap-4">
          <Languages />
          {login("hidden py-3 text-[15px] font-medium transition-colors hover:text-orange-dark md:inline")}
          <span className="hidden md:block"><AccessLink short className="btn-primary btn-small whitespace-nowrap" /></span>
          <button
            type="button" className="-mr-2 flex h-11 w-11 cursor-pointer items-center justify-center xl:hidden" aria-expanded={open} aria-controls="landing-menu"
            aria-label={open ? tx("Close menu", "Закрыть меню") : tx("Open menu", "Открыть меню")} onClick={() => setOpen(!open)}
          >
            {open ? <X size={24} strokeWidth={1.75} /> : <Menu size={24} strokeWidth={1.75} />}
          </button>
        </div>
      </div>
      {open && (
        <div id="landing-menu" className="land-wrap max-h-[calc(100dvh-64px)] overflow-y-auto border-t border-border bg-cream pb-8 xl:hidden">
          <nav aria-label={tx("Main", "Главное меню")} className="flex flex-col divide-y divide-border">
            {links.map(([href, label]) => <a key={href} href={href} onClick={() => setOpen(false)} className="py-4 text-[20px] font-semibold">{label}</a>)}
            {login("py-4 text-[20px] font-semibold text-ink-soft md:hidden")}
          </nav>
          <AccessLink className="btn-primary mt-4 w-full md:!hidden" />
        </div>
      )}
    </header>
  );
}
