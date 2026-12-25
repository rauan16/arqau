"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { type FinanceSummary } from "@/lib/api";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import { monthFigures } from "@/lib/month";
import { panel, smallPrimary } from "../ui";
import type { NextStep } from "./nextStep";

/** The one large figure, what it is made of, and what to do next. */
export default function Month({ summary, step }: { summary: FinanceSummary; step: NextStep | null }) {
  const tx = useText();
  const locale = useLocale();
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale);
  const safe = summary.safe_to_spend_minor;
  const { left, perDay, short } = monthFigures(summary);

  if (safe === null && summary.transaction_count === 0) {
    return (
      <section aria-label={tx("This month", "Этот месяц")} className={panel}>
        <h2 className="text-title font-bold">{tx("Start with this month's income", "Начните с дохода за этот месяц")}</h2>
        <p className="mt-2 max-w-[560px] text-body text-ink-soft">{tx(
          "Nothing is recorded yet. Add your income and expenses, and ARQAU will show how much you can safely spend until the end of the month.",
          "Записей пока нет. Добавьте доходы и расходы, и ARQAU покажет, сколько можно потратить до конца месяца.",
        )}</p>
        <Link href="/dashboard/finance" className={`${smallPrimary} mt-5`}>{tx("Add a transaction", "Добавить операцию")}</Link>
        <Step step={step} />
      </section>
    );
  }

  return (
    <section aria-label={tx("This month", "Этот месяц")} className={panel}>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:gap-10">
        <div>
          <h2 className="text-label font-medium text-ink-soft">{tx("Safe to spend this month", "Можно потратить в этом месяце")}</h2>
          <p className="mt-1 text-page font-bold tracking-[-0.02em] numbers sm:text-display">{safe === null ? "—" : fmt(safe)}</p>
          {safe === null ? (
            <p className="mt-2 text-body text-ink-soft">
              {tx("Unknown until this month's income is recorded.", "Неизвестно, пока не записан доход за этот месяц.")}{" "}
              <Link href="/dashboard/finance" className="font-semibold text-orange-dark underline">{tx("Add income", "Добавить доход")}</Link>
            </p>
          ) : short > 0 ? (
            <p className="mt-2 text-body font-semibold text-danger">{tx(`${fmt(short)} short of what is set aside.`, `Не хватает ${fmt(short)} на всё, что отложено.`)}</p>
          ) : (
            <p className="mt-2 text-body text-ink-soft">{tx(`About ${fmt(perDay)} a day until the end of the month.`, `Около ${fmt(perDay)} в день до конца месяца.`)}</p>
          )}
        </div>
        <dl className="grid content-center gap-x-6 gap-y-3 border-t border-border pt-5 text-body sm:grid-cols-3 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0">
          <Figure label={tx("Income", "Доходы")} value={fmt(summary.month_income_minor)} note={summary.carried_over_minor > 0 ? tx(`and ${fmt(summary.carried_over_minor)} from last month`, `и ${fmt(summary.carried_over_minor)} с прошлого месяца`) : ""} />
          <Figure label={tx("Expenses", "Расходы")} value={fmt(summary.month_expense_minor)} />
          <Figure label={tx("Left now", "Осталось сейчас")} value={fmt(left)} note={tx("before bills and plans", "до счетов и планов")} />
        </dl>
      </div>
      {safe !== null && <Division summary={summary} safe={safe} short={short} />}
      <Step step={step} />
    </section>
  );
}

function Figure({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="grid grid-cols-[1fr_auto] items-baseline gap-x-3 sm:block">
      <dt className="text-label text-ink-soft">{label}</dt>
      <dd className="whitespace-nowrap text-title font-bold numbers sm:mt-1">{value}</dd>
      {note && <dd className="text-caption text-ink-soft numbers max-sm:col-span-2">{note}</dd>}
    </div>
  );
}

