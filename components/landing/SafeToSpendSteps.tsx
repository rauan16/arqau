"use client";

import { useState } from "react";
import { CircleHelp, PiggyBank, RotateCcw, ShieldCheck } from "lucide-react";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import { freeMoney, moneyLeft, safeToSpend, SAMPLE_MONTH, type Month } from "@/lib/sampleMonth";
import { Range } from "./parts";

/** The amount panel of 03.png with the real rule: what is left, minus what is already promised, is safe to spend. */
export default function SafeToSpendSteps({ month, onChange }: { month: Month; onChange: (month: Month) => void }) {
  const tx = useText();
  const locale = useLocale();
  const [why, setWhy] = useState(false);
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale).replaceAll(" ", "\u00a0");
  const { income, expenses, needs } = month;
  const left = moneyLeft(month);
  const safe = safeToSpend(month);
  const missing = Math.max(0, -freeMoney(month));
  const need = (kind: "bills" | "goals") => (value: number) => onChange({ ...month, needs: { ...needs, [kind]: value } });
  const sliders = [
    { label: tx("Income this month", "Доход за месяц"), value: income, max: 80_000_000, set: (value: number) => onChange({ ...month, income: value }) },
    { label: tx("Already spent", "Уже потрачено"), value: expenses, max: 60_000_000, set: (value: number) => onChange({ ...month, expenses: value }) },
    { label: tx("Upcoming bills", "Обязательные платежи"), value: needs.bills, max: 20_000_000, set: need("bills") },
    { label: tx("Savings goal", "Цель накоплений"), value: needs.goals, max: 15_000_000, set: need("goals") },
  ];
  const parts = [
    { label: tx("Safe to spend", "Можно потратить"), amount: safe, tone: "bg-[linear-gradient(90deg,#fdbe9a,#ed5c18_70%)]" },
    { label: tx("Bills", "Счета"), amount: needs.bills, tone: "bg-white/45" },
    { label: tx("Budgets", "Бюджеты"), amount: needs.budgets, tone: "bg-white/35" },
    { label: tx("Goal", "Цель"), amount: needs.goals, tone: "bg-white/25" },
    { label: tx("Reserve", "Резерв"), amount: needs.reserve, tone: "bg-white/15" },
  ];
  return (
    <div id="safe-to-spend" className="scroll-mt-24 rounded-[24px] border border-[#ed5c18]/70 bg-[#0e0c0a]/75 p-6 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="text-[18px] font-medium">{tx("Safe to spend", "Можно потратить")}</h3>
          <output aria-live="polite" className="mt-1 block text-[clamp(40px,4vw,60px)] font-semibold leading-none tracking-[-0.04em] numbers">{fmt(safe)}</output>
        </div>
        <button type="button" aria-expanded={why} aria-controls="why-amount" onClick={() => setWhy(!why)} className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 rounded-full border border-[#ed5c18]/60 px-5 text-[15px] font-medium transition-colors hover:bg-white/10 focus-visible:!outline-white">
          <CircleHelp size={18} aria-hidden="true" className="text-[#ff6c26]" />{tx("Why this amount?", "Почему эта сумма?")}
        </button>
      </div>
      <p className="mt-3 min-h-[26px] text-[16px] text-white/75 numbers">
        {missing > 0
          ? tx(`This month is ${fmt(missing)} short of its plans.`, `На планы этого месяца не хватает ${fmt(missing)}.`)
          : tx(`${fmt(left)} is left, but not all of it is free.`, `Осталось ${fmt(left)}, но не всё из этого свободно.`)}
      </p>
      {why && (
        <p id="why-amount" className="land-text mt-3 numbers">{tx(
          `${fmt(income)} income − ${fmt(expenses)} spent − ${fmt(needs.bills)} bills − ${fmt(needs.budgets)} budgets − ${fmt(needs.goals)} goal − ${fmt(needs.reserve)} reserve = ${missing > 0 ? `−${fmt(missing)}` : fmt(safe)}.`,
          `Доход ${fmt(income)} − потрачено ${fmt(expenses)} − счета ${fmt(needs.bills)} − бюджеты ${fmt(needs.budgets)} − цель ${fmt(needs.goals)} − резерв ${fmt(needs.reserve)} = ${missing > 0 ? `−${fmt(missing)}` : fmt(safe)}.`,
        )}</p>
      )}
      <div aria-hidden="true" className="mt-6 flex h-3 gap-[3px] overflow-hidden rounded-full bg-white/10">
        {parts.map(({ label, amount, tone }) => amount > 0 && <span key={label} className={tone} style={{ flex: `${amount} 0 0` }} />)}
      </div>
      <ul aria-hidden="true" className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[14px] text-white/75">
        {parts.map(({ label, tone }) => <li key={label} className="flex items-center gap-2"><span className={`h-2.5 w-2.5 rounded-full ${tone}`} />{label}</li>)}
      </ul>

      <div className="mt-8 flex items-center justify-between gap-4">
        <h4 className="text-[18px] font-medium">{tx("Change the month", "Измените месяц")}</h4>
        <button type="button" onClick={() => onChange(SAMPLE_MONTH)} disabled={month === SAMPLE_MONTH} className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-[15px] font-medium text-white/80 transition-colors hover:text-white focus-visible:!outline-white disabled:cursor-default disabled:opacity-40">
          <RotateCcw size={16} aria-hidden="true" />{tx("Reset", "Сбросить")}
        </button>
      </div>
      <div className="mt-2 grid gap-x-10 gap-y-3 sm:grid-cols-2">
        {sliders.map(({ label, value, max, set }) => <Range key={label} label={label} value={value} max={max} text={fmt(value)} onChange={set} />)}
      </div>
      <dl className="mt-5 grid gap-x-10 gap-y-3 border-t border-white/15 pt-5 text-[16px] sm:grid-cols-2">
        {[
          { label: tx("Left in budgets", "Осталось в бюджетах"), amount: needs.budgets, Icon: PiggyBank },
          { label: tx("Reserve", "Резерв"), amount: needs.reserve, Icon: ShieldCheck },
        ].map(({ label, amount, Icon }) => (
          <div key={label} className="flex items-center gap-3"><Icon size={18} aria-hidden="true" className="text-[#ff6c26]" /><dt className="flex-1 text-white/75">{label}</dt><dd className="whitespace-nowrap font-medium numbers">{fmt(amount)}</dd></div>
        ))}
      </dl>
    </div>
  );
}
