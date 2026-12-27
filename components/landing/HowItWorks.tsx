"use client";

import { Landmark } from "lucide-react";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import { SAMPLE_WAGES as W } from "@/lib/sampleMonth";
import { Badge, Title } from "./parts";
import Reveal, { turn } from "./Reveal";

type Side = "employee" | "employer";
/** Whose step each one is. The line of the wide layout follows the same order. */
const SIDES: Side[] = ["employee", "employer", "employee", "employer", "employer"];
/** One unit per step across; the employee's circles are at 0, the employer's at 1. */
const LINE = SIDES.slice(1).map((side, i) => {
  const [from, to] = [SIDES[i], side].map((item) => (item === "employee" ? 0 : 1));
  return `M${i} ${from}C${i + 0.5} ${from} ${i + 0.5} ${to} ${i + 1} ${to}`;
}).join("");

/**
 * One request on its way between two sides. From 1024px they are two lanes with a line running between them,
 * below that one line runs down through the blocks of each side. An example amount goes the whole way.
 */
export default function HowItWorks() {
  const tx = useText();
  const locale = useLocale();
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale).replaceAll(" ", "\u00a0");
  const who = { employee: tx("Employee", "Сотрудник"), employer: tx("Employer", "Работодатель") };
  const steps: { title: string; text: string; value: string; state: string; outside?: boolean }[] = [
    { title: tx("Adds a shift", "Добавляет смену"), text: tx("Enters the date and hours.", "Указывает дату и часы."), value: tx(`${W.hours} h`, `${W.hours} ч`), state: tx("Waiting for approval", "Ждёт подтверждения") },
    { title: tx("Confirms", "Подтверждает"), text: tx("The shift becomes part of recorded earnings.", "Смена входит в учтённый заработок."), value: `+${fmt(W.perShift)}`, state: tx("Earned", "Заработано") },
    { title: tx("Requests an amount", "Запрашивает сумму"), text: tx("Within the company's limit.", "В пределах лимита компании."), value: fmt(W.request), state: tx("Requested", "Запрошено") },
    { title: tx("Makes a decision", "Принимает решение"), text: tx("Approves, or rejects with a reason.", "Одобряет или отклоняет с причиной."), value: fmt(W.request), state: tx("Approved", "Одобрено") },
    { title: tx("Pays", "Платит"), text: tx("Outside ARQAU, then records the payment.", "Вне ARQAU, затем отмечает выплату."), value: fmt(W.request), state: tx("Recorded as paid", "Отмечено как выплаченное"), outside: true },
  ];
  return (
    <section id="how-it-works" className="land-section bg-canvas !pt-0">
      <div className="land-wrap">
        <Badge>{tx("Early pay", "Досрочная выплата")}</Badge>
        <Title className="lg:!text-[clamp(40px,4.2vw,64px)]" first={tx("How early pay", "Как работает")} second={tx("works", "досрочная выплата")} />
        <p className="land-lead mt-3">{tx("One request, two sides", "Один запрос, две стороны")}</p>

        <Reveal className="relative mt-10 lg:mt-12">
          <div aria-hidden="true" className="absolute inset-0 hidden grid-rows-2 lg:grid">
            <div className="rounded-t-[28px] border border-b-0 border-border bg-white px-8 pt-8 text-[22px] font-semibold tracking-[-0.03em] xl:text-[26px]">{who.employee}</div>
            <div className="land-ember flex items-end rounded-b-[28px] px-8 pb-8 text-[22px] font-semibold tracking-[-0.03em] text-white xl:text-[26px]">{who.employer}</div>
          </div>
          <ol className="relative grid lg:grid-cols-[minmax(150px,0.95fr)_repeat(5,minmax(0,1fr))] lg:grid-rows-[1fr_1fr] lg:pl-8 lg:pr-4">
            {/* The circles are 48px wide and 32px away from the border between the lanes: their centres are 112px apart. */}
            <li aria-hidden="true" role="presentation" className="pointer-events-none col-start-2 col-end-7 row-start-1 row-end-3 hidden self-center lg:block">
              <svg viewBox="0 0 4 1" preserveAspectRatio="none" fill="none" stroke="var(--orange)" strokeWidth="2" className="land-wipe ml-6 block h-[112px] w-4/5 overflow-visible"><path d={LINE} vectorEffect="non-scaling-stroke" /></svg>
            </li>
            {steps.map(({ title, text, value, state, outside }, i) => {
              const employee = SIDES[i] === "employee";
              const [joinsAbove, joinsBelow] = [SIDES[i - 1] === SIDES[i], SIDES[i + 1] === SIDES[i]];
              return (
                <li
                  key={title} data-side={SIDES[i]} style={{ ...turn(i * 3), "--column": i + 2 } as React.CSSProperties}
                  className={`land-in relative flex gap-4 p-5 lg:col-start-(--column) lg:mt-0 lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:pr-4 ${employee
                    ? "border border-border bg-white lg:row-start-1 lg:flex-col-reverse lg:justify-start lg:gap-5 lg:pb-8 lg:pt-8"
                    : "bg-near-black text-white lg:row-start-2 lg:flex-col lg:gap-5 lg:pb-8 lg:pt-8"} ${joinsAbove ? "pt-2" : "rounded-t-[20px]"} ${joinsBelow ? "" : "rounded-b-[20px]"} ${i > 0 && !joinsAbove ? "mt-3" : ""}`}
                >
                  {/* Below 1024px one line runs through the circles: down to the end of the step, across the gap, and into the next circle. */}
                  {i > 0 && <span aria-hidden="true" className="absolute left-[43px] top-0 h-6 w-0.5 bg-orange lg:hidden" />}
                  {i < steps.length - 1 && <span aria-hidden="true" className={`absolute left-[43px] top-10 w-0.5 bg-orange lg:hidden ${joinsBelow ? "bottom-0" : "-bottom-3"}`} />}
                  <span aria-hidden="true" className={`relative z-10 grid h-12 w-12 shrink-0 place-items-center rounded-full border-2 border-orange text-[19px] font-bold numbers ${employee ? "bg-white text-orange-dark" : "bg-orange text-near-black"}`}>{i + 1}</span>
                  <div className="min-w-0 flex-1 lg:flex-none">
                    <p className={`text-[14px] font-medium lg:sr-only ${employee ? "text-orange-dark" : "text-[var(--orange-light)]"}`}>{who[SIDES[i]]}</p>
                    <h3 className="text-[19px] font-semibold leading-[1.25] tracking-[-0.02em] xl:text-[21px]">{title}</h3>
                    <p className={`mt-1.5 text-[15px] leading-[1.45] xl:text-[16px] ${employee ? "text-ink-soft" : "text-white/75"}`}>{text}</p>
                    <p className={`mt-3 border-l-2 pl-3 lg:mt-4 ${outside ? "border-dashed" : ""} ${employee ? "border-orange" : "border-[var(--orange-light)]"}`}>
                      <span className="block whitespace-nowrap text-[18px] font-semibold leading-tight tracking-[-0.02em] numbers xl:text-[20px]">{value}</span>{" "}
                      <span className={`text-[14px] leading-tight ${employee ? "text-ink-soft" : "text-white/75"}`}>{state}</span>
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </Reveal>
        <p className="land-note mt-3">{tx("Example: one 12-hour shift and one request.", "Пример: одна смена на 12 часов и один запрос.")}</p>

        <div className="mt-6 flex flex-col gap-5 rounded-[24px] bg-[#fce5d5] p-6 sm:flex-row sm:items-center sm:gap-6 sm:p-8">
          <span aria-hidden="true" className="land-icon !bg-orange !text-near-black"><Landmark size={22} strokeWidth={1.75} /></span>
          <p className="text-[clamp(18px,1.6vw,22px)] leading-[1.4] tracking-[-0.015em]">
            <b className="font-semibold">{tx("ARQAU does not transfer money.", "ARQAU не переводит деньги.")}</b>{" "}
            {tx("The employer pays the employee outside the platform. The next payday is smaller by that amount.", "Сотруднику платит работодатель, вне платформы. Следующая зарплата меньше на эту сумму.")}
          </p>
        </div>
      </div>
    </section>
  );
}
