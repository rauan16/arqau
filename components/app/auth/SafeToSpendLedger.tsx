"use client";

import { type FinanceSummary } from "@/lib/api";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import { monthFigures } from "@/lib/month";

/**
 * How "safe to spend" is counted. In words until the server has figures: a
 * visitor never sees an invented amount.
 */
export default function SafeToSpendLedger({ summary }: { summary?: FinanceSummary }) {
  const tx = useText();
  const locale = useLocale();
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale);
  const row = (sign: string, name: string, words: string, minor?: number | null) => ({ sign, name, words, minor });
  const rows = [
    row("", tx("Income this month", "Доходы за месяц"), tx("salary and other money received", "зарплата и другие поступления"), summary?.month_income_minor),
    ...(summary && summary.carried_over_minor > 0 ? [row("+", tx("Left from last month", "Остаток с прошлого месяца"), "", summary.carried_over_minor)] : []),
    row("−", tx("Expenses", "Расходы"), tx("what you have already spent", "что уже потрачено"), summary?.month_expense_minor),
    row("−", tx("Unpaid bills", "Неоплаченные счета"), tx("rent, loans, internet", "аренда, кредит, интернет"), summary?.bills_unpaid_minor),
    row("−", tx("Budgets and goals", "Бюджеты и цели"), tx("what you plan to use or save", "что запланировано потратить или отложить"), summary && summary.budgets_set_aside_minor + summary.goals_set_aside_minor),
    row("−", tx("Reserve", "Резерв"), tx("what you decided not to touch", "что вы решили не трогать"), summary?.reserve_minor),
  ];
  const safe = summary?.safe_to_spend_minor;
  const short = summary ? monthFigures(summary).short : 0;
  return (
    <section aria-label={tx("How safe to spend is counted", "Как считается доступная сумма")}>
      <h2 className="text-label font-semibold text-ink-soft">{summary ? tx("Your month so far", "Ваш месяц на сегодня") : tx("What ARQAU counts for you", "Что считает ARQAU")}</h2>
      <dl className="mt-3 border-t border-ink">
        {rows.map(({ sign, name, words, minor }) => (
          <div key={name} className="grid min-h-14 grid-cols-[20px_1fr_auto] items-center gap-x-2 border-b border-border py-2">
            <span aria-hidden="true" className="text-title text-ink-muted">{sign}</span>
            <dt className="text-body font-semibold">
              {name}
              {!summary && <span className="block text-label font-normal text-ink-soft">{words}</span>}
            </dt>
            {summary && <dd className={minor ? "whitespace-nowrap text-body font-semibold numbers" : "text-label text-ink-soft"}>{minor ? fmt(minor) : tx("not added", "не добавлено")}</dd>}
          </div>
        ))}
        <div className="grid min-h-16 grid-cols-[20px_1fr_auto] items-center gap-x-2 border-t border-ink py-3">
          <span aria-hidden="true" className="text-title text-orange-dark">=</span>
          <dt className="text-title font-bold">
            {tx("You can spend", "Можно потратить")}
            {!summary && <span className="block text-label font-normal text-ink-soft">{tx("until the end of the month", "до конца месяца")}</span>}
          </dt>
          {summary && <dd className="whitespace-nowrap text-figure font-bold numbers">{safe == null ? "—" : fmt(safe)}</dd>}
        </div>
      </dl>
      {short > 0 && <p className="text-label text-danger">{tx(`${fmt(short)} short of what is set aside.`, `Не хватает ${fmt(short)} на всё, что отложено.`)}</p>}
    </section>
  );
}
