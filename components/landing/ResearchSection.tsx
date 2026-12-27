"use client";

import { ArrowRight } from "lucide-react";
import { landingFacts } from "@/lib/landingFacts";
import { useText } from "@/lib/language-context";
import { Badge, Pending, Title } from "./parts";

/**
 * Findings of the customer discovery notes of 26 November 2026, in our words. The notes hold no literal quotations,
 * so there are none here, and people and companies are named by role only.
 */
export default function ResearchSection() {
  const tx = useText();
  const { interviews, restaurants } = landingFacts;
  const people = [
    tx("HR managers and HR representatives of companies", "HR-менеджеры и HR-представители компаний"),
    tx("HR of an organisation with about 80 employees", "HR организации, где около 80 сотрудников"),
    tx("HR in event management", "HR в сфере организации мероприятий"),
    tx("Industry specialists", "Специалисты отрасли"),
  ];
  const findings = [
    [
      tx("A payment can fall due before the wages arrive, even when the monthly income is enough.", "Платёж может прийти раньше зарплаты, даже когда месячного дохода хватает."),
      tx("Safe to spend sets upcoming bills aside first.", "«Можно потратить» сначала откладывает деньги на будущие платежи."),
    ],
    [
      tx("Taking wages early can lead to the next shortage.", "Ранняя выплата может привести к новой нехватке."),
      tx("What if and the plan for the month stand next to the request.", "Рядом с запросом есть «Что если» и план на месяц."),
    ],
    [
      tx("Some people prefer one payment a month and plan from the full amount.", "Часть людей предпочитает одну выплату в месяц и планирует от полной суммы."),
      tx("Early pay is optional. Without a request, payday stays as it was.", "Ранняя выплата только по желанию. Без запроса день зарплаты не меняется."),
    ],
    [
      tx("A small organisation managed rare requests by hand. Chains of cafés and shops were named as a better fit.", "Небольшая организация справлялась с редкими просьбами вручную. Более подходящими назвали сети кафе и магазинов."),
      tx("We start with frontline teams that work in shifts.", "Начинаем с линейных команд, которые работают по сменам."),
    ],
  ];
  const outreach = restaurants && [
    [restaurants.contacted, tx("messages sent", "обращений отправлено")],
    [restaurants.replied, tx("replies received", "ответов получено")],
    [restaurants.interviewed, tx("interviews held", "интервью проведено")],
  ] as const;
  return (
    <section id="research" className="land-section bg-canvas">
      <div className="land-wrap">
        <div className="rounded-[28px] border border-border bg-white p-6 sm:p-10 lg:p-14">
          <Badge>{tx("Customer research", "Исследование")}</Badge>
          <Title first={tx("We asked", "Сначала спросили,")} second={tx("before we built", "потом строили")} />
          <div className="mt-10 grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
            {interviews !== null && (
              <div>
                <p className="text-[clamp(104px,13vw,208px)] font-semibold leading-[0.8] tracking-[-0.07em] text-orange numbers">{interviews}+</p>
                <p className="mt-6 max-w-[24ch] text-[clamp(20px,1.6vw,24px)] font-semibold leading-[1.3] tracking-[-0.02em]">{tx("interviews with HR and industry specialists", "интервью с HR и специалистами отрасли")}</p>
              </div>
            )}
            <div className="self-end">
              <h3 className="land-h3">{tx("Who we talked to", "С кем мы говорили")}</h3>
              <ul className="mt-4 divide-y divide-border border-y border-border text-[17px]">{people.map((item) => <li key={item} className="py-3.5">{item}</li>)}</ul>
            </div>
          </div>

          <h3 className="mt-14 text-[clamp(24px,2vw,30px)] font-semibold leading-tight tracking-[-0.03em] lg:mt-20">{tx("What we heard, and what it changed", "Что мы услышали и что изменили")}</h3>
          <ol className="mt-6 grid gap-4 md:grid-cols-2">
            {findings.map(([heard, changed]) => (
              <li key={heard} className="flex flex-col rounded-[20px] bg-canvas p-6 sm:p-7">
                <p className="flex-1 text-[19px] font-semibold leading-[1.4] tracking-[-0.015em]">{heard}</p>
                <p className="mt-6 flex gap-3 border-t border-border pt-5 text-[16px] leading-[1.5] text-ink-soft"><ArrowRight size={20} strokeWidth={1.75} aria-hidden="true" className="mt-0.5 shrink-0 text-orange" />{changed}</p>
              </li>
            ))}
          </ol>

          {outreach && (
            <div className="mt-10">
              <h3 className="land-h3">{tx("Restaurants and cafés", "Рестораны и кафе")}</h3>
              <dl className="mt-4 grid gap-6 border-t border-border pt-6 sm:grid-cols-3">
                {outreach.map(([value, label]) => <div key={label} className="flex flex-col-reverse"><dt className="land-text">{label}</dt><dd className="text-[40px] font-semibold leading-tight tracking-[-0.04em] numbers">{value}</dd></div>)}
              </dl>
            </div>
          )}
          {!outreach && <Pending className="mt-8">Restaurants and cafés. Needed: how many were contacted, how many replied, how many interviews were held. Set restaurants in lib/landingFacts.ts.</Pending>}

          <p className="land-text mt-10 max-w-[78ch]">{tx(
            "These are conversations, not a survey, so we give no percentages. Still being tested: whether employers will pay for ARQAU, and whether AI explanations help more than the calculation alone.",
            "Это разговоры, а не опрос, поэтому процентов здесь нет. Ещё проверяем, готовы ли работодатели платить за ARQAU и помогают ли объяснения ИИ больше обычного расчёта.",
          )}</p>
        </div>
      </div>
    </section>
  );
}
