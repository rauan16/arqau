"use client";

import Image from "next/image";
import { Handshake, ShieldCheck, Wallet } from "lucide-react";
import { landingFacts } from "@/lib/landingFacts";
import { useLocale, useText } from "@/lib/language-context";
import { Badge, Title } from "./parts";

/** 2nd.png: the photo on the left, the story and three reasons on the right. The words are the founder's own. */
export default function AboutSection() {
  const tx = useText();
  const locale = useLocale();
  const { name, role, why } = landingFacts.team[0];
  if (!why) return null;
  const reasons = [
    { Icon: Wallet, title: tx("Clear money", "Ясность"), text: tx("An employee sees what is free this month.", "Сотрудник видит, что свободно в этом месяце.") },
    { Icon: Handshake, title: tx("Fair terms", "Честные условия"), text: tx("The employer sets the limit and decides.", "Работодатель задаёт лимит и решает.") },
    { Icon: ShieldCheck, title: tx("Privacy", "Приватность"), text: tx("Personal spending stays personal.", "Личные траты остаются личными.") },
  ];
  return (
    <section id="about" className="land-section bg-cream">
      <div className="land-wrap grid items-center gap-10 lg:grid-cols-[minmax(0,1.16fr)_minmax(0,1fr)] lg:gap-16">
        <Image src="/landing/corridor.webp" alt="" width={938} height={701} sizes="(min-width: 1024px) 55vw, 100vw" className="aspect-[4/3] w-full rounded-[24px] object-cover lg:ml-[calc(var(--land-gutter)*-0.6)] lg:aspect-[938/760] lg:w-[calc(100%+var(--land-gutter)*0.6)] lg:max-w-none" />
        <div>
          <Badge>{tx("Why ARQAU exists", "Зачем нужен ARQAU")}</Badge>
          <Title className="lg:!text-[clamp(38px,3.7vw,58px)]" first={tx("Enough income can still come", "Дохода хватает, но он приходит")} second={tx("too late", "слишком поздно")} />
          <blockquote className="land-lead mt-6 !max-w-[54ch]">{why[locale]}</blockquote>
          <p className="mt-4 text-[16px]"><b className="font-semibold">{name[locale]}</b>, {role[locale].toLowerCase()}</p>
          <ul className="mt-8 grid gap-x-8 gap-y-6 border-t border-border-strong pt-7 sm:grid-cols-3">
            {reasons.map(({ Icon, title, text }) => (
              <li key={title}>
                <Icon size={34} strokeWidth={1.5} aria-hidden="true" className="text-orange" />
                <h3 className="mt-3 text-[17px] font-semibold leading-snug">{title}</h3><p className="mt-1 text-[15px] leading-[1.5] text-ink-soft">{text}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
