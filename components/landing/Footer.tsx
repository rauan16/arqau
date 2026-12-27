"use client";

import KeepLanguageLink from "@/components/app/KeepLanguageLink";
import BrandLogo from "@/components/ui/BrandLogo";
import { landingFacts } from "@/lib/landingFacts";
import { useText } from "@/lib/language-context";
import { useSections } from "./Navbar";

export default function Footer() {
  const tx = useText();
  const sections = useSections();
  const { contactEmail, privacyPolicy } = landingFacts;
  const link = "inline-flex min-h-11 items-center hover:text-orange-dark hover:underline sm:min-h-9";
  const head = "mb-2 font-semibold";
  return (
    <footer className="bg-canvas">
      <div className="land-wrap grid gap-x-12 gap-y-10 py-14 text-[15px] sm:grid-cols-2 lg:grid-cols-12">
        <div className="lg:col-span-3">
          <div className="-ml-3 flex items-center gap-0.5"><BrandLogo size={48} className="mix-blend-multiply" /><span className="text-[20px] font-bold tracking-[-0.01em]">ARQAU</span></div>
          <p className="mt-2 max-w-[40ch] leading-[1.6] text-ink-soft">{tx("Financial well-being for employees and employers in Kazakhstan. An early version, built for ForgeHacks.", "Финансовое благополучие для сотрудников и работодателей Казахстана. Ранняя версия, создана для ForgeHacks.")}</p>
        </div>
        <nav aria-label={tx("Footer", "Нижнее меню")} className="lg:col-span-4">
          <p className={head}>{tx("On this page", "На этой странице")}</p>
          <ul className="grid grid-cols-2 gap-x-6 text-ink-soft">{sections.map(([href, label]) => <li key={href}><a href={href} className={link}>{label}</a></li>)}</ul>
        </nav>
        <div className="lg:col-span-2">
          <p className={head}>{tx("Start", "Начать")}</p>
          <ul className="text-ink-soft">
            <li><KeepLanguageLink href="/demo" className={link}>{tx("Demo", "Демо")}</KeepLanguageLink></li>
            <li><KeepLanguageLink href="/signup" className={link}>{tx("Early access", "Ранний доступ")}</KeepLanguageLink></li>
            <li><KeepLanguageLink href="/login" className={link}>{tx("Log in", "Войти")}</KeepLanguageLink></li>
          </ul>
        </div>
        <div className="lg:col-span-3">
          <p className={head}>{tx("Contact and legal", "Контакты и документы")}</p>
          <ul className="text-ink-soft">
            {contactEmail && <li><a href={`mailto:${contactEmail}`} className={`${link} break-all`}>{contactEmail}</a></li>}
            {privacyPolicy && <li><KeepLanguageLink href={privacyPolicy} className={link}>{tx("Privacy policy", "Политика конфиденциальности")}</KeepLanguageLink></li>}
          </ul>
        </div>
      </div>
      <div className="land-wrap"><p className="border-t border-border-strong py-6 text-body text-ink-soft">© 2026 ARQAU{!privacyPolicy && tx(". Legal documents are being prepared.", ". Правовые документы готовятся.")}</p></div>
    </footer>
  );
}
