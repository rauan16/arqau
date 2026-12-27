"use client";

import { ArrowRight, ChevronRight, Plus } from "lucide-react";
import { landingFacts } from "@/lib/landingFacts";
import { useText } from "@/lib/language-context";
import { Badge, Title } from "./parts";

export default function FAQSection() {
  const tx = useText();
  const items = [
    [
      tx("Is early pay a loan?", "Досрочная выплата — это кредит?"),
      tx("It is designed as access to wages for days already worked, not as borrowed money, and ARQAU charges no interest. How such payments are treated legally in Kazakhstan has to be confirmed by a lawyer before the first real payout.", "Она задумана как доступ к зарплате за уже отработанные дни, а не как заём, и ARQAU не начисляет проценты. Юридическую природу таких выплат в Казахстане нужно подтвердить с юристом до первой реальной выплаты."),
    ],
    [
      tx("Does ARQAU transfer real money?", "Переводит ли ARQAU реальные деньги?"),
      tx("No. The employer pays the employee itself, outside ARQAU. “Marked as paid” means that the company has recorded its own payment.", "Нет. Работодатель платит сотруднику сам, вне ARQAU. «Отмечен как выплаченный» значит, что компания записала свою выплату."),
    ],
    [
      tx("How is Safe to spend calculated?", "Как считается «Можно потратить»?"),
      tx("ARQAU takes the income of the month and subtracts what is already spent, unpaid bills, money left in budgets, the plan for your goals and the reserve. If the result is below zero, it shows 0 and how much is missing.", "ARQAU берёт доход за месяц и вычитает уже потраченное, неоплаченные счета, остатки бюджетов, план по целям и резерв. Если получается меньше нуля, он показывает 0 и сколько не хватает."),
    ],
    [
      tx("What does the AI do?", "Что делает ИИ?"),
      tx("ARQAU calculates the figures, and an AI model explains them. The question and the amounts and dates needed for the answer go to an external AI provider. When the model is unavailable, ARQAU answers without it and says so.", "ARQAU считает цифры, а модель ИИ их объясняет. Вопрос и нужные для ответа суммы и даты передаются внешнему поставщику ИИ. Если модель недоступна, ARQAU отвечает без неё и сообщает об этом."),
    ],
    [
      tx("What does the employer see?", "Что видит работодатель?"),
      tx("Owners see salaries, employment details, shifts and early-pay requests. Department managers see the shifts and requests of their department, without salaries or rates. Nobody at work sees expenses, budgets, bills, goals or chats.", "Владельцы видят зарплаты, данные о работе, смены и запросы на досрочные выплаты. Менеджеры видят смены и запросы своего отдела, без зарплат и ставок. Расходы, бюджеты, счета, цели и переписку не видит никто на работе."),
    ],
    [
      tx("Does it connect to banks or payroll systems?", "Подключается ли он к банкам и системам расчёта зарплаты?"),
      tx("Not today. The employee enters income and expenses, the company enters people, pay and shifts. Overtime, night and holiday rates, bonuses, taxes and deductions are not calculated yet.", "Сейчас нет. Доходы и расходы вносит сотрудник, людей, оплату и смены вносит компания. Сверхурочные, ночные и праздничные ставки, бонусы, налоги и удержания пока не рассчитываются."),
    ],
    [
      tx("How does an employee get access?", "Как сотруднику получить доступ?"),
      tx("Public registration is not open yet. An employee can join the Early Access waitlist with an email. This does not open an account, and no automatic email goes out when accounts open. The demo is open now and needs no account.", "Открытой регистрации пока нет. Сотрудник может оставить email в списке раннего доступа. Аккаунт при этом не создаётся, а когда регистрация откроется, автоматического письма не будет. Демо открыто уже сейчас, аккаунт для него не нужен."),
    ],
    [
      tx("How does a company join?", "Как подключиться компании?"),
      tx("Press “Discuss a pilot” and choose how to write to us. The letter already has five short questions. One location or one department is enough to begin. Terms are agreed before anyone is paid early.", "Нажмите «Обсудить пилот» и выберите, как нам написать. В письме уже есть пять коротких вопросов. Для начала хватит одной точки или одного отдела. Условия согласуем до первой досрочной выплаты."),
    ],
    [
      tx("How much does it cost?", "Сколько это стоит?"),
      tx("The demo is free to open. There are no public prices for companies yet: the length, the price and the legal terms of a pilot are agreed in writing.", "Демо открывается бесплатно. Публичных цен для компаний пока нет: срок, цену и юридические условия пилота согласуем письменно."),
    ],
  ];
  const half = Math.ceil(items.length / 2);
  const { contactEmail } = landingFacts;
  // The subject is the same in both languages, so the letters are easy to find. The body is two empty lines to write in.
  const letter = `mailto:${contactEmail}?subject=${encodeURIComponent("Question about ARQAU")}&body=${encodeURIComponent("\r\n\r\n")}`;
  return (
    <section id="faq" className="land-section bg-canvas">
      <div className="land-wrap">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-6">
          <div>
            <Badge>{tx("Questions", "Частые вопросы")}</Badge>
            <Title first={tx("Straight", "Прямые ответы")} second={tx("answers", "на вопросы")} />
          </div>
          {contactEmail && (
            <div className="lg:text-right">
              <a href={letter} className="btn-accent">{tx("Ask a question", "Задать вопрос")} <ArrowRight size={20} strokeWidth={1.75} aria-hidden="true" /></a>
              {/* Without a mail app the link does nothing. The address can still be copied. */}
              <p className="land-note mt-2.5">{tx("Opens your email app. Address: ", "Откроется почта. Адрес: ")}<span className="inline-block max-w-full select-all break-words text-ink">{contactEmail}</span></p>
            </div>
          )}
        </div>
        <div className="mt-10 grid items-start gap-x-8 gap-y-3 lg:grid-cols-2">
          {[items.slice(0, half), items.slice(half)].map((column, side) => (
            <div key={side} className="space-y-3">
              {column.map(([question, answer]) => (
                <details key={question} className="group rounded-[16px] border border-border bg-[#fffdfb]">
                  <summary className="flex min-h-[68px] cursor-pointer list-none items-center gap-4 rounded-[16px] px-5 py-4 text-[18px] font-medium leading-snug transition-colors hover:text-orange-dark sm:gap-6 sm:px-7 [&::-webkit-details-marker]:hidden">
                    <ChevronRight size={20} strokeWidth={1.75} aria-hidden="true" className="shrink-0 transition-transform group-open:rotate-90" />
                    <span className="flex-1">{question}</span>
                    <Plus size={22} strokeWidth={1.75} aria-hidden="true" className="shrink-0 transition-transform group-open:rotate-45" />
                  </summary>
                  <p className="land-text px-5 pb-6 sm:pl-[72px] sm:pr-16">{answer}</p>
                </details>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
