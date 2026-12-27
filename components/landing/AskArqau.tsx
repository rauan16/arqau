"use client";

import { useState } from "react";
import { ChartPie, ChevronDown, MessageCircleQuestion, ReceiptText, WalletCards, CalendarCheck } from "lucide-react";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import { freeMoney, moneyLeft, safeToSpend, SAMPLE_WAGES as W, type Month } from "@/lib/sampleMonth";

/** Questions people ask the assistant, answered from the month set above. Counted here, without AI, and it says so. */
export default function AskArqau({ month }: { month: Month }) {
  const tx = useText();
  const locale = useLocale();
  const [asked, setAsked] = useState(0);
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale).replaceAll(" ", "\u00a0");
  const share = (minor: number) => `${Math.round((minor / month.income) * 100)}%`;
  const { income, expenses, needs } = month;
  const left = moneyLeft(month);
  const free = freeMoney(month);
  const promised = needs.bills + needs.budgets + needs.goals + needs.reserve;
  const questions = [
    {
      Icon: WalletCards, q: tx("How much can I spend this month?", "Сколько я могу потратить в этом месяце?"),
      a: free >= 0
        ? tx(`${fmt(safeToSpend(month))}. The rest of the ${fmt(left)} is set aside for bills, budgets, your goal and the reserve.`, `${fmt(safeToSpend(month))}. Остальное из ${fmt(left)} отложено на счета, бюджеты, цель и резерв.`)
        : tx(`Nothing extra: your plans are ${fmt(-free)} short. Reduce the goal first, bills come last.`, `Лишних денег нет: на планы не хватает ${fmt(-free)}. Сначала уменьшите цель, счета трогайте последними.`),
    },
    {
      Icon: ReceiptText, q: tx("Is there enough for my bills?", "Хватит ли денег на счета?"),
      a: left >= needs.bills
        ? tx(`Yes. ${fmt(needs.bills)} is due and ${fmt(left)} is left.`, `Да. Нужно ${fmt(needs.bills)}, а осталось ${fmt(left)}.`)
        : tx(`Not yet. ${fmt(needs.bills)} is due, ${fmt(needs.bills - Math.max(0, left))} is missing.`, `Пока нет. Нужно ${fmt(needs.bills)}, не хватает ${fmt(needs.bills - Math.max(0, left))}.`),
    },
    {
      Icon: ChartPie, q: tx("Where does my income go?", "Куда уходит мой доход?"),
      a: tx(`${share(expenses)} of ${fmt(income)} is already spent. Another ${share(promised)} is needed for bills, budgets, your goal and the reserve.`, `${share(expenses)} из ${fmt(income)} уже потрачено. Ещё ${share(promised)} нужно на счета, бюджеты, цель и резерв.`),
    },
    {
      Icon: CalendarCheck, q: tx("How much can I get before payday?", "Сколько можно получить до зарплаты?"),
      a: tx(`Up to ${fmt(W.available)}: half of the ${fmt(W.earned)} earned in approved shifts. The employer decides and pays.`, `До ${fmt(W.available)}: половину из ${fmt(W.earned)}, заработанных в подтверждённых сменах. Решает и платит работодатель.`),
    },
  ];
  return (
    <article id="assistant" className="scroll-mt-24 flex flex-col rounded-[24px] border border-white/15 bg-white/[0.07] p-6 sm:p-7">
      <div className="flex items-center justify-between gap-3"><h3 className="text-[22px] font-semibold tracking-[-0.02em]">{tx("AI Financial Assistant", "Финансовый ИИ-ассистент")}</h3><MessageCircleQuestion size={20} aria-hidden="true" className="text-[#ff6c26]" /></div>
      <ul className="mt-5 flex-1 divide-y divide-white/15 border-y border-white/15">
        {questions.map(({ Icon, q, a }, index) => {
          const open = asked === index;
          return (
            <li key={q}>
              <button type="button" aria-expanded={open} onClick={() => setAsked(open ? -1 : index)} className="flex min-h-14 w-full cursor-pointer items-center gap-3 py-3 text-left text-[16px] font-medium leading-[1.35] focus-visible:!outline-white">
                <Icon size={19} aria-hidden="true" className="shrink-0 text-[#ff6c26]" />
                <span className="min-w-0 flex-1">{q}</span>
                <ChevronDown size={18} aria-hidden="true" className={`shrink-0 text-white/60 transition-transform ${open ? "rotate-180" : ""}`} />
              </button>
              {open && <p className="land-text pb-4 pl-[31px] numbers">{a}</p>}
            </li>
          );
        })}
      </ul>
      <p className="land-note mt-4">{tx(
        "Answers here are counted by ARQAU without AI. In the application an AI model explains the same figures in words.",
        "Здесь ответы рассчитаны ARQAU без ИИ. В приложении те же цифры словами объясняет модель ИИ.",
      )}</p>
    </article>
  );
}
