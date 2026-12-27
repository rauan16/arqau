"use client";

import KeepLanguageLink from "@/components/app/KeepLanguageLink";
import { landingFacts } from "@/lib/landingFacts";
import { useLocale, useText } from "@/lib/language-context";
import { Pending } from "./parts";

export default function TeamSection() {
  const tx = useText();
  const locale = useLocale();
  const { team, contactEmail, privacyPolicy } = landingFacts;
  const status: [string, string[]][] = [
    [tx("Works today", "Работает сегодня"), [
      tx("Employee, manager and owner accounts", "Кабинеты сотрудника, менеджера и владельца"),
      tx("Earned pay from a monthly salary or from approved shifts", "Расчёт заработка по окладу или по подтверждённым сменам"),
      tx("Safe to spend, budgets, bills and goals", "«Можно потратить», бюджеты, счета и цели"),
      tx("What if and the assistant", "«Что если» и ассистент"),
      tx("Requests, approvals and payment records", "Запросы, решения и отметки о выплатах"),
      tx("English and Russian", "Русский и английский языки"),
    ]],
    [tx("Does not exist yet", "Пока нет"), [
      tx("Money transfers through ARQAU", "Переводов денег через ARQAU"),
      tx("Connections to banks or payroll systems", "Подключения к банкам и системам расчёта зарплаты"),
      tx("Overtime, night and holiday rates, bonuses, taxes and deductions", "Сверхурочных, ночных и праздничных ставок, бонусов, налогов и удержаний"),
      tx("Pilot results or paying customers", "Результатов пилота и платящих клиентов"),
      tx("Security certification, public prices, open registration", "Сертификатов безопасности, публичных цен, открытой регистрации"),
    ]],
    [tx("Before the first real payout", "До первой реальной выплаты"), [
      tx("Legal advice on early wage payments in Kazakhstan", "Юридическое заключение о досрочных выплатах в Казахстане"),
      tx("A lawyer's review of the draft privacy policy", "Проверка черновика политики конфиденциальности юристом"),
      tx("Pay rules checked against the pilot employer's payroll", "Сверка правил расчёта с зарплатой у работодателя пилота"),
      tx("Written terms with the pilot employer", "Письменные условия с работодателем пилота"),
    ]],
  ];
  return (
    <section id="about" className="land-section bg-canvas">
      <div className="container-arqau">
        <h2 className="land-h2">{team.length ? tx("Who builds ARQAU, and where it stands", "Кто создаёт ARQAU и что уже готово") : tx("Where ARQAU stands today", "Что готово в ARQAU сегодня")}</h2>
        {team.length > 0 && (
          <ul className="mt-12 divide-y divide-border border-t border-ink">
            {team.map(({ name, role, did, why }) => (
              <li key={name.en} className="grid gap-x-16 gap-y-6 py-8 lg:grid-cols-12">
                <div className="lg:col-span-5">
                  <h3 className="text-[24px] font-bold">{name[locale]}</h3>
                  <p className="mt-1 text-[16px] font-semibold text-orange-dark">{role[locale]}</p>
                  <p className="mt-3 text-[16px] leading-[1.6] text-ink-soft">{did[locale]}</p>
                </div>
                {why && <blockquote className="border-l-4 border-orange pl-5 text-[20px] font-medium leading-[1.55] lg:col-span-7">{why[locale]}</blockquote>}
              </li>
            ))}
          </ul>
        )}
        {!team.length && (
          <Pending className="mt-8">
            Team. Needed for each person: name as it should appear, role, and one or two sentences on what they did for ARQAU (research, product, code, outside help), in English and Russian. Set team in lib/landingFacts.ts.
          </Pending>
        )}
        <div className="mt-12 grid gap-x-12 gap-y-10 md:grid-cols-3">
          {status.map(([title, items], index) => (
            <div key={title} className={`border-t-4 pt-5 ${index ? "border-border" : "border-orange"}`}>
              <h3 className="text-[20px] font-bold">{title}</h3>
              <ul className="mt-4 divide-y divide-border text-[16px] leading-[1.5]">
                {items.map((item) => <li key={item} className="py-3">{item}</li>)}
              </ul>
            </div>
          ))}
        </div>
        {(contactEmail || privacyPolicy) && (
          <p className="mt-10 flex flex-wrap gap-x-8 gap-y-2 text-[16px]">
            {contactEmail && <a href={`mailto:${contactEmail}`} className="land-link">{contactEmail}</a>}
            {privacyPolicy && <KeepLanguageLink href={privacyPolicy} className="land-link">{tx("Privacy policy", "Политика конфиденциальности")}</KeepLanguageLink>}
          </p>
        )}
        {!privacyPolicy && <Pending className="mt-8">Privacy policy. The Early Access form collects emails, so a real policy is needed soon. Set privacyPolicy in lib/landingFacts.ts once it exists.</Pending>}
      </div>
    </section>
  );
}
