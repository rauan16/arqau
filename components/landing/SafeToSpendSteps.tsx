"use client";

import { useState } from "react";
import { CircleHelp, PiggyBank, ReceiptText, ShieldCheck, Target } from "lucide-react";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import { SAMPLE_LEFT, SAMPLE_MONTH, SAMPLE_SAFE_TO_SPEND } from "@/lib/sampleMonth";

/** The amount panel of 03.png with the real rule: what is left, minus what is already promised, is safe to spend. */
export default function SafeToSpendSteps() {
  const tx = useText();
  const locale = useLocale();
  const [why, setWhy] = useState(false);
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale).replaceAll(" ", "\u00a0");
  const { income, expenses, needs } = SAMPLE_MONTH;
  const factors = [
    { label: tx("Unpaid bills", "Неоплаченные счета"), amount: needs.bills, Icon: ReceiptText },
    { label: tx("Left in budgets", "Осталось в бюджетах"), amount: needs.budgets, Icon: PiggyBank },
    { label: tx("Savings goal", "Цель накоплений"), amount: needs.goals, Icon: Target },
    { label: tx("Reserve", "Резерв"), amount: needs.reserve, Icon: ShieldCheck },
  ];
  const share = (minor: number) => `${(minor / SAMPLE_LEFT) * 100}%`;
  return (
    <div className="rounded-[24px] border border-[#ed5c18]/70 bg-[#0e0c0a]/75 p-6 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[18px] font-medium">{tx("Safe to spend", "Можно потратить")}</p>
          <p className="mt-1 text-[clamp(36px,3.4vw,52px)] font-semibold leading-none tracking-[-0.04em] numbers">{fmt(SAMPLE_SAFE_TO_SPEND)}</p>
        </div>
        <button type="button" aria-expanded={why} aria-controls="why-amount" onClick={() => setWhy(!why)} className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 rounded-full border border-[#ed5c18]/60 px-5 text-[15px] font-medium transition-colors hover:bg-white/10 focus-visible:!outline-white">
          <CircleHelp size={18} aria-hidden="true" className="text-[#ff6c26]" />{tx("Why this amount?", "Почему эта сумма?")}
        </button>
      </div>
      {why && (
        <p id="why-amount" className="land-text mt-5 numbers">{tx(
          `Income ${fmt(income)}, minus ${fmt(expenses)} already spent, leaves ${fmt(SAMPLE_LEFT)}. The four amounts below are promised, so they are not free.`,
          `Доход ${fmt(income)} минус уже потраченные ${fmt(expenses)}: остаётся ${fmt(SAMPLE_LEFT)}. Четыре суммы ниже уже обещаны, поэтому они не свободны.`,
        )}</p>
      )}
      <div aria-hidden="true" className="relative mt-8 flex h-3 gap-[3px]">
        <span className="rounded-l-full bg-[linear-gradient(90deg,#fdbe9a,#ed5c18_70%)]" style={{ width: share(SAMPLE_SAFE_TO_SPEND) }} />
        {factors.map(({ label, amount }) => <span key={label} className="bg-white/20 last:rounded-r-full" style={{ width: share(amount) }} />)}
        <span className="absolute top-1/2 grid h-7 w-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-orange" style={{ left: share(SAMPLE_SAFE_TO_SPEND) }}><span className="h-2.5 w-2.5 rounded-full bg-white" /></span>
      </div>
      <div className="mt-4 flex justify-between gap-4 text-[16px] numbers"><span>{fmt(0)}</span><span>{tx(`${fmt(SAMPLE_LEFT)} left`, `Остаток ${fmt(SAMPLE_LEFT)}`)}</span></div>
      <h3 className="mt-8 text-[18px] font-medium">{tx("Key factors", "Ключевые факторы")}</h3>
      <dl className="mt-4 space-y-3 text-[17px]">
        {factors.map(({ label, amount, Icon }) => (
          <div key={label} className="flex items-center gap-4">
            <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-orange"><Icon size={18} /></span>
            <dt className="min-w-0 flex-1">{label}</dt><dd className="whitespace-nowrap font-medium numbers">−{fmt(amount)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
