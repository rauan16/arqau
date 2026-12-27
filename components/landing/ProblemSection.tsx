"use client";

import { CalendarClock, ClipboardList, WalletCards } from "lucide-react";
import { useText } from "@/lib/language-context";
import { Badge, Title } from "./parts";

const SURVEY = "https://demos.kz/opros-bolee-70-kazaxstancev-imeiut-kredity-ili-zaimy-1";

export default function ProblemSection() {
  const tx = useText();
  const problems = [
    {
      Icon: CalendarClock, who: tx("Before payday", "До зарплаты"), title: tx("Bills come before the money does", "Платежи приходят раньше денег"),
      text: tx(
        "Rent, a repair or a doctor's visit can fall due before payday, even when the monthly income is enough. What is left is to wait or borrow.",
        "Аренда, ремонт или врач могут понадобиться до зарплаты, даже если дохода на месяц хватает. Остаётся ждать или занимать.",
      ),
    },
    {
      Icon: WalletCards, who: tx("Every day", "Каждый день"), title: tx("A balance does not say what is free", "Остаток не говорит, сколько свободно"),
      text: tx(
        "Part of it already belongs to rent, bills and goals. Without that picture it is easy to spend money that is needed next week.",
        "Часть денег уже нужна на аренду, счета и цели. Без этой картины легко потратить то, что понадобится через неделю.",
      ),
    },
    {
      Icon: ClipboardList, who: tx("At the employer", "У работодателя"), title: tx("Every advance is a manual decision", "Каждый аванс решают вручную"),
      text: tx(
        "Someone has to work out what the person has earned, agree the amount and record it. Mid-month that is hard to do fairly.",
        "Нужно понять, сколько человек заработал, согласовать сумму и всё записать. В середине месяца трудно сделать это справедливо.",
      ),
    },
  ];
  return (
    <section id="problem" className="land-section bg-canvas !pb-0">
      <div className="land-wrap">
        <Badge>{tx("The problem", "Проблема")}</Badge>
        <Title className="lg:!text-[clamp(40px,4.2vw,64px)]" first={tx("The month is long.", "Месяц длинный.")} second={tx("Payday is one day.", "Зарплата в один день.")} />
        <ul className="mt-10 grid gap-4 lg:mt-14 lg:grid-cols-3 lg:gap-5">
          {problems.map(({ Icon, who, title, text }) => (
            <li key={title} className="land-card flex flex-col sm:!p-8">
              <div className="flex items-center gap-4">
                <span aria-hidden="true" className="land-icon"><Icon size={24} strokeWidth={1.75} /></span>
                <p className="text-[16px] font-medium text-orange-dark">{who}</p>
              </div>
              <h3 className="mt-8 text-[clamp(24px,2vw,30px)] font-semibold leading-[1.18] tracking-[-0.03em] text-balance lg:mt-12">{title}</h3>
              <p className="land-text mt-4">{text}</p>
            </li>
          ))}
        </ul>
        <p className="land-note mt-6 max-w-[96ch]">
          {tx(
            "In a phone survey of 1,100 adults in Kazakhstan, 17.4% named lack of money before payday among their reasons for a loan. ",
            "В телефонном опросе 1100 взрослых в Казахстане 17,4% назвали нехватку денег до зарплаты среди причин кредита или займа. ",
          )}
          <a href={SURVEY} target="_blank" rel="noreferrer" className="land-link">{tx("Demoscope, May 2026", "Demoscope, май 2026 года")}</a>
        </p>
      </div>
    </section>
  );
}
