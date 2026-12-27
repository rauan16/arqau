"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { type Budget, type FinanceSummary, type Goal, type PlannedBill } from "@/lib/api";
import { formatDay } from "@/lib/appText";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import { CategoryTile } from "../tones";
import { dangerIconButton, EmptyNote, iconButton, smallButton, StatusBadge } from "../ui";
import BudgetBar from "./BudgetBar";
import type { Task } from "./forms";

type Open = (task: Task) => void;

function Heading({ title, add, onAdd }: { title: string; add: string; onAdd: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-title font-bold">{title}</h2>
      <button type="button" onClick={onAdd} className={smallButton}><Plus size={15} /> {add}</button>
    </div>
  );
}

/** Unpaid payments of an overdue monthly bill, this month's included: what the server adds up. */
export function owedPayments(bill: PlannedBill, month: string): number {
  if (!bill.repeats_monthly || bill.status !== "overdue") return 1;
  const at = (value: string) => Number(value.slice(0, 4)) * 12 + Number(value.slice(5, 7));
  return Math.max(1, at(month) - at(bill.due_date) + 1);
}

/** Overdue first, then by date, paid ones last. */
export function sortBills(bills: PlannedBill[]): PlannedBill[] {
  const order = { overdue: 0, due: 1, paid: 2 };
  return [...bills].sort((a, b) => order[a.status] - order[b.status] || a.due_date.localeCompare(b.due_date));
}

