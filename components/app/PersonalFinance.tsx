"use client";

import { CheckCircle2, FileUp, Plus, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError, type Budget, type FinanceSummary, type FinancialSettings, type Goal, type PlannedBill, type ReserveAdvice, type Transaction } from "@/lib/api";
import { errorText, todayInKazakhstan } from "@/lib/appText";
import { useLocale, useText } from "@/lib/language-context";
import { capitalized, monthLabel } from "@/lib/month";
import { BillTask, BudgetTask, GoalTask, PayTask, SavingTask, SettingTask, TransactionTask, type Task } from "./finance/forms";
import FinanceHistory, { uniqueCategories } from "./finance/History";
import FinanceOverview from "./finance/Overview";
import { Bills, Budgets, Goals } from "./finance/Plans";
import StatementTask from "./finance/Statement";
import { ErrorNote, PageHeader, panel, Skeleton, smallButton, smallPrimary } from "./ui";

interface Data {
  summary: FinanceSummary;
  transactions: Transaction[];
  budgets: Budget[];
  goals: Goal[];
  bills: PlannedBill[];
  settings: FinancialSettings;
  /** null: could not be loaded. The page works without it. */
  advice: ReserveAdvice | null;
}
type View = "history" | "bills" | "goals" | "budgets";

/** The most the server returns at once. */
const PAGE = 500;

