"use client";

import { ChevronDown } from "lucide-react";
import type { FinanceSummary } from "@/lib/api";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import { monthFigures } from "@/lib/month";

/** The month the answers are about, straight from the finance API. */
export default function Figures({ summary }: { summary: FinanceSummary }) {
  const tx = useText();
  const locale = useLocale();
  const fmt = (minor: number | null) => (minor === null ? "—" : formatMinorAsTenge(minor, locale));
  const { left, perDay, short } = monthFigures(summary);
  const safe = summary.safe_to_spend_minor;
  const rows: [string, number | null][] = [
    [tx("Left now", "Осталось сейчас"), left],
    [tx("Unpaid bills", "Неоплаченные счета"), summary.bills_unpaid_minor],
    [tx("Left in budgets", "Остаток бюджетов"), summary.budgets_set_aside_minor],
    [tx("Goals", "Цели"), summary.goals_set_aside_minor],
    [tx("Reserve", "Резерв"), summary.reserve_minor],
  ];
  const note = safe === null
    ? tx("No income is recorded this month", "Доход за этот месяц не записан")
    : short > 0
      ? tx(`${fmt(short)} short of what is set aside`, `Не хватает ${fmt(short)} на отложенное`)
      : tx(`About ${fmt(perDay)} a day`, `Около ${fmt(perDay)} в день`);
  const list = (
    <dl className="mt-3 divide-y divide-border border-t border-border text-label">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-3 py-2">
          <dt className="text-ink-soft">{label}</dt>
          <dd className="font-semibold numbers">{value === null ? tx("Not set", "Не указан") : fmt(value)}</dd>
        </div>
      ))}
    </dl>
  );
  const title = tx("Safe to spend this month", "Можно потратить в этом месяце");
  return (
    <>
      <aside aria-label={tx("Your figures now", "Ваши данные сейчас")} className="hidden self-start xl:sticky xl:top-24 xl:block">
        <p className="text-label text-ink-soft">{title}</p>
        <p className="mt-1 text-figure font-bold numbers">{fmt(safe)}</p>
        <p className="mt-1 text-caption text-ink-soft">{note}</p>
        {list}
      </aside>
      <details className="group border-y border-border py-1 xl:hidden">
        <summary className="flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-x-3 text-label">
          <span className="text-ink-soft">{title}</span>
          <span className="flex items-center gap-2"><b className="text-body numbers">{fmt(safe)}</b><ChevronDown size={16} strokeWidth={1.75} className="text-ink-soft group-open:rotate-180" /></span>
        </summary>
        <p className="text-caption text-ink-soft">{note}</p>
        {list}
      </details>
    </>
  );
}