export function Bills({ bills, summary, month, open }: {
  bills: PlannedBill[]; summary: FinanceSummary; month: string; open: Open;
}) {
  const tx = useText();
  const locale = useLocale();
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale);
  const status = (bill: PlannedBill) => (bill.status === "overdue" ? "overdue" : bill.status === "paid" || bill.due_date.slice(0, 7) > month && bill.paid_on?.slice(0, 7) === month ? "paid" : "");

  return (
    <>
      <Heading title={tx("Bills", "Счета")} add={tx("Add bill", "Счёт")} onAdd={() => open({ kind: "bill" })} />
      {bills.length === 0 ? (
        <EmptyNote>{tx("No bills yet. Add rent, internet or a loan, and that money will be kept out of what you can spend.", "Счетов пока нет. Добавьте аренду, интернет или кредит, и эти деньги не попадут в сумму, которую можно потратить.")}</EmptyNote>
      ) : (
        <p className="mt-1 text-label text-ink-soft">{tx("To pay by the end of the month", "Оплатить до конца месяца")}: <b className="text-ink numbers">{fmt(summary.bills_unpaid_minor)}</b></p>
      )}
      <ul className="mt-2 divide-y divide-border">
        {sortBills(bills).map((bill) => {
          const owed = owedPayments(bill, month);
          const state = status(bill);
          return (
            <li key={bill.id} className="py-3">
              <div className="flex items-start gap-3">
                <CategoryTile name={`${bill.category ?? ""} ${bill.title}`} />
                <div className="min-w-0 flex-1">
                  <p className="break-words text-body font-semibold">{bill.title}</p>
                  <p className={`text-caption ${bill.status === "overdue" ? "font-semibold text-danger" : "text-ink-soft"}`}>
                    {bill.status === "paid" ? tx(`Paid ${formatDay(bill.paid_on, locale)}`, `Оплачен ${formatDay(bill.paid_on, locale)}`)
                      : bill.status === "overdue" ? tx(`Was due ${formatDay(bill.due_date, locale)}`, `Нужно было до ${formatDay(bill.due_date, locale)}`)
                      : state === "paid" ? tx(`Next: ${formatDay(bill.due_date, locale)}`, `Следующий: ${formatDay(bill.due_date, locale)}`)
                      : tx(`Due ${formatDay(bill.due_date, locale)}`, `Оплатить до ${formatDay(bill.due_date, locale)}`)}
                  </p>
                  {(bill.repeats_monthly || bill.category) && <p className="break-words text-caption text-ink-soft">{[bill.repeats_monthly && tx("Every month", "Каждый месяц"), bill.category].filter(Boolean).join(" · ")}</p>}
                </div>
                <div className="shrink-0 text-right">
                  <p className="whitespace-nowrap text-body font-semibold numbers">{fmt(bill.amount_minor)}</p>
                  {owed > 1 && <p className="text-caption font-semibold text-danger numbers">{tx(`${owed} payments to make`, `Платежей к оплате: ${owed}`)}</p>}
                  {state && <p className="mt-1"><StatusBadge status={state} text={state === "paid" ? tx("Paid", "Оплачен") : tx("Overdue", "Просрочен")} /></p>}
                </div>
              </div>
              <div className="mt-2 flex items-center gap-1">
                {bill.status !== "paid" && state !== "paid" && <button type="button" onClick={() => open({ kind: "pay", item: bill })} className={smallButton}>{tx("Mark as paid", "Отметить оплату")}</button>}
                {bill.status === "paid"
                  ? <button type="button" onClick={() => open({ kind: "bill", item: bill, remove: true })} aria-label={tx(`Delete bill ${bill.title}`, `Удалить счёт «${bill.title}»`)} className={`${dangerIconButton} ml-auto`}><Trash2 size={15} /></button>
                  : (
                    <>
                      {state === "paid" && <button type="button" onClick={() => open({ kind: "pay", item: bill })} className={smallButton}>{tx("Pay the next one early", "Оплатить следующий заранее")}</button>}
                      <button type="button" onClick={() => open({ kind: "bill", item: bill })} aria-label={tx(`Edit bill ${bill.title}`, `Изменить счёт «${bill.title}»`)} className={`${iconButton} ml-auto`}><Pencil size={15} /></button>
                    </>
                  )}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

export function Budgets({ budgets, open }: { budgets: Budget[]; open: Open }) {
  const tx = useText();
  return (
    <>
      <Heading title={tx("Budgets", "Бюджеты")} add={tx("Add budget", "Бюджет")} onAdd={() => open({ kind: "budget" })} />
      {budgets.length === 0 && <EmptyNote>{tx("No budgets yet. Set a monthly limit for a category, such as food.", "Бюджетов пока нет. Задайте месячный лимит для категории, например для еды.")}</EmptyNote>}
      <ul className="mt-3 space-y-4 empty:hidden">
        {budgets.map((budget) => (
          <li key={budget.id} className="flex items-start gap-2">
            <div className="min-w-0 flex-1"><BudgetBar budget={budget} /></div>
            <button type="button" onClick={() => open({ kind: "budget", item: budget })} aria-label={tx(`Edit ${budget.category} budget`, `Изменить бюджет «${budget.category}»`)} className={iconButton}><Pencil size={15} /></button>
          </li>
        ))}
      </ul>
    </>
  );
}

export function Goals({ goals, open }: { goals: Goal[]; open: Open }) {
  const tx = useText();
  const locale = useLocale();
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale);
  return (
    <>
      <Heading title={tx("Savings goals", "Цели накоплений")} add={tx("Add goal", "Цель")} onAdd={() => open({ kind: "goal" })} />
      {goals.length === 0 && <EmptyNote>{tx("No goals yet. ARQAU tracks progress only: no money is moved.", "Целей пока нет. ARQAU только отмечает прогресс: деньги не переводятся.")}</EmptyNote>}
      <ul className="mt-2 divide-y divide-border empty:hidden">
        {goals.map((goal) => (
          <li key={goal.id} className="py-3">
            <div className="flex items-baseline justify-between gap-3 text-body">
              <span className="min-w-0 break-words font-semibold">{goal.title}</span>
              <span className="text-label font-semibold numbers">{goal.progress_pct}%</span>
            </div>
            <div className="mt-1.5 h-2 rounded-full bg-orange-soft" aria-hidden="true"><div className="h-2 rounded-full bg-orange" style={{ width: `${Math.min(100, goal.progress_pct)}%` }} /></div>
            <p className="mt-1.5 text-caption text-ink-soft numbers">{tx(`${fmt(goal.current_minor)} of ${fmt(goal.target_minor)}`, `${fmt(goal.current_minor)} из ${fmt(goal.target_minor)}`)}</p>
            <p className="text-caption text-ink-soft numbers">{goal.monthly_plan_minor
              ? tx(`This month: ${fmt(goal.saved_this_month_minor)} of ${fmt(goal.monthly_plan_minor)} planned`, `В этом месяце: ${fmt(goal.saved_this_month_minor)} из ${fmt(goal.monthly_plan_minor)} по плану`)
              : goal.saved_this_month_minor
                ? tx(`This month: ${fmt(goal.saved_this_month_minor)}, no monthly plan`, `В этом месяце: ${fmt(goal.saved_this_month_minor)}, плана на месяц нет`)
                : tx("No monthly plan", "Нет плана на месяц")}</p>
            <div className="mt-2 flex items-center justify-between gap-2">
              <button type="button" onClick={() => open({ kind: "saving", item: goal })} className={smallButton}>{tx("Add savings", "Пополнить")}</button>
              <button type="button" onClick={() => open({ kind: "goal", item: goal })} aria-label={tx(`Edit goal ${goal.title}`, `Изменить цель «${goal.title}»`)} className={iconButton}><Pencil size={15} /></button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