/** This month's money, divided. The parts always add up to the total above them. */
function Division({ summary, safe, short }: { summary: FinanceSummary; safe: number; short: number }) {
  const tx = useText();
  const locale = useLocale();
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale);
  const money = summary.month_income_minor + summary.carried_over_minor;
  const parts = ([
    [tx("Spent", "Потрачено"), summary.month_expense_minor, "bg-ink"],
    [tx("Unpaid bills", "Неоплаченные счета"), summary.bills_unpaid_minor, "bg-ink/70"],
    [tx("Left in budgets", "Остаток бюджетов"), summary.budgets_set_aside_minor, "bg-ink/50"],
    [tx("Goals", "Цели"), summary.goals_set_aside_minor, "bg-ink/35"],
    [tx("Reserve", "Резерв"), summary.reserve_minor ?? 0, "bg-ink/20"],
    [tx("Safe to spend", "Можно потратить"), safe, "bg-orange"],
  ] as [string, number, string][]).filter(([, minor]) => minor > 0);
  return (
    <div className="mt-6 border-t border-border pt-5">
      <h3 className="text-label font-semibold numbers">{short > 0
        ? tx(`Needed this month: ${fmt(money + short)}. Available: ${fmt(money)}`, `Нужно в этом месяце: ${fmt(money + short)}. Есть: ${fmt(money)}`)
        : tx(`Where this month's ${fmt(money)} go`, `Куда идут ${fmt(money)} этого месяца`)}</h3>
      <div aria-hidden="true" className="mt-3 flex h-4 gap-0.5 overflow-hidden rounded-control">
        {parts.map(([label, minor, tone]) => <span key={label} className={`min-w-1 ${tone}`} style={{ flex: `${minor} 1 0%` }} />)}
      </div>
      <ul className="mt-3 grid gap-x-8 gap-y-1.5 text-body sm:grid-cols-2 lg:grid-cols-3">
        {parts.map(([label, minor, tone]) => (
          <li key={label} className="flex items-baseline gap-2">
            <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-sm ${tone}`} />
            <span className="text-ink-soft">{label}</span>
            <span className="ml-auto whitespace-nowrap font-semibold numbers">{fmt(minor)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Step({ step }: { step: NextStep | null }) {
  const tx = useText();
  const locale = useLocale();
  if (!step) return null;
  const sum = "minor" in step ? formatMinorAsTenge(step.minor, locale) : "";
  const urgent = step.kind === "overdue" || step.kind === "over_budget";
  const texts = (): [string, string] => {
    switch (step.kind) {
      case "overdue": return [tx(`${step.name} is overdue: ${sum}`, `Просрочен счёт «${step.name}»: ${sum}`), tx("Open bills", "Открыть счета")];
      case "over_budget": return [tx(`${step.name} is over its budget by ${sum}`, `Бюджет «${step.name}» превышен на ${sum}`), tx("Open budgets", "Открыть бюджеты")];
      case "due_soon": {
        const when = step.days === 0 ? tx("today", "сегодня") : step.days === 1 ? tx("tomorrow", "завтра") : tx(`in ${step.days} days`, `через ${step.days} дн.`);
        return [tx(`${step.name} is due ${when}: ${sum}`, `Счёт «${step.name}» нужно оплатить ${when}: ${sum}`), tx("Open bills", "Открыть счета")];
      }
      case "near_limit": return [step.weekly
        ? tx(`${sum} left in the ${step.name} budget this week`, `В бюджете «${step.name}» на эту неделю осталось ${sum}`)
        : tx(`${sum} left in the ${step.name} budget this month`, `В бюджете «${step.name}» на этот месяц осталось ${sum}`), tx("Open budgets", "Открыть бюджеты")];
      case "goal_behind": return [tx(`${sum} left to save for ${step.name} this month`, `До плана по цели «${step.name}» в этом месяце осталось ${sum}`), tx("Open goals", "Открыть цели")];
      case "no_reserve": return [tx("No reserve is set, so none is kept out of what you can spend", "Резерв не указан, поэтому он не вычтен из доступной суммы"), tx("Set a reserve", "Указать резерв")];
      case "goal_done": return [tx(`This month's plan for ${step.name} is met: ${sum} saved`, `План месяца по цели «${step.name}» выполнен: отложено ${sum}`), tx("Open goals", "Открыть цели")];
    }
  };
  const [text, action] = texts();
  return (
    <div className="mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-border pt-4 text-body">
      <p className="min-w-0 [overflow-wrap:anywhere]"><span className="text-ink-soft">{tx("Next", "Дальше")}: </span><span className={`font-semibold ${urgent ? "text-danger" : ""}`}>{text}</span></p>
      <Link href={step.kind === "no_reserve" ? "/dashboard/finance" : "/dashboard/finance#plans"} className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-orange-dark hover:underline">{action} <ArrowRight size={16} aria-hidden="true" /></Link>
    </div>
  );
}
