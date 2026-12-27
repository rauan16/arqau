"use client";

import { landingFacts } from "@/lib/landingFacts";
import { useLocale, useText } from "@/lib/language-context";
import { Badge, Title } from "./parts";

/** Why the project exists, in the founder's own words. No photo and no biography. */
export default function AboutSection() {
  const tx = useText();
  const locale = useLocale();
  const { name, role, why } = landingFacts.founder;
  return (
    <section id="about" className="land-section land-dark land-ember">
      <div className="land-wrap grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        <div>
          <Badge>{tx("Why ARQAU exists", "Зачем нужен ARQAU")}</Badge>
          <Title first={tx("Enough income can still come", "Дохода хватает, но он приходит")} second={tx("too late", "слишком поздно")} />
        </div>
        <div>
          <blockquote className="text-[clamp(21px,1.95vw,29px)] font-medium leading-[1.45] tracking-[-0.02em] text-pretty">{why[locale]}</blockquote>
          <p className="mt-6 text-[17px] text-white/75"><b className="font-semibold text-white">{name[locale]}</b>, {role[locale].toLowerCase()} {tx("of ARQAU", "ARQAU")}</p>
          <div className="mt-10 border-t border-white/20 pt-7">
            <h3 className="text-[16px] font-medium text-[#ff9058]">{tx("Our mission", "Наша миссия")}</h3>
            <p className="mt-2 max-w-[52ch] text-[19px] leading-[1.5]">{tx(
              "Help people reach payday with a clear picture of their money, and with access to what they have already earned.",
              "Чтобы человек доходил до зарплаты с ясной картиной своих денег и с доступом к уже заработанному.",
            )}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
