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
      tx("No. The employer pays the employee itself, outside ARQAU. “Marked as paid” means that the company has recorded its own payment. ARQAU does not finance payments and has no bank or financial partner.", "Нет. Работодатель платит сотруднику сам, вне ARQAU. «Отмечен как выплаченный» значит, что компания записала свою выплату. ARQAU не финансирует выплаты, банка или финансового партнёра у нас нет."),
    ],
    [
      tx("Does it connect to banks or payroll systems?", "Подключается ли он к банкам и системам расчёта зарплаты?"),
      tx("Not today. The employee enters income and expenses, the company enters people, pay and shifts. Overtime, night and holiday rates, bonuses, taxes and deductions are not calculated yet.", "Сейчас нет. Доходы и расходы вносит сотрудник, людей, оплату и смены вносит компания. Сверхурочные, ночные и праздничные ставки, бонусы, налоги и удержания пока не рассчитываются."),
    ],
    [
      tx("Who can use it now?", "Кто может пользоваться сейчас?"),
      tx("Anyone can open the demo. Accounts are not open to everyone yet: leave an email, and we will write. ARQAU is made first for shift-based teams, and a monthly salary works too.", "Демо может открыть каждый. Регистрация пока закрыта: оставьте email, и мы напишем. В первую очередь ARQAU создан для сменных команд, но работает и с месячным окладом."),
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
      tx("How does a company join?", "Как подключиться компании?"),
      tx("Press “Discuss a pilot”: it opens an email with five short questions. One location or one department is enough to begin. Terms are agreed before anyone is paid early.", "Нажмите «Обсудить пилот»: откроется письмо с пятью короткими вопросами. Для начала хватит одной точки или одного отдела. Условия согласуем до первой досрочной выплаты."),
    ],
    [
      tx("How much does it cost?", "Сколько это стоит?"),
      tx("The demo is free to open. There are no public prices for companies yet: the length, the price and the legal terms of a pilot are agreed in writing.", "Демо открывается бесплатно. Публичных цен для компаний пока нет: срок, цену и юридические условия пилота согласуем письменно."),
    ],
  ];
  const half = Math.ceil(items.length / 2);
  const { contactEmail } = landingFacts;
  return (
    <section id="faq" className="land-section bg-canvas">
      <div className="land-wrap">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-6">
          <div>
            <Badge>{tx("Questions", "Частые вопросы")}</Badge>
            <Title first={tx("Straight", "Прямые ответы")} second={tx("answers", "на вопросы")} />
          </div>
          {contactEmail && <a href={`mailto:${contactEmail}`} className="btn-accent">{tx("Ask your own", "Задать свой вопрос")} <ArrowRight size={20} strokeWidth={1.75} aria-hidden="true" /></a>}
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
