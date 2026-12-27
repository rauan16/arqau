"use client";

import { landingFacts } from "@/lib/landingFacts";
import { useText } from "@/lib/language-context";
import { Pending } from "./parts";

/** Findings from the customer discovery notes of 26 November 2026. No counts, names or quotations: see lib/landingFacts.ts. */
export default function LearnedSection() {
  const tx = useText();
  const { hrInterviews } = landingFacts;
  const findings = [
    [
      tx("A gap can appear even when the monthly income is enough: a payment falls due before the wages arrive.", "Денег может не хватить и при достаточном доходе: платёж приходит раньше зарплаты."),
      tx("Safe to spend sets unpaid bills aside before it shows a free amount.", "«Можно потратить» сначала откладывает деньги на неоплаченные счета."),
    ],
    [
      tx("Taking wages early can lead to the next shortage and become a cycle.", "Досрочная выплата может привести к новой нехватке и превратиться в замкнутый круг."),
      tx("Early pay comes together with What if and a monthly plan. We do not offer it alone.", "Досрочная выплата идёт вместе с «Что если» и планом на месяц. Отдельно мы её не предлагаем."),
    ],
    [
      tx("Some people prefer one payment a month and plan from the full amount.", "Часть людей предпочитает одну выплату в месяц и планирует от полной суммы."),
      tx("Early pay is optional. Without a request, payday stays as it was.", "Досрочная выплата по желанию. Без запроса день зарплаты не меняется."),
    ],
    [
      tx("A small organisation with rare requests managed them by hand. Chains with many frontline workers were named as a better fit.", "Небольшая организация справлялась с редкими просьбами вручную. Более подходящими называли сети с большим числом линейных сотрудников."),
      tx("We start with restaurants and other shift-based employers.", "Мы начинаем с ресторанов и других работодателей со сменным графиком."),
    ],
  ];
  return (
    <section id="research" className="land-section bg-canvas">
      <div className="container-arqau">
        <div className="grid gap-x-16 gap-y-4 lg:grid-cols-12">
          <h2 className="land-h2 lg:col-span-6">{tx("What interviews taught us", "Чему нас научили интервью")}</h2>
          <div className="lg:col-span-6">
            <p className="text-[18px] leading-[1.6] text-ink-soft">
              {hrInterviews !== null && <b className="text-ink">{tx(`Interviews with HR specialists: ${hrInterviews}. `, `Интервью с HR-специалистами: ${hrInterviews}. `)}</b>}
              {tx(
                "We asked HR people and other specialists how employees cope between paydays, how companies handle advances and what worries them about paying early. These are findings from individual conversations up to November 2026, not a survey, so we give no percentages.",
                "Мы спрашивали HR и других специалистов, как сотрудники справляются между зарплатами, как компании решают вопрос с авансами и что их беспокоит в досрочных выплатах. Это выводы из отдельных разговоров до ноября 2026 года, а не опрос, поэтому процентов здесь нет.",
              )}
            </p>
            {hrInterviews === null && (
              <Pending className="mt-5">
                Number of HR interviews. The discovery document says “more than 20” but also asks for a list of respondents without duplicates.
                Needed: that list (date, role, company), then set hrInterviews in lib/landingFacts.ts. “X of N named this problem” needs answers counted per person.
              </Pending>
            )}
          </div>
        </div>
        <table className="mt-12 w-full text-left max-md:block">
          <thead className="max-md:sr-only">
            <tr className="border-b border-ink text-[16px]">
              <th scope="col" className="w-1/2 pb-3 pr-8 font-semibold">{tx("What we heard", "Что мы услышали")}</th>
              <th scope="col" className="pb-3 pl-8 font-semibold">{tx("How ARQAU answers it", "Как на это отвечает ARQAU")}</th>
            </tr>
          </thead>
          <tbody className="max-md:block max-md:border-t max-md:border-ink">
            {findings.map(([heard, answer]) => (
              <tr key={heard} className="border-b border-border align-top text-[18px] leading-[1.5] max-md:block max-md:py-5">
                <td className="font-semibold max-md:block md:py-6 md:pr-8">{heard}</td>
                <td className="text-ink-soft max-md:mt-3 max-md:block max-md:border-l-2 max-md:border-orange max-md:pl-4 md:py-6 md:pl-8">{answer}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-8 max-w-[80ch] text-[16px] leading-[1.6] text-ink-soft">
          <b className="text-ink">{tx("Still to be tested: ", "Ещё предстоит проверить: ")}</b>
          {tx(
            "whether employers will pay for ARQAU, whether it affects hiring and retention, and whether AI explanations help more than the calculation alone.",
            "готовы ли работодатели платить за ARQAU, влияет ли он на найм и удержание и помогают ли объяснения ИИ больше, чем сам расчёт.",
          )}
        </p>
      </div>
    </section>
  );
}
