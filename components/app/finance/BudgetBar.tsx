"use client";

import { type Budget } from "@/lib/api";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import { FILL, toneOf } from "../tones";

export default function BudgetBar({ budget }: { budget: Budget }) {
  const tx = useText();
  const locale = useLocale();
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale);
  const over = budget.remaining_minor < 0;
  const share = Math.min(100, (budget.spent_minor / Math.max(1, budget.limit_minor)) * 100);
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-[13px]">
        <span className="font-bold">{budget.category}</span>
        <span className={`numbers ${over ? "font-bold text-danger" : "text-ink-soft"}`}>
          {over
            ? tx(`${fmt(-budget.remaining_minor)} over`, `перерасход ${fmt(-budget.remaining_minor)}`)
            : tx(`${fmt(budget.remaining_minor)} left`, `осталось ${fmt(budget.remaining_minor)}`)}
        </span>
      </div>
      <div className="mt-1.5 h-2 rounded-full bg-ink/10">
        <div className={`h-2 rounded-full ${over ? "bg-danger" : FILL[toneOf(budget.category)]}`} style={{ width: `${share}%` }} />
      </div>
      <p className="mt-1 text-[12px] text-ink-soft numbers">
        {tx(`${fmt(budget.spent_minor)} of ${fmt(budget.limit_minor)}`, `${fmt(budget.spent_minor)} из ${fmt(budget.limit_minor)}`)}
        {" · "}
        {budget.period === "weekly" ? tx("this week", "эта неделя") : tx("this month", "этот месяц")}
      </p>
    </div>
  );
}
