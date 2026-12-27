"use client";

import { useState } from "react";
import { useText } from "@/lib/language-context";
import { SAMPLE_MONTH } from "@/lib/sampleMonth";
import AskArqau from "./AskArqau";
import { Badge, ScreenPicture, Title } from "./parts";
import SafeToSpendSteps from "./SafeToSpendSteps";
import VideoSection from "./VideoSection";
import WhatIfSection from "./WhatIfSection";

/** One month, set with the sliders, answers everything below: the amount, the purchase and the questions. */
export default function SolutionSection() {
  const tx = useText();
  const [month, setMonth] = useState(SAMPLE_MONTH);
  const together = [
    [tx("AI Financial Assistant", "Финансовый ИИ-ассистент"), tx("Explains your month and answers in your own words.", "Объясняет ваш месяц и отвечает на вопросы простыми словами.")],
    [tx("Safe to Spend", "Можно потратить"), tx("One amount, after bills, budgets, goals and a reserve.", "Одна сумма после счетов, бюджетов, целей и резерва.")],
    [tx("Earned Wage Access", "Доступ к заработанному"), tx("A request for wages already earned. The employer approves and pays.", "Запрос уже заработанной зарплаты. Одобряет и платит работодатель.")],
  ];
  return (
    <section id="solution" className="land-section land-dark land-glow">
      <div className="land-wrap">
        <div className="grid items-end gap-x-16 gap-y-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <div>
            <Badge>{tx("Our solution", "Наше решение")}</Badge>
            <Title className="lg:!text-[clamp(40px,4.2vw,64px)]" first={tx("One assistant for the", "Один ассистент")} second={tx("whole month", "на весь месяц")} />
          </div>
          <p className="land-lead">{tx(
            "ARQAU looks at income, spending and upcoming bills, shows what is safe to spend, and lets you request wages you have already earned.",
            "ARQAU учитывает доходы, расходы и будущие платежи, показывает, сколько можно потратить, и позволяет запросить уже заработанное.",
          )}</p>
        </div>

        <div className="mt-10 lg:mt-14">
          <VideoSection>
            <ScreenPicture
              desktop="dashboard" phone="home-phone" sizes="(min-width: 1440px) 1440px, 95vw"
              className="aspect-[4/5] w-full rounded-[24px] object-cover object-top md:aspect-video"
              alt={tx("Employee dashboard of ARQAU: safe to spend, expenses, bills, budgets and goals.", "Кабинет сотрудника ARQAU: сколько можно потратить, расходы, счета, бюджеты и цели.")}
            />
          </VideoSection>
        </div>

        <div className="mt-16 lg:mt-24">
          <h3 className="land-h2">{tx("Try it on", "Попробуйте")} <span className="land-accent">{tx("a sample month", "на примере месяца")}</span></h3>
          <p className="land-lead mt-3">{tx("Move the sliders. The amount, the purchase and the answers follow. Nothing is saved.", "Двигайте ползунки: меняются сумма, ответ о покупке и ответы ассистента. Ничего не сохраняется.")}</p>
          <div className="mt-8 grid gap-5">
            <SafeToSpendSteps month={month} onChange={setMonth} />
            <div className="grid gap-5 lg:grid-cols-2"><WhatIfSection month={month} /><AskArqau month={month} /></div>
          </div>
        </div>

        <ul className="mt-14 grid gap-x-10 gap-y-6 md:grid-cols-3">
          {together.map(([name, text]) => <li key={name} className="border-t-2 border-[#ed5c18] pt-4"><h3 className="text-[20px] font-semibold tracking-[-0.02em]">{name}</h3><p className="land-text mt-1.5">{text}</p></li>)}
        </ul>
      </div>
    </section>
  );
}
