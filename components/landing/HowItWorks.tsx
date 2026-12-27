"use client";

import { Landmark } from "lucide-react";
import { useText } from "@/lib/language-context";
import { Badge, Title } from "./parts";

type Side = "employee" | "employer";
/** Whose step each one is. The line of the wide layout follows the same order. */
const SIDES: Side[] = ["employee", "employer", "employee", "employer", "employer", "employee"];
/** One unit per step across; the employee's circles are at 0, the employer's at 1. */
const LINE = SIDES.slice(1).map((side, i) => {
  const [from, to] = [SIDES[i], side].map((item) => (item === "employee" ? 0 : 1));
  return `M${i} ${from}C${i + 0.5} ${from} ${i + 0.5} ${to} ${i + 1} ${to}`;
}).join("");

/** Two lanes. From 1024px they lie one above the other and a line runs between them, below that they are cards on either side. */
export default function HowItWorks() {
  const tx = useText();
  const who = { employee: tx("Employee", "Сотрудник"), employer: tx("Employer", "Работодатель") };
  const steps: [string, string][] = [
    [tx("Adds a shift", "Добавляет смену"), tx("Date and hours.", "Дату и часы.")],
    [tx("Approves it", "Подтверждает"), tx("Now it counts as earned.", "Смена входит в заработок.")],
    [tx("Requests an amount", "Запрашивает сумму"), tx("Within the company's limit.", "В пределах лимита компании.")],
    [tx("Decides", "Решает"), tx("Approves, or rejects with a reason.", "Одобряет или отклоняет с причиной.")],
    [tx("Pays", "Платит"), tx("Outside ARQAU, then marks it as paid.", "Вне ARQAU, затем отмечает выплату.")],
    [tx("Sees the status", "Видит статус"), tx("The next payday is smaller by that amount.", "Следующая зарплата меньше на эту сумму.")],
  ];
  return (
    <section id="how-it-works" className="land-section bg-canvas !pt-0">
      <div className="land-wrap">
        <Badge>{tx("How early pay works", "Как работает досрочная выплата")}</Badge>
        <Title className="lg:!text-[clamp(40px,4.2vw,64px)]" first={tx("One request,", "Один запрос,")} second={tx("two sides", "две стороны")} />

        <div className="relative mt-10 lg:mt-14">
          <div aria-hidden="true" className="absolute inset-0 hidden grid-rows-2 lg:grid">
            <div className="rounded-t-[28px] border border-b-0 border-border bg-white px-10 pt-8 text-[26px] font-semibold tracking-[-0.03em]">{who.employee}</div>
            <div className="land-ember flex items-end rounded-b-[28px] px-10 pb-8 text-[26px] font-semibold tracking-[-0.03em] text-white">{who.employer}</div>
          </div>
          {/* The circles are 56px wide and 40px away from the border between the lanes: their centres are 136px apart. */}
          <svg aria-hidden="true" viewBox="0 0 6 1" preserveAspectRatio="none" fill="none" stroke="var(--orange)" strokeWidth="2" className="absolute left-[68px] top-1/2 hidden h-[136px] w-[calc(100%-80px)] -translate-y-1/2 overflow-visible lg:block"><path d={LINE} vectorEffect="non-scaling-stroke" /></svg>
          <ol className="relative grid gap-3 lg:grid-cols-6 lg:grid-rows-[300px_300px] lg:gap-0 lg:px-10">
            {steps.map(([title, text], i) => {
              const employee = SIDES[i] === "employee";
              return (
                <li
                  key={title} style={{ "--column": i + 1 } as React.CSSProperties}
                  className={`flex gap-4 rounded-[20px] p-5 lg:col-start-(--column) lg:rounded-none lg:border-0 lg:bg-none lg:bg-transparent lg:p-0 lg:pr-4 ${employee
                    ? "mr-8 border border-border bg-white lg:row-start-1 lg:mr-0 lg:flex-col-reverse lg:justify-start lg:gap-5 lg:pb-10"
                    : "ml-8 bg-near-black text-white lg:row-start-2 lg:ml-0 lg:flex-col lg:gap-5 lg:pt-10"}`}
                >
                  <span aria-hidden="true" className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-orange text-[20px] font-semibold text-white numbers">{i + 1}</span>
                  <div>
                    <p className={`text-[14px] font-medium lg:sr-only ${employee ? "text-orange-dark" : "text-[#ff9058]"}`}>{who[SIDES[i]]}</p>
                    <h3 className="text-[19px] font-semibold leading-[1.25] tracking-[-0.02em] xl:text-[21px]">{title}</h3>
                    <p className={`mt-1.5 text-[16px] leading-[1.45] ${employee ? "text-ink-soft" : "text-white/75"}`}>{text}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="mt-5 flex flex-col gap-5 rounded-[24px] bg-[#fce5d5] p-6 sm:flex-row sm:items-center sm:gap-6 sm:p-8">
          <span aria-hidden="true" className="land-icon !bg-orange !text-white"><Landmark size={22} strokeWidth={1.75} /></span>
          <p className="text-[clamp(18px,1.6vw,22px)] leading-[1.4] tracking-[-0.015em]">
            <b className="font-semibold">{tx("ARQAU does not transfer money.", "ARQAU не переводит деньги.")}</b>{" "}
            {tx("The employer pays the employee outside the platform.", "Сотруднику платит работодатель, вне платформы.")}
          </p>
        </div>
      </div>
    </section>
  );
}
