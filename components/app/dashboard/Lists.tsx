"use client";

import Link from "next/link";
import { type Budget, type FinanceSummary, type Goal, type PlannedBill, type Transaction } from "@/lib/api";
import { formatDay } from "@/lib/appText";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import BudgetBar from "../finance/BudgetBar";
import { transactionDay, transactionName } from "../finance/History";
import { owedPayments } from "../finance/Plans";
import { CategoryTile } from "../tones";
import { EmptyNote } from "../ui";
import { upcomingBills } from "./nextStep";

const BILLS = 4;
const GOALS = 2;
const BUDGETS = 3;
/** How many transactions the page asks for. */
export const RECENT = 6;

export function Heading({ title, link, href }: { title: string; link: string; href: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-title font-bold">{title}</h2>
      <Link href={href} className="-my-2 inline-flex min-h-11 shrink-0 items-center text-label font-semibold text-orange-dark hover:underline">{link}</Link>
    </div>
  );
}

export function UpcomingBills({ bills, summary, today }: { bills: PlannedBill[]; summary?: FinanceSummary; today: string }) {
  const tx = useText();
  const locale = useLocale();
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale);
  const upcoming = upcomingBills(bills, today);
  return (
    <>
      {summary && bills.length > 0 && <p className="mt-1 text-label text-ink-soft">{tx("To pay by the end of the month", "Оплатить до конца месяца")}: <b className="text-ink numbers">{fmt(summary.bills_unpaid_minor)}</b></p>}
      {upcoming.length === 0 && <EmptyNote>{bills.length
        ? tx("Nothing to pay right now.", "Сейчас платить нечего.")
        : tx("No bills yet. Add rent, internet or a loan, and that money will be kept out of what you can spend.", "Счетов пока нет. Добавьте аренду, интернет или кредит, и эти деньги не попадут в сумму, которую можно потратить.")}</EmptyNote>}
      <ul className="mt-2 divide-y divide-border empty:hidden">
        {upcoming.slice(0, BILLS).map((bill) => {
          const owed = owedPayments(bill, today.slice(0, 7));
          const overdue = bill.status === "overdue";
          return (
            <li key={bill.id} className="flex items-center gap-3 py-2.5">
              <CategoryTile name={`${bill.category ?? ""} ${bill.title}`} />
              <span className="min-w-0 flex-1">
                <span className="block break-words text-body font-semibold">{bill.title}</span>
                <span className={`block text-caption ${overdue ? "font-semibold text-danger" : "text-ink-soft"}`}>
                  {overdue ? tx(`Overdue since ${formatDay(bill.due_date, locale)}`, `Просрочен с ${formatDay(bill.due_date, locale)}`) : tx(`Due ${formatDay(bill.due_date, locale)}`, `Оплатить до ${formatDay(bill.due_date, locale)}`)}
                  {owed > 1 && tx(`, ${owed} payments`, `, платежей: ${owed}`)}
                </span>
              </span>
              <span className="whitespace-nowrap text-body font-semibold numbers">{fmt(bill.amount_minor * owed)}</span>
            </li>
          );
        })}
      </ul>
      {upcoming.length > BILLS && <p className="border-t border-border pt-2.5 text-label text-ink-soft">{tx(`${upcoming.length - BILLS} more in Finance`, `Ещё в «Финансах»: ${upcoming.length - BILLS}`)}</p>}
    </>
  );
}

export function Plans({ goals, budgets }: { goals: Goal[]; budgets: Budget[] }) {
  const tx = useText();
  const locale = useLocale();
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale);
  // Goals with a plan for the month first, then the budgets closest to their limit.
  const active = goals.filter((goal) => goal.status === "active").sort((a, b) => Number(!!b.monthly_plan_minor) - Number(!!a.monthly_plan_minor));
  const tight = [...budgets].sort((a, b) => b.spent_minor / Math.max(1, b.limit_minor) - a.spent_minor / Math.max(1, a.limit_minor));
  const hidden = Math.max(0, active.length - GOALS) + Math.max(0, tight.length - BUDGETS);
  if (!active.length && !tight.length) {
    return <EmptyNote>{tx("No goals or budgets yet. Set a limit for a category or a goal to follow it here.", "Целей и бюджетов пока нет. Задайте лимит для категории или цель, и они появятся здесь.")}</EmptyNote>;
  }
  return (
    <>
      <ul className="mt-4 space-y-4">
        {active.slice(0, GOALS).map((goal) => (
          <li key={goal.id}>
            <div className="flex items-baseline justify-between gap-3 text-label">
              <span className="min-w-0 break-words font-bold">{goal.title}</span>
              <span className="whitespace-nowrap text-ink-soft numbers">{tx(`${goal.progress_pct}% saved`, `накоплено ${goal.progress_pct}%`)}</span>
            </div>
            <div aria-hidden="true" className="mt-1.5 h-2 rounded-full bg-orange-soft"><div className="h-2 rounded-full bg-orange" style={{ width: `${Math.min(100, goal.progress_pct)}%` }} /></div>
            <p className="mt-1 text-caption text-ink-soft numbers">{goal.monthly_plan_minor
              ? tx(`This month: ${fmt(goal.saved_this_month_minor)} of ${fmt(goal.monthly_plan_minor)} planned`, `В этом месяце: ${fmt(goal.saved_this_month_minor)} из ${fmt(goal.monthly_plan_minor)} по плану`)
              : tx(`${fmt(goal.current_minor)} of ${fmt(goal.target_minor)}`, `${fmt(goal.current_minor)} из ${fmt(goal.target_minor)}`)}</p>
          </li>
        ))}
        {tight.slice(0, BUDGETS).map((budget) => <li key={budget.id}><BudgetBar budget={budget} /></li>)}
      </ul>
      {hidden > 0 && <p className="mt-3 text-label text-ink-soft">{tx(`${hidden} more in Finance`, `Ещё в «Финансах»: ${hidden}`)}</p>}
    </>
  );
}

export function RecentTransactions({ items }: { items: Transaction[] }) {
  const tx = useText();
  const locale = useLocale();
  if (!items.length) return <EmptyNote>{tx("No transactions yet.", "Операций пока нет.")}</EmptyNote>;
  return (
    <ul className="mt-2 divide-y divide-border">
      {items.map((item) => {
        const name = transactionName(item, tx);
        const details = [item.merchant, item.description].filter((text) => text && text !== name).join(", ");
        return (
          <li key={item.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 py-2 sm:grid-cols-[auto_minmax(0,1fr)_auto_7rem]">
            <CategoryTile name={name} income={item.type === "income"} />
            <span className="min-w-0 truncate text-body">
              <span className="font-semibold">{name}</span>{details && <span className="text-ink-soft max-sm:hidden"> {details}</span>}
              <span className="block truncate text-caption text-ink-soft sm:hidden">{[transactionDay(item, locale), details].filter(Boolean).join(", ")}</span>
            </span>
            <span className={`whitespace-nowrap text-body font-semibold numbers ${item.type === "income" ? "text-success" : ""}`}>{item.type === "income" ? "+" : "−"}{formatMinorAsTenge(item.amount_minor, locale)}</span>
            <span className="hidden text-right text-label text-ink-soft numbers sm:block">{transactionDay(item, locale)}</span>
          </li>
        );
      })}
    </ul>
  );
}
