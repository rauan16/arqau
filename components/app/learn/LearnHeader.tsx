"use client";

import { usePathname } from "next/navigation";
import BrandLogo from "@/components/ui/BrandLogo";
import { useText } from "@/lib/language-context";
import KeepLanguageLink from "../KeepLanguageLink";
import LanguageSwitcher from "../LanguageSwitcher";

export default function LearnHeader() {
  const tx = useText();
  const path = usePathname();
  const links: [string, string][] = [["/learn/course", tx("Stories", "Истории")], ["/learn/teachers", tx("For teachers", "Учителям")]];
  return (
    <header className="border-b border-border print:hidden">
      <div className="land-wrap flex h-16 items-center justify-between gap-3">
        <KeepLanguageLink href="/learn" className="flex items-center gap-2.5 rounded-control text-lead font-bold"><BrandLogo alt="ARQAU" size={40} /><span className="max-sm:sr-only">Practice</span></KeepLanguageLink>
        <div className="flex items-center gap-1 sm:gap-3">
          <nav aria-label={tx("Practice", "Практика")} className="flex">
            {links.map(([href, name]) => <KeepLanguageLink key={href} href={href} aria-current={path === href ? "page" : undefined} className={`flex min-h-11 items-center px-2 text-label font-semibold sm:px-3 sm:text-body ${path === href ? "text-ink underline decoration-orange decoration-2 underline-offset-8" : "text-ink-soft hover:text-ink"}`}>{name}</KeepLanguageLink>)}
          </nav>
          <LanguageSwitcher />
        </div>
      </div>
    </header>
  );
}
