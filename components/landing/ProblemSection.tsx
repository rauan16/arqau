"use client";

import { ArrowRight } from "lucide-react";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import { moneyLeft, SAMPLE_MONTH, SAMPLE_SAFE_TO_SPEND } from "@/lib/sampleMonth";
import MonthChart from "./MonthChart";
import { Badge, Title } from "./parts";
import Reveal, { turn } from "./Reveal";

const SURVEY = "https://demos.kz/opros-bolee-70-kazaxstancev-imeiut-kredity-ili-zaimy-1";

/** What ARQAU does about the scene above it. */
function Answer({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} className="group mt-6 inline-flex min-h-11 items-center gap-3 text-[17px] font-semibold leading-[1.35] text-orange-dark transition-colors hover:text-ink">
      <span>{children}</span><ArrowRight size={20} strokeWidth={1.75} aria-hidden="true" className="land-go shrink-0" />
    </a>
  );
}

/**
 * Three scenes, each with its own picture and with the part of ARQAU that answers it. They are situations, not
 * testimonials: no quotation marks, and no source is claimed for them.
 */
export default function ProblemSection() {
  const tx = useText();
  const locale = useLocale();
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale).replaceAll(" ", "\u00a0");
  const { bills, budgets, goals, reserve } = SAMPLE_MONTH.needs;
  const parts: [string, number, string][] = [
    [tx("Bills", "Счета"), bills, "#2b2724"],
    [tx("Budgets", "Бюджеты"), budgets, "#6e6862"],
    [tx("Goals", "Цели"), goals, "#a39b92"],
    [tx("Reserve", "Резерв"), reserve, "#d3cbc1"],
    [tx("Free", "Свободно"), SAMPLE_SAFE_TO_SPEND, "var(--orange)"],
  ];
  const stops = [
    tx("The employee asks a manager", "Сотрудник идёт к руководителю"),
    tx("Someone works out what is earned", "Кто-то считает заработанное"),
    tx("Management approves", "Руководство согласует"),
    tx("Accounting gets the details", "Данные передают в бухгалтерию"),
  ];
  const reasons: [string, number][] = [
    [tx("Home appliances", "Бытовая техника"), 24.2],
    [tx("Home repair or building", "Ремонт или строительство жилья"), 18.9],
    [tx("Not enough money before payday", "Нехватка денег до зарплаты"), 17.4],
  ];
  const who = "text-[16px] font-medium text-orange-dark";
  const scene = "mt-3 font-semibold leading-[1.14] tracking-[-0.035em] text-balance";
  return (
    <section id="problem" className="land-section bg-canvas">
      <div className="land-wrap">
        <Badge>{tx("The problem", "Проблема")}</Badge>
        <Title className="lg:!text-[clamp(40px,4.2vw,64px)]" first={tx("You earn every day.", "Вы зарабатываете каждый день.")} second={tx("Bills do not wait for payday.", "Счета не ждут зарплаты.")} />

        <Reveal className="mt-12 grid items-center gap-x-16 gap-y-8 lg:mt-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.45fr)]">
          <div className="land-in">
            <p className={who}>{tx("Employee, a week before payday", "Сотрудник, неделя до зарплаты")}</p>
            <h3 className={`${scene} text-[clamp(28px,2.9vw,44px)]`}>{tx("The rent is due on Thursday. Payday is next Friday.", "За квартиру платить в четверг. Зарплата в следующую пятницу.")}</h3>
            <p className="land-text mt-4 max-w-[44ch] !text-[17px]">{tx("The month's income covers it. The dates do not match. What is left is to wait or borrow.", "Дохода на месяц хватает, не совпадают даты. Остаётся ждать или занимать.")}</p>
            <Answer href="#how-it-works">{tx("Request part of what is already earned", "Запросить часть уже заработанного")}</Answer>
          </div>
          <MonthChart />
        </Reveal>

        <div className="mt-14 grid border-t border-ink lg:mt-20 lg:grid-cols-2">
          <Reveal className="py-9 lg:py-12 lg:pr-12">
            <p className={who}>{tx("Employee, any day", "Сотрудник, любой день")}</p>
            <h3 className={`${scene} text-[clamp(25px,2.2vw,34px)]`}>{tx(`${fmt(moneyLeft(SAMPLE_MONTH))} left this month. How much of it is free?`, `В этом месяце осталось ${fmt(moneyLeft(SAMPLE_MONTH))}. Сколько из них свободно?`)}</h3>
            <div aria-hidden="true" className="land-grow mt-8 flex h-14 gap-0.5 overflow-hidden rounded-[10px]">
              {parts.map(([name, amount, color]) => <span key={name} style={{ flexGrow: amount, background: color }} />)}
            </div>
            <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-[15px]">
              {parts.map(([name, amount, color], i) => (
                <li key={name} className={`land-in flex items-center gap-2 ${i === parts.length - 1 ? "font-semibold" : "text-ink-soft"}`} style={turn(i + 2)}>
                  <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />{name} <span className="numbers">{fmt(amount)}</span>
                </li>
              ))}
            </ul>
            <p className="land-text mt-5 max-w-[46ch]">{tx("Most of it already has a purpose. A bank balance does not show that.", "Большая часть уже для чего-то нужна. Остаток на карте этого не показывает.")}</p>
            <Answer href="#safe-to-spend">{tx("See one amount that is safe to spend", "Увидеть одну сумму, которую можно потратить")}</Answer>
          </Reveal>

          <Reveal className="border-t border-border py-9 lg:border-l lg:border-t-0 lg:py-12 lg:pl-12">
            <p className={who}>{tx("Employer, the middle of the month", "Работодатель, середина месяца")}</p>
            <h3 className={`${scene} text-[clamp(25px,2.2vw,34px)]`}>{tx("Someone asks for an advance. The question goes round the office.", "Сотрудник просит аванс. Вопрос идёт по кабинетам.")}</h3>
            <ol className="relative mt-8">
              <span aria-hidden="true" className="land-wipe-down absolute bottom-5 left-[7px] top-5 w-0.5 bg-orange" />
              {stops.map((stop, i) => (
                <li key={stop} className="land-in relative flex items-center gap-4 py-2 text-[17px] font-medium" style={turn(i * 2 + 1)}>
                  <span aria-hidden="true" className="h-4 w-4 shrink-0 rounded-full border-2 border-orange bg-canvas" />{stop}
                </li>
              ))}
            </ol>
            <Answer href="#employers">{tx("Keep every request in one list with its status", "Вести все запросы в одном списке со статусом")}</Answer>
          </Reveal>
        </div>

        <Reveal className="grid gap-x-16 gap-y-6 border-t border-ink pt-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.45fr)] lg:pt-12">
          <div>
            <h3 className="text-[clamp(22px,1.8vw,28px)] font-semibold leading-[1.2] tracking-[-0.03em] text-balance">{tx("Why people in Kazakhstan take loans", "Почему казахстанцы берут кредиты и займы")}</h3>
            <p className="land-note mt-3 max-w-[48ch]">
              {tx("The three most common reasons, up to three answers each. Phone survey of 1,100 adults, 10–23 May 2026. ", "Три самые частые причины, до трёх ответов. Телефонный опрос 1100 взрослых, 10–23 мая 2026 года. ")}
              <a href={SURVEY} target="_blank" rel="noreferrer" className="land-link">Demoscope</a>
            </p>
          </div>
          <dl className="space-y-4">
            {reasons.map(([reason, share], i) => {
              const ours = i === reasons.length - 1;
              return (
                <div key={reason} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-1.5">
                  <dt className={`text-[17px] ${ours ? "font-semibold" : "text-ink-soft"}`}>{reason}</dt>
                  <dd className={`font-semibold numbers ${ours ? "text-[28px] leading-none tracking-[-0.03em] text-orange-dark" : "text-[17px] text-ink-soft"}`}>{share.toLocaleString(locale === "ru" ? "ru-RU" : "en-US")}%</dd>
                  <dd aria-hidden="true" className="col-span-2 h-2"><span className={`land-grow block h-full rounded-full ${ours ? "bg-orange" : "bg-[#a39b92]"}`} style={{ ...turn(i), width: `${share * 4}%` }} /></dd>
                </div>
              );
            })}
          </dl>
        </Reveal>
      </div>
    </section>
  );
}