export default function PersonalFinancePage() {
  const tx = useText();
  const locale = useLocale();
  const [data, setData] = useState<Data | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [task, setTask] = useState<Task | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<{ text: string } | null>(null);
  const [view, setView] = useState<View>("history");
  const [loadingMore, setLoadingMore] = useState(false);

  const saving = useRef(false);
  const lastLoad = useRef(0);
  const pages = useRef(1);
  const jump = useRef(true);
  const refocus = useRef(false);
  const plans = useRef<HTMLDivElement>(null);
  const workspace = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const turn = ++lastLoad.current;
    try {
      const [summary, budgets, goals, bills, settings, advice, ...lists] = await Promise.all([
        api.finance.getSummary(), api.finance.getBudgets(), api.finance.getGoals(), api.finance.getBills(), api.financial.getSettings(),
        api.finance.getReserveAdvice().catch(() => null),
        ...Array.from({ length: pages.current }, (_, page) => api.finance.getTransactions(PAGE, page * PAGE)),
      ]);
      // A slower, older answer must not replace a newer one.
      if (turn !== lastLoad.current) return;
      const transactions = [...new Map(lists.flat().map((item) => [item.id, item])).values()];
      setData({ summary, budgets, goals, bills, settings, advice, transactions });
      setLoadError(null);
      if (jump.current && window.location.hash === "#plans") setView("bills");
    } catch (e) {
      if (turn === lastLoad.current) setLoadError(e);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  useEffect(() => {
    if (!data) return;
    // The link from What-if arrives before there is anything to scroll to.
    if (jump.current && window.location.hash === "#plans") plans.current?.scrollIntoView();
    jump.current = false;
    // The button that opened the dialog may be gone together with its row.
    if (refocus.current && document.activeElement === document.body) workspace.current?.focus({ preventScroll: true });
    refocus.current = false;
  }, [data]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  const open = (next: Task) => { setError(""); setNotice(null); setTask(next); };

  /** Runs one change, then reloads so every figure comes from the server. */
  async function save(action: () => Promise<unknown>, done: string, adds = false) {
    // State changes too late to stop a second quick press.
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      await action();
      refocus.current = true;
      setTask(null);
      setNotice({ text: done });
      void load();
    } catch (e) {
      const unsure = !(e instanceof ApiError) || e.status >= 500;
      setError(unsure && adds
        ? tx("We could not confirm that this was saved. Close this window and check the list before you add it again.", "Не удалось подтвердить сохранение. Закройте окно и проверьте список, прежде чем добавлять ещё раз.")
        : errorText(e, locale));
      if (unsure || e.status === 404 || e.status === 409) void load();
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  async function loadOlder() {
    setLoadingMore(true);
    pages.current += 1;
    await load();
    setLoadingMore(false);
  }

  const failure = loadError ? errorText(loadError, locale) : "";
  if (!data) {
    if (!failure) return <Skeleton />;
    return (
      <div className="space-y-5">
        <PageHeader title={tx("Finance", "Финансы")} />
        <ErrorNote text={failure} onRetry={() => { setLoadError(null); void load(); }} />
      </div>
    );
  }

  const { summary, transactions, budgets, goals, bills, settings, advice } = data;
  const month = (summary.month_start ?? todayInKazakhstan()).slice(0, 7);
  const overdue = bills.filter((bill) => bill.status === "overdue").length;
  // Existing categories, so an expense lands in the budget it belongs to.
  const used = (type: Transaction["type"]) => transactions.filter((item) => item.type === type).map((item) => item.category);
  const spending = uniqueCategories([...budgets.map((budget) => budget.category), ...used("expense")]);
  const props = { busy, error, onClose: () => setTask(null), save: (...change: Parameters<typeof save>) => void save(...change) };
  const views: [View, string][] = [
    ["history", tx("History", "Операции")], ["bills", tx("Bills", "Счета")], ["goals", tx("Goals", "Цели")], ["budgets", tx("Budgets", "Бюджеты")],
  ];
  const shown = (name: View) => `${panel} ${view === name ? "" : "max-xl:hidden"}`;

  return (
    <div className="space-y-5">
      <PageHeader title={tx("Finance", "Финансы")} text={capitalized(monthLabel(month, locale))}>
        <div className="flex flex-wrap gap-2">
          <HeaderButton style={smallPrimary} icon={<Plus size={15} />} text={tx("Add expense", "Добавить расход")} short={tx("Expense", "Расход")} onClick={() => open({ kind: "transaction", type: "expense" })} />
          <HeaderButton icon={<Plus size={15} />} text={tx("Add income", "Добавить доход")} short={tx("Income", "Доход")} onClick={() => open({ kind: "transaction", type: "income" })} />
          <HeaderButton icon={<FileUp size={15} />} text={tx("Upload a statement", "Загрузить выписку")} short={tx("Statement", "Выписка")} onClick={() => open({ kind: "statement" })} />
          <HeaderButton style={`${smallButton} max-sm:hidden`} icon={<RefreshCw size={14} />} text={tx("Refresh", "Обновить")} onClick={() => void load()} />
        </div>
      </PageHeader>
      <ErrorNote text={failure} onRetry={() => void load()} />

      <FinanceOverview
        summary={summary} settings={settings} advice={advice} overdue={overdue} busy={busy} open={open}
        onAutomatic={(on) => void save(() => api.financial.updateSettings({ reserve_auto: on }), on ? tx("ARQAU now works the reserve out every day.", "Теперь ARQAU считает резерв каждый день.") : tx("The reserve you entered is used again.", "Снова действует резерв, который вы ввели."))}
        onShowBills={() => { setView("bills"); requestAnimationFrame(() => plans.current?.scrollIntoView({ block: "start" })); }}
      />

      <div ref={workspace} tabIndex={-1} role="group" aria-label={tx("Transactions and plans", "Операции и планы")} className="outline-none">
        <div id="plans" ref={plans} className="scroll-mt-20">
          <div role="group" aria-label={tx("Section", "Раздел")} className="ui-segments mb-4 xl:hidden">
            {views.map(([name, text]) => (
              <button key={name} type="button" aria-pressed={view === name} onClick={() => setView(name)}>
                {text}
                {name === "bills" && overdue > 0 && <span className="rounded-full bg-danger px-1.5 text-caption text-white numbers"><span className="sr-only">{tx("overdue:", "просрочено:")} </span>{overdue}</span>}
              </button>
            ))}
          </div>
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
            <section className={shown("history")}>
              <FinanceHistory items={transactions} total={summary.transaction_count} month={month} loadingMore={loadingMore} onMore={() => void loadOlder()} open={open} />
            </section>
            <div className={`grid gap-5 ${view === "history" ? "max-xl:hidden" : ""}`}>
              <section className={shown("bills")}><Bills bills={bills} summary={summary} month={month} open={open} /></section>
              <section className={shown("goals")}><Goals goals={goals} open={open} /></section>
              <section className={shown("budgets")}><Budgets budgets={budgets} open={open} /></section>
            </div>
          </div>
        </div>
      </div>

      {task?.kind === "transaction" && <TransactionTask {...props} type={task.type} item={task.item} categories={{ income: uniqueCategories(used("income")), expense: spending }} />}
      {task?.kind === "bill" && <BillTask {...props} item={task.item} removeOnly={task.remove} categories={spending} />}
      {task?.kind === "pay" && <PayTask {...props} item={task.item} />}
      {task?.kind === "budget" && <BudgetTask {...props} item={task.item} categories={spending} />}
      {task?.kind === "goal" && <GoalTask {...props} item={task.item} />}
      {task?.kind === "saving" && <SavingTask {...props} item={task.item} />}
      {task?.kind === "statement" && <StatementTask {...props} />}
      {(task?.kind === "reserve" || task?.kind === "carried") && <SettingTask {...props} kind={task.kind} settings={settings} />}

      <div role="status" className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex justify-center">
        {notice && <p className="flex items-center gap-2 rounded-control bg-ink px-4 py-3 text-body font-semibold text-white shadow-overlay"><CheckCircle2 size={17} className="shrink-0" /> {notice.text}</p>}
      </div>
    </div>
  );
}

/** Shorter on phones, so they stay on one line. */
function HeaderButton({ icon, text, short, style = smallButton, onClick }: {
  icon: React.ReactNode; text: string; short?: string; style?: string; onClick: () => void;
}) {
  return (
    <button type="button" aria-label={text} onClick={onClick} className={style}>
      {icon}<span className="max-sm:hidden">{text}</span>{short && <span className="sm:hidden">{short}</span>}
    </button>
  );
}
