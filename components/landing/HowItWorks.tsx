"use client";

import { Landmark } from "lucide-react";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import { SAMPLE_WAGES as W } from "@/lib/sampleMonth";
import { Badge, Title } from "./parts";

/** The numbered steps of 02.png, with whose step each one is. */
export default function HowItWorks() {
  const tx = useText();
  const locale = useLocale();
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale).replaceAll(" ", "\u00a0");
  const employee = tx("Employee", "Сотрудник");
  const employer = tx("Employer", "Работодатель");
  const steps: [string, string, string][] = [
    [employee, tx("Adds a shift", "Добавляет смену"), tx(`${W.hours} hours at ${fmt(W.rate)} make ${fmt(W.perShift)}.`, `${W.hours} часов по ${fmt(W.rate)} дают ${fmt(W.perShift)}.`)],
    [employer, tx("Approves it", "Подтверждает её"), tx("Now the shift counts as earned pay.", "Теперь смена входит в заработок.")],
    [employee, tx(`Requests ${fmt(W.request)}`, `Просит ${fmt(W.request)}`), tx("Within the limit the company has set.", "В пределах лимита, который задала компания.")],
    [employer, tx("Decides", "Решает"), tx("Approves the request or rejects it with a reason.", "Одобряет запрос или отклоняет с причиной.")],
    [employer, tx("Pays", "Платит"), tx("In its usual way, outside ARQAU, then marks it as paid.", "Своим обычным способом, вне ARQAU, затем отмечает выплату.")],
    [employee, tx("Sees the status", "Видит статус"), tx(`The next payday is ${fmt(W.request)} smaller.`, `Следующая зарплата меньше на ${fmt(W.request)}.`)],
  ];
  return (
    <section id="how-it-works" className="land-section bg-cream">
      <div className="land-wrap">
        <Badge>{tx("How early pay works", "Как работает досрочная выплата")}</Badge>
        <Title first={tx("One request,", "Один запрос,")} second={tx("two sides", "две стороны")} />
        <ol className="mt-12 grid gap-x-8 gap-y-10 md:grid-cols-2 lg:mt-14 lg:gap-y-14 xl:grid-cols-3">
          {steps.map(([who, title, text], i) => (
            <li key={title} className="grid grid-cols-[56px_1fr] gap-x-5">
              <span aria-hidden="true" className="grid h-14 w-14 place-items-center rounded-full bg-orange text-[18px] font-semibold text-white numbers">{`0${i + 1}`}</span>
              <div>
                <p className="text-[14px] font-medium leading-5 text-orange-dark">{who}</p>
                <div className="flex items-center gap-5">
                  <h3 className="text-[21px] font-semibold leading-[1.4] tracking-[-0.02em] numbers">{title}</h3>
                  {i < steps.length - 1 && (
                    <span aria-hidden="true" className={`relative h-px flex-1 bg-[#b9b0a5] max-md:hidden ${i % 2 ? "max-xl:hidden" : ""}`}><span className="absolute -top-[4px] right-px h-[9px] w-[9px] rotate-45 border-r border-t border-[#b9b0a5]" /></span>
                  )}
                </div>
                <p className="land-text mt-1 max-w-[34ch] numbers">{text}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-14 flex flex-col gap-5 rounded-[20px] bg-[#fce5d5] p-6 sm:flex-row sm:items-center sm:gap-6 sm:p-8 lg:mt-16">
          <span aria-hidden="true" className="land-icon !bg-orange !text-white"><Landmark size={22} strokeWidth={1.75} /></span>
          <div>
            <h3 className="land-h3">{tx("The employer makes the payment, not ARQAU", "Деньги переводит работодатель, а не ARQAU")}</h3>
            <p className="land-text mt-1 !text-ink">{tx(
              "The transfer happens outside the application. ARQAU counts the amount, carries the request and keeps the record.",
              "Перевод происходит вне приложения. ARQAU считает сумму, передаёт запрос и ведёт учёт.",
            )}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
