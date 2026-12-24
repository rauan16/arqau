"use client";

import { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { api, type Budget, type FinanceSummary, type FinancialSettings, type Goal, type PlannedBill, type Transaction } from "@/lib/api";
import { amountError, errorText, formatDay, keptAsideText, todayInput } from "@/lib/appText";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge, parseTenge } from "@/lib/money";
import { BudgetBar } from "./DashboardHome";
import PlannedMoney from "./PlannedMoney";
import { ErrorNote, field, labelText, PageHeader, panel, RefreshButton, Skeleton, smallButton, smallPrimary, Stat } from "./ui";

export default function PersonalFinancePage() {
  const tx = useText();
  const locale = useLocale();
  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [bills, setBills] = useState<PlannedBill[]>([]);
  const [settings, setSettings] = useState<FinancialSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");

  const [kind, setKind] = useState<"income" | "expense">("expense");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [note, setNote] = useState("");
  const [day, setDay] = useState(todayInput);
  const [budgetCategory, setBudgetCategory] = useState("");
  const [budgetLimit, setBudgetLimit] = useState("");
  const [editing, setEditing] = useState<{ id: string; limit: string } | null>(null);
  const [goalTitle, setGoalTitle] = useState("");
  const [goalTarget, setGoalTarget] = useState("");
  const [goalPlan, setGoalPlan] = useState("");
  const [planning, setPlanning] = useState<{ id: string; plan: string } | null>(null);
  const [contributions, setContributions] = useState<Record<string, string>>({});

  const fmt = (minor: number) => formatMinorAsTenge(minor, locale);

  const load = useCallback(async () => {
    try {
      const [nextSummary, nextTransactions, nextBudgets, nextGoals, nextBills, nextSettings] = await Promise.all([
        api.finance.getSummary(),
        api.finance.getTransactions(100, 0),
        api.finance.getBudgets(),
        api.finance.getGoals(),
        api.finance.getBills(),
        api.financial.getSettings(),
      ]);
      setSummary(nextSummary);
      setTransactions(nextTransactions);
      setBudgets(nextBudgets);
      setGoals(nextGoals);
      setBills(nextBills);
      setSettings(nextSettings);
      setLoadError("");
    } catch (e) {
      setLoadError(errorText(e, locale));
    } finally {
      setLoading(false);
    }
  }, [locale]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  /** Runs one change, then reloads so every figure comes from the server. */
  async function save(action: () => Promise<unknown>, done?: () => void) {
    setSaving(true);
    setError("");
    try {
      await action();
      done?.();
      await load();
    } catch (e) {
      setError(errorText(e, locale));
    } finally {
      setSaving(false);
    }
  }

  function addTransaction(event: React.FormEvent) {
    event.preventDefault();
    const minor = parseTenge(amount);
    if (minor === null) return setError(amountError(amount, locale));
    void save(
      () => api.finance.createTransaction({
        type: kind, amount_minor: minor, date: day || undefined,
        category: category.trim() || undefined, description: note.trim() || undefined,
      }),
      () => { setAmount(""); setCategory(""); setNote(""); setDay(todayInput()); },
    );
  }

  function addBudget(event: React.FormEvent) {
    event.preventDefault();
    const minor = parseTenge(budgetLimit);
    if (minor === null) return setError(amountError(budgetLimit, locale));
    void save(
      () => api.finance.createBudget({ category: budgetCategory.trim(), limit_minor: minor, period: "monthly" }),
      () => { setBudgetCategory(""); setBudgetLimit(""); },
    );
  }

  function saveBudgetLimit(event: React.FormEvent) {
    event.preventDefault();
    if (!editing) return;
    const minor = parseTenge(editing.limit);
    if (minor === null) return setError(amountError(editing.limit, locale));
    void save(() => api.finance.updateBudget(editing.id, { limit_minor: minor }), () => setEditing(null));
  }

  function addGoal(event: React.FormEvent) {
    event.preventDefault();
    const minor = parseTenge(goalTarget);
    if (minor === null) return setError(amountError(goalTarget, locale));
    const plan = goalPlan.trim() ? parseTenge(goalPlan) : undefined;
    if (plan === null) return setError(amountError(goalPlan, locale));
    void save(
      () => api.finance.createGoal({ title: goalTitle.trim(), target_minor: minor, monthly_plan_minor: plan }),
      () => { setGoalTitle(""); setGoalTarget(""); setGoalPlan(""); },
    );
  }

  function saveGoalPlan(event: React.FormEvent) {
    event.preventDefault();
    if (!planning) return;
    const plan = planning.plan.trim() ? parseTenge(planning.plan) : null;
    if (planning.plan.trim() && plan === null) return setError(amountError(planning.plan, locale));
    void save(() => api.finance.updateGoal(planning.id, { monthly_plan_minor: plan }), () => setPlanning(null));
  }

  function addGoalProgress(event: React.FormEvent, goal: Goal) {
    event.preventDefault();
    const minor = parseTenge(contributions[goal.id] ?? "");
    if (minor === null) return setError(amountError(contributions[goal.id] ?? "", locale));
    void save(
      () => api.finance.updateGoal(goal.id, { add_minor: minor }),
      () => setContributions((current) => ({ ...current, [goal.id]: "" })),
    );
  }

  function remove(question: string, action: () => Promise<unknown>) {
    if (window.confirm(question)) void save(action);
  }

  if (loading) return <Skeleton />;

  // Existing categories, so an expense lands in the budget it belongs to.
  const categories = [...new Set([...budgets.map((b) => b.category), ...transactions.map((t) => t.category || "")])].filter(Boolean);
  const kindButton = (value: "income" | "expense", text: string) => (
    <button
      type="button"
      aria-pressed={kind === value}
      onClick={() => setKind(value)}
      className={`flex-1 rounded-xl border p-2.5 text-[13px] font-bold ${kind === value ? "border-orange bg-orange-soft text-orange-dark" : "border-ink/10"}`}
    >
      {text}
    </button>
  );

  return (
    <div className="space-y-5">
      <PageHeader title={tx("Finance", "Финансы")} text={tx("Record income and expenses, set budgets and follow savings goals.", "Записывайте доходы и расходы, задавайте бюджеты и следите за целями.")}>
        <RefreshButton onClick={() => void load()} />
      </PageHeader>
      <ErrorNote text={loadError} onRetry={() => void load()} />
      <ErrorNote text={error} />

      {summary && (
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label={tx("Income this month", "Доходы за месяц")} value={fmt(summary.month_income_minor)} />
          <Stat label={tx("Spent this month", "Расходы за месяц")} value={fmt(summary.month_expense_minor)} />
          <Stat label={tx("Left this month", "Остаток за месяц")} value={fmt(summary.month_net_minor)} note={tx("Income minus expenses", "Доходы минус расходы")} />
          <Stat
            label={tx("Safe to spend", "Можно потратить")}
            value={summary.safe_to_spend_minor === null ? "—" : fmt(summary.safe_to_spend_minor)}
            note={
              summary.safe_to_spend_minor === null
                ? tx("Add this month's income to see it", "Добавьте доход за этот месяц")
                : keptAsideText(summary, tx, fmt)
            }
          />
        </section>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-[1.15fr_0.85fr]">
        <section className={panel}>
          <h2 className="text-[18px] font-extrabold">{tx("Add a transaction", "Добавить операцию")}</h2>
          <form onSubmit={addTransaction} className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="flex gap-2 sm:col-span-2">
              {kindButton("expense", tx("Expense", "Расход"))}
              {kindButton("income", tx("Income", "Доход"))}
            </div>
            <label className={labelText}>
              {tx("Amount, ₸", "Сумма, ₸")}
              <input className={field} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="25 000" required />
            </label>
            <label className={labelText}>
              {tx("Date", "Дата")}
              <input className={field} type="date" max={todayInput()} value={day} onChange={(e) => setDay(e.target.value)} />
            </label>
            <label className={labelText}>
              {tx("Category", "Категория")}
              <input className={field} list="categories" maxLength={80} value={category} onChange={(e) => setCategory(e.target.value)} placeholder={kind === "income" ? tx("Salary", "Зарплата") : tx("Food", "Еда")} />
              <datalist id="categories">{categories.map((item) => <option key={item} value={item} />)}</datalist>
            </label>
            <label className={labelText}>
              {tx("Note (optional)", "Заметка (необязательно)")}
              <input className={field} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
            <button disabled={saving} className={`${smallPrimary} justify-center py-3 sm:col-span-2`} type="submit">
              <Plus size={15} /> {tx("Save", "Сохранить")}
            </button>
          </form>
        </section>

        <section className={panel}>
          <h2 className="text-[18px] font-extrabold">{tx("Monthly budgets", "Бюджеты на месяц")}</h2>
          <div className="mt-4 space-y-4">
            {budgets.length === 0 && <p className="text-[13px] text-ink-soft">{tx("No budgets yet.", "Бюджетов пока нет.")}</p>}
            {budgets.map((budget) => (
              <div key={budget.id} className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <BudgetBar budget={budget} />
                  {editing?.id === budget.id && (
                    <form onSubmit={saveBudgetLimit} className="mt-2 flex items-end gap-2">
                      <label className={`${labelText} flex-1`}>
                        {tx("New limit, ₸", "Новый лимит, ₸")}
                        <input autoFocus className={field} inputMode="decimal" value={editing.limit} onChange={(e) => setEditing({ id: budget.id, limit: e.target.value })} />
                      </label>
                      <button type="submit" disabled={saving} className={smallPrimary}>{tx("Save", "Сохранить")}</button>
                      <button type="button" onClick={() => setEditing(null)} className={smallButton}>{tx("Cancel", "Отмена")}</button>
                    </form>
                  )}
                </div>
                <button type="button" aria-label={tx(`Edit ${budget.category} budget`, `Изменить бюджет «${budget.category}»`)} onClick={() => setEditing({ id: budget.id, limit: String(budget.limit_minor / 100) })} className="p-1 text-ink-soft hover:text-orange-dark">
                  <Pencil size={15} />
                </button>
                <button type="button" disabled={saving} aria-label={tx(`Delete ${budget.category} budget`, `Удалить бюджет «${budget.category}»`)} onClick={() => remove(tx(`Delete the ${budget.category} budget?`, `Удалить бюджет «${budget.category}»?`), () => api.finance.deleteBudget(budget.id))} className="p-1 text-ink-soft hover:text-red-600">
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
          <form onSubmit={addBudget} className="mt-5 grid gap-3 border-t border-ink/[0.07] pt-4 sm:grid-cols-2">
            <label className={labelText}>
              {tx("Category", "Категория")}
              <input className={field} list="categories" maxLength={80} value={budgetCategory} onChange={(e) => setBudgetCategory(e.target.value)} placeholder={tx("Food", "Еда")} required />
            </label>
            <label className={labelText}>
              {tx("Limit, ₸", "Лимит, ₸")}
              <input className={field} inputMode="decimal" value={budgetLimit} onChange={(e) => setBudgetLimit(e.target.value)} placeholder="60 000" required />
            </label>
            <button disabled={saving} className={`${smallButton} justify-center sm:col-span-2`} type="submit"><Plus size={14} /> {tx("Add budget", "Добавить бюджет")}</button>
          </form>
        </section>
      </div>

      {settings && <PlannedMoney bills={bills} settings={settings} saving={saving} onError={setError} save={save} remove={remove} />}

      <div className="grid items-start gap-5 xl:grid-cols-[1.15fr_0.85fr]">
        <section className={panel}>
          <h2 className="text-[18px] font-extrabold">{tx("Transactions", "Операции")}</h2>
          {transactions.length === 0 && <p className="mt-3 text-[13px] text-ink-soft">{tx("No transactions yet. Add the first one above.", "Операций пока нет. Добавьте первую выше.")}</p>}
          <ul className="mt-2 divide-y divide-ink/[0.07]">
            {transactions.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-bold">{item.category || item.merchant || (item.type === "income" ? tx("Income", "Доход") : tx("Expense", "Расход"))}</p>
                  <p className="truncate text-[12px] text-ink-soft">{[formatDay(item.date || item.created_at, locale), item.merchant, item.description].filter(Boolean).join(" · ")}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className={`whitespace-nowrap text-[14px] font-bold numbers ${item.type === "income" ? "text-green-700" : ""}`}>
                    {item.type === "income" ? "+" : "−"}{fmt(item.amount_minor)}
                  </span>
                  <button type="button" aria-label={tx("Delete transaction", "Удалить операцию")} disabled={saving} onClick={() => remove(tx("Delete this transaction?", "Удалить эту операцию?"), () => api.finance.deleteTransaction(item.id))} className="p-1 text-ink-soft hover:text-red-600">
                    <Trash2 size={15} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className={panel}>
          <h2 className="text-[18px] font-extrabold">{tx("Savings goals", "Цели накоплений")}</h2>
          <p className="mt-1 text-[12px] text-ink-soft">{tx("ARQAU tracks progress only. No money is moved. This month's plan is kept out of the money you can spend.", "ARQAU только отмечает прогресс. Деньги не переводятся. План на этот месяц не входит в сумму, которую можно потратить.")}</p>
          <div className="mt-4 space-y-5">
            {goals.length === 0 && <p className="text-[13px] text-ink-soft">{tx("No goals yet.", "Целей пока нет.")}</p>}
            {goals.map((goal) => (
              <div key={goal.id}>
                <div className="flex items-start justify-between gap-2 text-[13px]">
                  <span className="font-bold">{goal.title}</span>
                  <button type="button" disabled={saving} aria-label={tx(`Delete goal ${goal.title}`, `Удалить цель «${goal.title}»`)} onClick={() => remove(tx(`Delete the goal ${goal.title}?`, `Удалить цель «${goal.title}»?`), () => api.finance.deleteGoal(goal.id))} className="p-1 text-ink-soft hover:text-red-600"><Trash2 size={15} /></button>
                </div>
                <div className="mt-1 h-2 rounded-full bg-ink/10"><div className="h-2 rounded-full bg-orange" style={{ width: `${Math.min(100, goal.progress_pct)}%` }} /></div>
                <p className="mt-1 text-[12px] text-ink-soft numbers">{tx(`${fmt(goal.current_minor)} of ${fmt(goal.target_minor)}`, `${fmt(goal.current_minor)} из ${fmt(goal.target_minor)}`)} · {goal.progress_pct}%</p>
                {planning?.id === goal.id ? (
                  <form onSubmit={saveGoalPlan} className="mt-2 flex items-end gap-2">
                    <label className={`${labelText} min-w-0 flex-1`}>
                      {tx("Plan per month, ₸", "План на месяц, ₸")}
                      <input autoFocus className={field} inputMode="decimal" value={planning.plan} onChange={(e) => setPlanning({ id: goal.id, plan: e.target.value })} placeholder={tx("No plan", "Без плана")} />
                    </label>
                    <button type="submit" disabled={saving} className={smallPrimary}>{tx("Save", "Сохранить")}</button>
                    <button type="button" onClick={() => setPlanning(null)} className={smallButton}>{tx("Cancel", "Отмена")}</button>
                  </form>
                ) : (
                  <p className="mt-1 text-[12px] text-ink-soft">
                    {goal.monthly_plan_minor
                      ? tx(`This month: ${fmt(goal.saved_this_month_minor)} of ${fmt(goal.monthly_plan_minor)} planned`, `В этом месяце: ${fmt(goal.saved_this_month_minor)} из ${fmt(goal.monthly_plan_minor)} по плану`)
                      : tx("No monthly plan", "Нет плана на месяц")}{" "}
                    <button type="button" onClick={() => setPlanning({ id: goal.id, plan: goal.monthly_plan_minor ? String(goal.monthly_plan_minor / 100) : "" })} className="font-bold text-orange-dark underline" aria-label={tx(`Change the monthly plan of ${goal.title}`, `Изменить план на месяц для «${goal.title}»`)}>{tx("Change", "Изменить")}</button>
                  </p>
                )}
                <form onSubmit={(e) => addGoalProgress(e, goal)} className="mt-2 flex items-end gap-2">
                  <label className={`${labelText} min-w-0 flex-1`}>
                    {tx("Add saved amount, ₸", "Добавить накопленное, ₸")}
                    <input className={field} inputMode="decimal" value={contributions[goal.id] ?? ""} onChange={(e) => setContributions((current) => ({ ...current, [goal.id]: e.target.value }))} />
                  </label>
                  <button type="submit" disabled={saving} className={smallButton}>{tx("Add", "Добавить")}</button>
                </form>
              </div>
            ))}
          </div>
          <form onSubmit={addGoal} className="mt-5 grid gap-3 border-t border-ink/[0.07] pt-4 sm:grid-cols-2">
            <label className={labelText}>
              {tx("Goal", "Цель")}
              <input className={field} maxLength={80} value={goalTitle} onChange={(e) => setGoalTitle(e.target.value)} placeholder={tx("Holiday", "Отпуск")} required />
            </label>
            <label className={labelText}>
              {tx("Target, ₸", "Сумма, ₸")}
              <input className={field} inputMode="decimal" value={goalTarget} onChange={(e) => setGoalTarget(e.target.value)} placeholder="300 000" required />
            </label>
            <label className={`${labelText} sm:col-span-2`}>
              {tx("Plan per month, ₸ (optional)", "План на месяц, ₸ (необязательно)")}
              <input className={field} inputMode="decimal" value={goalPlan} onChange={(e) => setGoalPlan(e.target.value)} placeholder="25 000" />
            </label>
            <button disabled={saving} className={`${smallButton} justify-center sm:col-span-2`} type="submit"><Plus size={14} /> {tx("Add goal", "Добавить цель")}</button>
          </form>
        </section>
      </div>
    </div>
  );
}
