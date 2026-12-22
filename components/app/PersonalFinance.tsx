"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Plus, RefreshCw, Trash2 } from "lucide-react";
import { api, type Budget, type Goal, type FinanceSummary, type Transaction } from "@/lib/api";
import { formatMinorAsTenge, majorToMinor } from "@/lib/money";
import { useLocale } from "@/lib/language-context";

const panel = "rounded-[18px] border border-ink/[0.08] bg-white/80 p-5 shadow-[0_18px_38px_-32px_rgba(22,20,18,0.45)]";
const field = "w-full rounded-xl border border-ink/[0.12] bg-cream px-3 py-2.5 text-[13px] outline-none focus:border-orange-deep";

export default function PersonalFinancePage() {
  const locale = useLocale();
  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [kind, setKind] = useState<"income" | "expense">("expense");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [merchant, setMerchant] = useState("");
  const [description, setDescription] = useState("");
  const [budgetCategory, setBudgetCategory] = useState("");
  const [budgetLimit, setBudgetLimit] = useState("");
  const [goalTitle, setGoalTitle] = useState("");
  const [goalTarget, setGoalTarget] = useState("");
  const [goalContributions, setGoalContributions] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setError("");
    try {
      const [nextSummary, nextTransactions, nextBudgets, nextGoals] = await Promise.all([
        api.finance.getSummary(),
        api.finance.getTransactions(100, 0),
        api.finance.getBudgets(),
        api.finance.getGoals(),
      ]);
      setSummary(nextSummary);
      setTransactions(nextTransactions);
      setBudgets(nextBudgets);
      setGoals(nextGoals);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load financial data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { let active = true; void Promise.resolve().then(() => { if (active) void load(); }); return () => { active = false; }; }, [load]);

  const fmt = (minor: number) => formatMinorAsTenge(minor, locale);

  async function addTransaction(event: React.FormEvent) {
    event.preventDefault();
    const major = Number(amount);
    if (!Number.isFinite(major) || major <= 0) { setError("Enter an amount greater than zero."); return; }
    setSaving(true); setError("");
    try {
      await api.finance.createTransaction({
        type: kind,
        amount_minor: majorToMinor(major),
        category: category.trim() || undefined,
        merchant: merchant.trim() || undefined,
        description: description.trim() || undefined,
      });
      setAmount(""); setCategory(""); setMerchant(""); setDescription("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save transaction.");
    } finally { setSaving(false); }
  }

  async function removeTransaction(id: string) {
    if (!window.confirm("Delete this transaction?")) return;
    setSaving(true); setError("");
    try { await api.finance.deleteTransaction(id); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not delete transaction."); }
    finally { setSaving(false); }
  }

  async function addBudget(event: React.FormEvent) {
    event.preventDefault();
    const major = Number(budgetLimit);
    if (!budgetCategory.trim() || !Number.isFinite(major) || major <= 0) { setError("Enter a budget category and a positive limit."); return; }
    setSaving(true); setError("");
    try {
      await api.finance.createBudget({ category: budgetCategory.trim(), limit_minor: majorToMinor(major), period: "monthly" });
      setBudgetCategory(""); setBudgetLimit(""); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save budget."); }
    finally { setSaving(false); }
  }

  async function addGoal(event: React.FormEvent) {
    event.preventDefault();
    const major = Number(goalTarget);
    if (!goalTitle.trim() || !Number.isFinite(major) || major <= 0) { setError("Enter a goal name and a positive target."); return; }
    setSaving(true); setError("");
    try {
      await api.finance.createGoal({ title: goalTitle.trim(), target_minor: majorToMinor(major) });
      setGoalTitle(""); setGoalTarget(""); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save goal."); }
    finally { setSaving(false); }
  }

  async function removeBudget(id: string) {
    setSaving(true); setError("");
    try { await api.finance.deleteBudget(id); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not delete budget."); }
    finally { setSaving(false); }
  }
  async function removeGoal(id: string) {
    setSaving(true); setError("");
    try { await api.finance.deleteGoal(id); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not delete goal."); }
    finally { setSaving(false); }
  }

  async function addGoalProgress(goal: Goal) {
    const major = Number(goalContributions[goal.id]);
    if (!Number.isFinite(major) || major <= 0) { setError("Enter a positive amount to track."); return; }
    setSaving(true); setError("");
    try {
      await api.finance.updateGoal(goal.id, { current_minor: goal.current_minor + majorToMinor(major) });
      setGoalContributions((current) => ({ ...current, [goal.id]: "" }));
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not update goal progress."); }
    finally { setSaving(false); }
  }

  if (loading) return <div className="space-y-5"><div className="h-12 w-60 animate-pulse rounded-xl bg-white/70"/><div className="h-48 animate-pulse rounded-2xl bg-white/70"/></div>;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="eyebrow mb-3">PERSONAL FINANCE</p><h1 className="text-[42px] font-extrabold tracking-[-0.04em]">Your money, clearly.</h1><p className="mt-2 text-[14px] text-ink-soft">These figures come from your account records, not the public demo dataset.</p></div>
        <button type="button" onClick={() => void load()} className="btn-secondary"><RefreshCw size={15}/> Refresh</button>
      </header>
      {error && <div role="alert" className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-[13px] text-red-700"><AlertCircle size={16}/>{error}</div>}
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[["Income",summary?.total_income_minor ?? 0],["Expenses",summary?.total_expense_minor ?? 0],["Net balance",summary?.net_balance_minor ?? 0],["Transactions",summary?.transaction_count ?? 0]].map(([label,value]) => (
          <div key={String(label)} className={panel}><p className="text-[12px] font-semibold text-ink-soft">{label}</p><p className="mt-3 text-[28px] font-extrabold numbers">{label === "Transactions" ? value : fmt(Number(value))}</p></div>
        ))}
      </section>
      <div className="grid items-start gap-5 xl:grid-cols-[1.15fr_0.85fr]">
        <section className={panel}>
          <h2 className="text-[18px] font-extrabold">Add transaction</h2>
          <form onSubmit={addTransaction} className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="flex gap-2 sm:col-span-2"><button type="button" onClick={()=>setKind("expense")} className={`flex-1 rounded-xl border p-2.5 text-[13px] font-bold ${kind==="expense"?"border-orange bg-orange-soft text-orange":"border-ink/10"}`}>Expense</button><button type="button" onClick={()=>setKind("income")} className={`flex-1 rounded-xl border p-2.5 text-[13px] font-bold ${kind==="income"?"border-orange bg-orange-soft text-orange":"border-ink/10"}`}>Income</button></div>
            <input className={field} type="number" min="0.01" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="Amount in KZT" required/>
            <input className={field} value={category} onChange={e=>setCategory(e.target.value)} placeholder="Category"/>
            <input className={field} value={merchant} onChange={e=>setMerchant(e.target.value)} placeholder="Merchant / source"/>
            <input className={field} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Note"/>
            <button disabled={saving} className="btn-primary justify-center disabled:opacity-50 sm:col-span-2" type="submit"><Plus size={15}/> Save transaction</button>
          </form>
        </section>
        <section className={panel}>
          <h2 className="text-[18px] font-extrabold">Monthly budgets</h2>
          <form onSubmit={addBudget} className="mt-4 grid gap-2 sm:grid-cols-[1fr_1fr_auto] xl:grid-cols-1">
            <input className={field} value={budgetCategory} onChange={e=>setBudgetCategory(e.target.value)} placeholder="Category" required/>
            <input className={field} type="number" min="0.01" step="0.01" value={budgetLimit} onChange={e=>setBudgetLimit(e.target.value)} placeholder="Limit, KZT" required/>
            <button disabled={saving} className="btn-primary justify-center" type="submit"><Plus size={14}/> Add</button>
          </form>
          <div className="mt-4 space-y-2">{budgets.length===0?<p className="text-[13px] text-ink-soft">No budgets yet.</p>:budgets.map(b=><div key={b.id} className="rounded-xl border border-ink/[0.07] p-3"><div className="flex justify-between gap-3"><div><p className="text-[13px] font-bold">{b.category}</p><p className="mt-1 text-[11px] text-ink-soft">{fmt(b.spent_minor)} / {fmt(b.limit_minor)}</p></div><button aria-label={`Delete ${b.category} budget`} onClick={()=>void removeBudget(b.id)} className="text-ink-soft hover:text-red-600"><Trash2 size={15}/></button></div><div className="mt-2 h-1.5 rounded-full bg-ink/10"><div className="h-1.5 rounded-full bg-orange" style={{width:`${Math.min(100,Math.max(0,(b.spent_minor/Math.max(1,b.limit_minor))*100))}%`}}/></div></div>)}</div>
        </section>
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-[1.15fr_0.85fr]">
        <section className={panel}>
          <h2 className="text-[18px] font-extrabold">Transactions</h2>
          <div className="mt-4 space-y-2">{transactions.length===0?<p className="text-[13px] text-ink-soft">No transactions yet. Add the first one above.</p>:transactions.map(tx=><div key={tx.id} className="flex items-center justify-between gap-3 rounded-xl border border-ink/[0.07] p-3"><div className="min-w-0"><p className="truncate text-[13px] font-bold">{tx.category || tx.merchant || "Transaction"}</p><p className="mt-1 truncate text-[11px] text-ink-soft">{tx.merchant || tx.description || tx.date?.slice(0,10) || "—"}</p></div><div className="flex items-center gap-3"><span className={`whitespace-nowrap text-[13px] font-bold numbers ${tx.type==="income"?"text-green-700":"text-orange-dark"}`}>{tx.type==="income"?"+":"−"}{fmt(tx.amount_minor)}</span><button aria-label="Delete transaction" onClick={()=>void removeTransaction(tx.id)} disabled={saving} className="text-ink-soft hover:text-red-600"><Trash2 size={15}/></button></div></div>)}</div>
        </section>
        <section className={panel}>
          <h2 className="text-[18px] font-extrabold">Savings goals</h2>
          <form onSubmit={addGoal} className="mt-4 grid gap-2">
            <input className={field} value={goalTitle} onChange={e=>setGoalTitle(e.target.value)} placeholder="Goal name" required/>
            <input className={field} type="number" min="0.01" step="0.01" value={goalTarget} onChange={e=>setGoalTarget(e.target.value)} placeholder="Target, KZT" required/>
            <button disabled={saving} className="btn-primary justify-center" type="submit"><Plus size={14}/> Add goal</button>
          </form>
          <div className="mt-4 space-y-2">{goals.length===0?<p className="text-[13px] text-ink-soft">No goals yet.</p>:goals.map(g=><div key={g.id} className="rounded-xl border border-ink/[0.07] p-3"><div className="flex items-start justify-between gap-2"><div><p className="text-[13px] font-bold">{g.title}</p><p className="mt-1 text-[11px] text-ink-soft">{fmt(g.current_minor)} / {fmt(g.target_minor)} · {Math.min(100,g.progress_pct)}%</p></div><button aria-label={`Delete ${g.title} goal`} onClick={()=>void removeGoal(g.id)} className="text-ink-soft hover:text-red-600"><Trash2 size={15}/></button></div><div className="mt-2 h-1.5 rounded-full bg-ink/10"><div className="h-1.5 rounded-full bg-orange" style={{width:`${Math.min(100,Math.max(0,g.progress_pct))}%`}}/></div><div className="mt-3 flex gap-2"><input className={field+" min-w-0"} type="number" min="0.01" step="0.01" value={goalContributions[g.id]??""} onChange={e=>setGoalContributions(current=>({...current,[g.id]:e.target.value}))} placeholder="Saved amount, KZT" aria-label={`Add saved amount to ${g.title}`}/><button type="button" disabled={saving} onClick={()=>void addGoalProgress(g)} className="btn-secondary shrink-0 text-[12px]">Update</button></div><p className="mt-2 text-[10px] text-ink-soft">Progress tracking only. No money is transferred.</p></div>)}</div>
        </section>
      </div>
    </div>
  );
}
