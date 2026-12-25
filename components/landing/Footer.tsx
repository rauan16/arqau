"use client";

import KeepLanguageLink from "@/components/app/KeepLanguageLink";
import { useTranslation } from "@/lib/language-context";
import BrandLogo from "@/components/ui/BrandLogo";

const footerLink = "text-[13.5px] text-ink-soft transition-colors hover:text-orange-dark focus-ring";

export default function Footer() {
  const { t } = useTranslation();
  const l = t.landing;

  const columns = [
    {
      title: l.footerProduct,
      links: [
        { label: l.footerFeatures, href: "#product" },
        { label: t.nav.pricing, href: "#pricing" },
        { label: l.footerIntegrations, href: "#faq" },
      ],
    },
    {
      title: l.footerCompany,
      links: [
        { label: t.nav.about, href: "#about" },
        { label: l.footerContact, href: "/signup" },
      ],
    },
    { title: l.footerLegal, links: [] as { label: string; href: string }[] },
  ];

  return (
    <footer className="border-t border-border bg-cream">
      <div className="container-arqau py-10 sm:py-12 lg:py-14">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-[1.5fr_repeat(3,1fr)] lg:gap-8">
          <div>
            <div className="flex items-center gap-2.5">
              <BrandLogo size={48} />
              <span className="text-[20px] font-extrabold tracking-[-0.02em] text-ink">{t.brand}</span>
            </div>
            <p className="mt-4 max-w-[260px] text-[14px] leading-relaxed text-ink-soft">{l.footerTagline}</p>
          </div>

          {columns.map((col) => (
            <div key={col.title}>
              <p className="mb-3 text-[13px] font-bold text-ink">{col.title}</p>
              {col.links.length > 0 ? (
                <ul className="space-y-3">
                  {col.links.map((link) => (
                    <li key={link.label}>
                      {link.href.startsWith("#")
                        ? <a href={link.href} className={footerLink}>{link.label}</a>
                        : <KeepLanguageLink href={link.href} className={footerLink}>{link.label}</KeepLanguageLink>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[13px] leading-relaxed text-ink-muted">{l.footerLegalNote}</p>
              )}
            </div>
          ))}
        </div>

        <div className="mt-10 border-t border-border pt-6 text-[12px] text-ink-muted">{l.footerRights}</div>
      </div>
    </footer>
  );
}
