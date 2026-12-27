"use client";

import Image from "next/image";
import { ClipboardCheck, Gauge, UsersRound } from "lucide-react";
import { landingFacts } from "@/lib/landingFacts";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import { SAMPLE_REQUESTS } from "@/lib/sampleMonth";
import { Badge, Pending, PilotLink, PilotNote, Title } from "./parts";

export default function EmployerSection() {
  const tx = useText();
  const locale = useLocale();
  const { waitlistRestaurants, contactEmail } = landingFacts;
  const works = [
    { Icon: Gauge, title: tx("Your limits", "Ваши лимиты"), text: tx("what part of earned pay, how often", "какую часть и как часто") },
    { Icon: ClipboardCheck, title: tx("Every request", "Каждый запрос"), text: tx("approve or reject with a reason", "одобрить или отклонить с причиной") },
    { Icon: UsersRound, title: tx("Access by role", "Доступ по ролям"), text: tx("a manager sees one department", "менеджер видит только свой отдел") },
  ];
  const notYet = [
    tx("No payroll or bank connections. People, pay and shifts are entered by hand", "Нет связи с банками и расчётом зарплаты. Людей, оплату и смены вносят вручную"),
    tx("No money transfers. The company pays employees itself", "Нет перевода денег. Компания платит сотрудникам сама"),
    tx("No overtime, night or holiday rates, bonuses, taxes or deductions", "Нет сверхурочных, ночных и праздничных ставок, бонусов, налогов и удержаний"),
  ];
  const status = {
    pending: tx("Waiting for your decision", "Ждёт вашего решения"),
    approved: tx("Approved, the company pays it", "Одобрен, платит компания"),
    paid: tx("Marked as paid last month", "Отмечен выплаченным в прошлом месяце"),
  };
  const dot = { pending: "bg-orange", approved: "bg-ink", paid: "bg-[#c9c0b5]" };
  return (
    <section id="employers" className="land-section bg-canvas">
      <div className="land-wrap">
        <div className="grid items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] lg:gap-14">
          <div>
            <Badge>{tx("For companies", "Для компаний")}</Badge>
            <Title first={tx("You set the rules. They keep", "Правила задаёте вы. Личные финансы")} second={tx("their privacy", "остаются личными")} />
            <p className="land-lead mt-5">{tx(
              "You decide on limits and every payment. Employees' expenses, budgets, goals and chats stay closed to you. Made first for restaurants, hotels and other shift-based teams.",
              "Вы решаете, какие лимиты и выплаты возможны. Расходы, бюджеты, цели и переписка сотрудников вам не видны. В первую очередь для ресторанов, гостиниц и других сменных команд.",
            )}</p>
            <PilotLink className="btn-accent mt-8" />
            <PilotNote className="mt-4" />
          </div>
          {/* The photo and the card over it, at the place they have in 03.png. */}
          <div className="relative">
            <Image src="/landing/office-left.webp" alt="" width={520} height={372} sizes="(min-width: 1024px) 55vw, 100vw" className="aspect-[4/3] w-full rounded-[24px] object-cover sm:aspect-[16/9] lg:aspect-[4/3] xl:hidden" />
            <Image src="/landing/office.webp" alt="" width={914} height={372} sizes="75vw" className="aspect-[914/480] w-full rounded-[24px] object-cover object-right max-xl:hidden" />
            <ul className="space-y-5 rounded-[24px] bg-[#fdfaf6] p-6 max-sm:relative max-sm:mx-4 max-sm:-mt-16 max-sm:border max-sm:border-border sm:absolute sm:right-[3%] sm:top-1/2 sm:w-[324px] sm:-translate-y-1/2 xl:right-[2%] xl:top-[47%] xl:flex xl:min-h-[76%] xl:w-[55%] xl:flex-col xl:justify-center xl:space-y-6 xl:px-8 xl:py-6">
              {works.map(({ Icon, title, text }) => (
                <li key={title} className="flex items-center gap-4 xl:gap-5">
                  <span aria-hidden="true" className="land-icon xl:!h-14 xl:!w-14"><Icon size={24} strokeWidth={1.75} /></span>
                  <p className="text-[16px] leading-[1.45]"><b className="block text-[17px] font-semibold">{title}</b><span className="text-ink-soft">{text}</span></p>
                </li>
              ))}
            </ul>
          </div>
        </div>
        {waitlistRestaurants !== null && (
          <p className="mt-8 text-[16px] font-semibold">{tx(`Restaurants on the waitlist: ${waitlistRestaurants}. They are not pilots or customers yet.`, `Ресторанов в листе ожидания: ${waitlistRestaurants}. Это ещё не пилоты и не клиенты.`)}</p>
        )}
        {waitlistRestaurants === null && <Pending className="mt-8">Restaurants on the waitlist. Needed: written confirmation from each and permission to be counted, then set waitlistRestaurants in lib/landingFacts.ts.</Pending>}
        {!contactEmail && <Pending className="mt-3">A mailbox for employers. Set contactEmail in lib/landingFacts.ts.</Pending>}

        <div className="mt-14 grid gap-x-14 gap-y-10 lg:mt-20 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <div className="land-card sm:!p-8">
            <div className="flex flex-wrap items-baseline justify-between gap-x-6"><h3 className="land-h3">{tx("Requests", "Запросы")}</h3><p className="land-note">{tx("Sample company from the demo", "Компания-пример из демо")}</p></div>
            <ul className="mt-4 divide-y divide-border">
              {SAMPLE_REQUESTS.map(({ who, department, amount, state }) => (
                <li key={who.en} className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1 py-4 sm:grid-cols-[1fr_1.3fr_auto]">
                  <p className="text-[16px] font-semibold">{who[locale]}<span className="block text-[14px] font-normal text-ink-soft">{department[locale]}</span></p>
                  <p className="flex items-center gap-2.5 text-[15px] max-sm:order-last max-sm:col-span-2"><span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${dot[state]}`} />{status[state]}</p>
                  <p className="text-right text-[18px] font-semibold tracking-[-0.02em] numbers">{formatMinorAsTenge(amount, locale).replaceAll(" ", "\u00a0")}</p>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="land-h3">{tx("What ARQAU does not do yet", "Чего ARQAU пока не делает")}</h3>
            <ul className="mt-3 divide-y divide-border">{notYet.map((item) => <li key={item} className="land-text py-3">{item}</li>)}</ul>
            <p className="land-note mt-3 border-t border-border pt-4">{tx(
              "Before the first real payout we need legal advice on early wage payments in Kazakhstan and written terms with the employer.",
              "До первой реальной выплаты нужны юридическое заключение о досрочных выплатах в Казахстане и письменные условия с работодателем.",
            )}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
