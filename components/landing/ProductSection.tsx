"use client";

import { useText } from "@/lib/language-context";
import { Shot, Title } from "./parts";
import WhatIfSection from "./WhatIfSection";

const PANEL = "(min-width: 1024px) 380px, 90vw";

function Feature({ title, children }: { title: string; children: React.ReactNode }) {
  return <><h3 className="land-h3">{title}</h3><p className="land-text mt-3 max-w-[48ch]">{children}</p></>;
}

export default function ProductSection() {
  const tx = useText();
  const answers = [
    [tx("ARQAU counts", "Считает ARQAU"), tx("Every figure comes from the person's own records.", "Каждая цифра берётся из записей самого человека.")],
    [tx("The AI explains", "Объясняет ИИ"), tx("It puts the result into plain words, in English or Russian.", "Он пересказывает результат простыми словами, на русском или английском.")],
    [tx("Wrong amounts are dropped", "Неверные суммы отбрасываются"), tx("If the AI names an amount that is not in the records, ARQAU shows its own calculation instead.", "Если ИИ называет сумму, которой нет в записях, ARQAU показывает собственный расчёт.")],
  ];
  return (
    <>
      <section id="product" className="land-section bg-canvas">
        <div className="land-wrap">
          <div className="grid items-end gap-x-12 gap-y-6 lg:grid-cols-12">
            <Title className="lg:col-span-7" first={tx("The whole month", "Весь месяц")} second={tx("on one screen", "на одном экране")} />
            <p className="land-lead lg:col-span-5">{tx(
              "Real screens of the version that works today, with a sample employee. You can open the same account in the demo.",
              "Настоящие экраны версии, которая работает сегодня, с вымышленным сотрудником. Тот же кабинет открыт в демо.",
            )}</p>
          </div>
          <div className="mt-14 grid gap-x-12 gap-y-8 lg:grid-cols-12">
            <Shot
              name="dashboard" sizes="(min-width: 1360px) 860px, 95vw" className="land-shot hidden md:block lg:col-span-8"
              alt={tx("Employee dashboard: 34,500 ₸ safe to spend, with expenses, unpaid bills, budgets, goals and a reserve.", "Кабинет сотрудника: можно потратить 34 500 ₸, видны расходы, неоплаченные счета, бюджеты, цели и резерв.")}
            />
            <div className="self-end lg:col-span-4">
              <Feature title={tx("Safe to spend", "«Можно потратить»")}>{tx(
                "The first thing on the screen is one amount and what it means per day. Right below: where the income goes and which bill comes next.",
                "Первое на экране — одна сумма и сколько это в день. Сразу под ней: куда уходит доход и какой счёт следующий.",
              )}</Feature>
            </div>
            <Shot name="home-phone" sizes="310px" alt={tx("Employee home screen on a phone.", "Главный экран сотрудника на телефоне.")} className="land-phone mx-auto max-h-[480px] max-w-[310px] md:hidden" />
          </div>
        </div>
      </section>

      <WhatIfSection />

      <section aria-label={tx("Assistant, early pay and budgets", "Ассистент, досрочная выплата и бюджеты")} className="land-section bg-canvas">
        <div className="land-wrap">
          <div className="grid gap-x-12 gap-y-12 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-6">
              <h3 className="land-h2">{tx("Ask in your own words", "Спросите своими словами")}</h3>
              <p className="land-lead mt-5">{tx(
                "“Can I afford a phone?” The financial assistant answers from recorded income, bills, budgets and goals.",
                "«Могу ли я купить телефон?» Финансовый ассистент отвечает по записанным доходам, счетам, бюджетам и целям.",
              )}</p>
              <dl className="mt-8 divide-y divide-border border-y border-border">
                {answers.map(([title, text]) => (
                  <div key={title} className="grid gap-x-8 gap-y-1 py-4 sm:grid-cols-[176px_1fr]">
                    <dt className="text-[16px] font-semibold leading-[1.6]">{title}</dt><dd className="land-text">{text}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-4 max-w-[60ch] text-body text-ink-soft">{tx(
                "The screen shows the fallback: when the AI is unavailable, ARQAU answers by itself and says so. Explanations, not financial advice.",
                "На экране запасной режим: когда ИИ недоступен, ARQAU отвечает сам и сообщает об этом. Это пояснения, а не финансовый совет.",
              )}</p>
            </div>
            <div className="h-[560px] overflow-hidden rounded-panel bg-orange pt-14 lg:col-span-6 lg:h-[640px]">
              <Shot
                name="assistant-phone" sizes="340px" className="land-phone mx-auto w-[min(340px,86%)]"
                alt={tx("Assistant answering whether a 50,000 ₸ phone is affordable: possible, but it uses 15,500 ₸ planned for goals.", "Ассистент отвечает, можно ли купить телефон за 50 000 ₸: можно, но придётся взять 15 500 ₸ из целей.")}
              />
            </div>
          </div>

          <div className="mt-20 grid gap-x-12 gap-y-16 lg:mt-28 lg:grid-cols-12">
            <div className="flex flex-col rounded-panel bg-cream p-6 sm:p-8 lg:col-span-5">
              <Feature title={tx("Earned wage access", "Досрочная выплата заработанного")}>{tx(
                "What is earned, what the company allows and what can be requested now. The employer reviews every request.",
                "Сколько заработано, сколько разрешает компания и сколько можно запросить сейчас. Каждый запрос рассматривает работодатель.",
              )}</Feature>
              <Shot name="wages-panel" sizes={PANEL} className="land-shot mx-auto mt-8 w-full max-w-[400px] lg:mt-auto" alt={tx("Get wages early: 195,000 ₸ available of 390,000 ₸ earned in 156 approved hours, with a request for 20,000 ₸.", "Досрочная выплата: доступно 195 000 ₸ из 390 000 ₸ за 156 подтверждённых часов, введён запрос на 20 000 ₸.")} />
            </div>
            <div className="grid content-between gap-y-16 lg:col-span-7">
              <div>
                <Feature title={tx("Goals and budgets", "Цели и бюджеты")}>{tx(
                  "A monthly limit for food, a holiday in small steps, a reserve that stays untouched.",
                  "Лимит на еду, отпуск небольшими шагами и резерв, который остаётся нетронутым.",
                )}</Feature>
                <div className="mt-6 grid items-start gap-5 sm:grid-cols-2">
                  <Shot name="goal-panel" sizes={PANEL} alt={tx("Holiday goal: 75,000 ₸ of 300,000 ₸ saved.", "Цель «Отпуск»: накоплено 75 000 ₸ из 300 000 ₸.")} />
                  <Shot name="budgets-panel" sizes={PANEL} alt={tx("Budgets: 11,500 ₸ left for food and 11,000 ₸ for transport.", "Бюджеты: на еду осталось 11 500 ₸, на транспорт 11 000 ₸.")} />
                </div>
              </div>
              <div className="grid gap-x-8 gap-y-6 border-t border-border pt-8 sm:grid-cols-2">
                <div>
                  <Feature title={tx("Income and expenses", "Доходы и расходы")}>{tx(
                    "Records are sorted by category, so the biggest expense is visible at once. Entered by hand: there is no bank connection.",
                    "Записи сгруппированы по категориям, и самая большая статья видна сразу. Вносятся вручную: подключения к банку нет.",
                  )}</Feature>
                </div>
                <div className="land-shot max-h-[340px]">
                  <Shot name="categories-panel" sizes={PANEL} className="land-crop" alt={tx("Expenses by category: housing 120,000 ₸, food 78,500 ₸, transport 14,000 ₸.", "Расходы по категориям: жильё 120 000 ₸, еда 78 500 ₸, транспорт 14 000 ₸.")} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
