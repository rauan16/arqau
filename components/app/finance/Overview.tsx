"use client";

import { AlertCircle, Pencil } from "lucide-react";
import { type FinanceSummary, type FinancialSettings } from "@/lib/api";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import { iconButton, panel, smallButton } from "../ui";
import type { Task } from "./forms";

/** The one figure that matters, and the sum behind it. Every amount comes from the server. */
export default function FinanceOverview({ summary, settings, overdue, open, onShowBills }: {
  summary: FinanceSummary; settings: FinancialSettings; overdue: number; open: (task: Task) => void; onShowBills: () => void;
}) {
  const tx = useText();
  const locale = useLocale();
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale);
  const left = summary.month_net_minor + summary.carried_over_minor;
  const aside = summary.bills_unpaid_minor + summary.budgets_set_aside_minor + summary.goals_set_aside_minor + (summary.reserve_minor ?? 0);
  const safe = summary.safe_to_spend_minor;
  // "About" needs no tiyn.
  const perDay = fmt(Math.floor((summary.safe_to_spend_per_day_minor ?? 0) / 100) * 100);
  // The server reports zero when the month is short; the same sum says by how much.
  const short = safe === 0 ? Math.max(0, aside - left) : 0;

  return (
    <section aria-label={tx("This month", "Этот месяц")} className={`${panel} grid gap-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-10`}>
      <div className="flex flex-col items-start">
        <h2 className="text-label font-medium text-ink-soft">{tx("Safe to spend this month", "Можно потратить в этом месяце")}</h2>
        {safe === null ? (
          <>
            <p className="mt-1 text-display font-bold numbers">—</p>
            <p className="mt-2 text-body text-ink-soft">{tx("Add this month's income to see how much you can spend.", "Добавьте доход за этот месяц, чтобы увидеть, сколько можно потратить.")}</p>
            <button type="button" onClick={() => open({ kind: "transaction", type: "income" })} className={`${smallButton} mt-4`}>{tx("Add income", "Добавить доход")}</button>
          </>
        ) : (
          <>
            <p className="mt-1 text-page font-bold tracking-[-0.02em] numbers sm:text-display">{fmt(safe)}</p>
            {short > 0
              ? <p className="mt-2 text-body font-semibold text-danger">{tx(`${fmt(short)} short of what is set aside.`, `Не хватает ${fmt(short)} на всё, что отложено.`)}</p>
              : <p className="mt-2 text-body text-ink-soft">{tx(`About ${perDay} a day until the end of the month.`, `Около ${perDay} в день до конца месяца.`)}</p>}
          </>
        )}
        {overdue > 0 && (
          <button type="button" onClick={onShowBills} className={`${smallButton} mt-4 text-danger`}><AlertCircle size={15} /> {tx(`Overdue bills: ${overdue}`, `Просроченные счета: ${overdue}`)}</button>
        )}
      </div>
      <div className="grid gap-6 border-t border-border pt-5 sm:grid-cols-2 sm:gap-8 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0">
        <Sum title={tx("Money this month", "Деньги за месяц")} total={[tx("Left", "Осталось"), fmt(left)]}>
          <Row label={tx("Income", "Доходы")} value={`+${fmt(summary.month_income_minor)}`} tone="text-success" />
          <Row label={tx("Expenses", "Расходы")} value={`−${fmt(summary.month_expense_minor)}`} />
          <Row
            label={tx("From last month", "С прошлого месяца")}
            value={settings.carried_over_minor === null ? tx("Not set", "Не указано") : `+${fmt(summary.carried_over_minor)}`}
            edit={{ label: tx("Change what was left from last month", "Изменить остаток с прошлого месяца"), run: () => open({ kind: "carried" }) }}
          />
        </Sum>
        <Sum title={tx("Set aside", "Отложено")} total={[tx("Total", "Всего"), fmt(aside)]}>
          <Row label={tx("Unpaid bills", "Неоплаченные счета")} value={fmt(summary.bills_unpaid_minor)} />
          <Row label={tx("Left in budgets", "Остаток бюджетов")} value={fmt(summary.budgets_set_aside_minor)} />
          <Row label={tx("Goals this month", "Цели на месяц")} value={fmt(summary.goals_set_aside_minor)} />
          <Row
            label={tx("Reserve", "Резерв")}
            value={summary.reserve_minor === null ? tx("Not set", "Не указано") : fmt(summary.reserve_minor)}
            edit={{ label: tx("Change the reserve", "Изменить резерв"), run: () => open({ kind: "reserve" }) }}
          />
        </Sum>
      </div>
    </section>
  );
}

function Sum({ title, total, children }: { title: string; total: [string, string]; children: React.ReactNode }) {
  return (
    <div className="flex flex-col">
      <h3 className="text-label font-semibold">{title}</h3>
      <dl className="mt-2 flex flex-1 flex-col text-body">
        {children}
        <div className="mt-auto flex items-baseline justify-between gap-3 border-t border-border pt-2.5 font-bold"><dt>{total[0]}</dt><dd className="whitespace-nowrap numbers">{total[1]}</dd></div>
      </dl>
    </div>
  );
}

function Row({ label, value, tone = "", edit }: { label: string; value: string; tone?: string; edit?: { label: string; run: () => void } }) {
  return (
    <div className="flex min-h-8 items-center justify-between gap-2 pb-1">
      <dt className="flex min-w-0 items-center gap-0.5 text-ink-soft">
        {label}
        {edit && <button type="button" onClick={edit.run} aria-label={edit.label} className={iconButton}><Pencil size={14} /></button>}
      </dt>
      <dd className={`whitespace-nowrap font-semibold numbers ${tone}`}>{value}</dd>
    </div>
  );
}
