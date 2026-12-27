"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api, type Budget, type PurchaseAnalysis, type ProtectionKind } from "@/lib/api";
import { amountError, errorText } from "@/lib/appText";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge, parseTenge } from "@/lib/money";
import { ErrorNote, field, labelText, panel, smallButton, smallPrimary } from "./ui";

const ORDER: ProtectionKind[] = ["bills", "budgets", "goals", "reserve"];

/** What a purchase would do to this month. Every figure comes from the server; nothing is saved. */
export default function PurchaseScenario() {
  const tx = useText();
  const locale = useLocale();
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [result, setResult] = useState<PurchaseAnalysis | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const answer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Optional: without budgets the scenario still works, just without categories.
    api.finance.getBudgets().then(setBudgets).catch(() => setBudgets([]));
  }, []);

  // An answer belongs to the price it was calculated for, so any edit clears it.
  const edit = (update: () => void) => { update(); setResult(null); setError(""); };

  async function check(price: string) {
    const minor = parseTenge(price);
    if (minor === null) return setError(amountError(price, locale));
    setLoading(true);
    setError("");
    try {
      setResult(await api.financial.analyzePurchase(minor, category || undefined));
      answer.current?.focus();
    } catch (e) {
      setResult(null);
      setError(errorText(e, locale));
    } finally {
      setLoading(false);
    }
  }

  function applySafer(minor: number) {
    const price = String(minor / 100);
    setAmount(price);
    void check(price);
  }

  return (
    <section className={panel}>
      <form onSubmit={(e) => { e.preventDefault(); void check(amount); }} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <label className={labelText}>{tx("Price, ₸", "Цена, ₸")}
          <input className={field} inputMode="decimal" value={amount} onChange={(e) => edit(() => setAmount(e.target.value))} disabled={loading} placeholder="30 000" required />
        </label>
        <label className={labelText}>{tx("Budget", "Бюджет")}
          <select className={field} value={category} onChange={(e) => edit(() => setCategory(e.target.value))} disabled={loading}>
            <option value="">{tx("Not from a budget", "Не из бюджета")}</option>
            {budgets.map((item) => <option key={item.id} value={item.category}>{item.category}</option>)}
          </select>
        </label>
        <button className={`${smallPrimary} justify-center py-3`} disabled={loading}>{loading ? tx("Checking…", "Считаю…") : tx("Check", "Проверить")}</button>
      </form>
      <div className="mt-4"><ErrorNote text={error} /></div>
      <div ref={answer} tabIndex={-1} aria-live="polite" className="outline-none">
        {result && <PurchaseResult result={result} onUse={applySafer} loading={loading} />}
      </div>
    </section>
  );
}

/** The server's verdict in words. The assistant shows the same sentence above its explanation. */
export function usePurchaseVerdict(result: PurchaseAnalysis) {
  const tx = useText();
  const locale = useLocale();
  const fmt = (minor: number | null) => (minor === null ? "—" : formatMinorAsTenge(minor, locale));
  const list = (items: string[]) =>
    items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} ${tx("and", "и")} ${items.at(-1)}`;

  const names: Record<ProtectionKind, { title: string; from: string; kept: string }> = {
    bills: { title: tx("Bills", "Счета"), from: tx("planned for bills", "отложенные на счета"), kept: tx("bills", "счета") },
    budgets: { title: tx("Budgets", "Бюджеты"), from: tx("set aside for budgets", "отложенные на бюджеты"), kept: tx("budgets", "бюджеты") },
    goals: { title: tx("Goals", "Цели"), from: tx("planned for your goals", "запланированные на цели"), kept: tx("goals", "цели") },
    reserve: { title: tx("Reserve", "Резерв"), from: tx("from your reserve", "из резерва"), kept: tx("reserve", "резерв") },
  };
  const rows = ORDER.flatMap((kind) => result.protections.find((item) => item.kind === kind) ?? []);
  const taken = rows.filter((item) => item.short_minor > item.short_before_minor);
  const kept = rows.filter((item) => item.needed_minor > 0).map((item) => names[item.kind].kept);
  const missing = new Set(result.missing_data);
  const budgetLeft = result.category_budget_remaining_after_minor;
  const good = result.verdict === "covered";

  const verdicts: Record<PurchaseAnalysis["verdict"], string> = {
    covered: kept.length
      ? tx(`It fits. Still covered: ${list(kept)}.`, `Укладывается. По-прежнему обеспечены: ${list(kept)}.`)
      : tx("It fits into the money you recorded this month.", "Укладывается в деньги, записанные за этот месяц."),
    over_budget: tx(
      `You have enough this month, but the ${result.category} budget would be ${fmt(-(budgetLeft ?? 0))} over its limit.`,
      `Денег в этом месяце хватает, но бюджет «${result.category}» будет превышен на ${fmt(-(budgetLeft ?? 0))}.`,
    ),
    already_short: tx(
      `This month is already ${fmt(result.shortfall_minor)} short of your plans. This purchase does not add to that: its budget covers it.`,
      `На планы этого месяца уже не хватает ${fmt(result.shortfall_minor)}. Эта покупка нехватку не увеличит: деньги на неё есть в бюджете.`,
    ),
    exceeds_money_left: tx("It costs more than you have left this month.", "Это больше, чем осталось у вас в этом месяце."),
    unknown: tx("No income is recorded this month, so this cannot be judged yet.", "Доход за этот месяц не записан, поэтому оценить пока нельзя."),
    ...(Object.fromEntries(["uses_goals", "uses_reserve", "uses_budgets", "uses_bills"].map((code) => [
      code,
      tx(
        `Possible, but it uses ${list(taken.map((item) => `${fmt(item.short_minor - item.short_before_minor)} ${names[item.kind].from}`))}.`,
        `Можно, но придётся взять ${list(taken.map((item) => `${fmt(item.short_minor - item.short_before_minor)}, ${names[item.kind].from}`))}.`,
      ),
    ])) as Record<"uses_goals" | "uses_reserve" | "uses_budgets" | "uses_bills", string>),
  };

  return { fmt, list, names, rows, kept, missing, budgetLeft, good, verdict: verdicts[result.verdict] };
}

/** The answer. Also shown on the landing page, for the sample month. */
export function PurchaseResult({ result, onUse, loading }: { result: PurchaseAnalysis; onUse: (minor: number) => void; loading: boolean }) {
  const tx = useText();
  const { fmt, list, names, rows, kept, missing, budgetLeft, good, verdict } = usePurchaseVerdict(result);

  const status = (kind: ProtectionKind, needed: number, short: number) => {
    if (!needed && missing.has(kind)) return tx("Not set, so not counted", "Не указано и не учтено");
    if (!needed) return tx("Nothing to cover", "Покрывать нечего");
    if (!short) return tx(`${fmt(needed)} covered`, `${fmt(needed)} обеспечено`);
    return tx(`${fmt(short)} short of ${fmt(needed)}`, `не хватает ${fmt(short)} из ${fmt(needed)}`);
  };
  const safer = result.safer_amount_minor;
  const calculation: [string, number][] = [
    [tx("Income this month", "Доходы за месяц"), result.income_minor],
    ...(result.carried_over_minor ? [[tx("Left from last month", "Осталось с прошлого месяца"), result.carried_over_minor] as [string, number]] : []),
    [tx("Expenses this month", "Расходы за месяц"), -result.expense_minor],
    [tx("This purchase", "Эта покупка"), -result.purchase_amount_minor],
    ...rows.filter((item) => item.needed_minor > 0).map((item) => [names[item.kind].title, -item.needed_minor] as [string, number]),
  ];
  const balance = calculation.reduce((sum, [, value]) => sum + value, 0);

  return (
    <div className="mt-2 space-y-5">
      <div>
        <p className="text-label text-ink-soft">{tx("Purchase", "Покупка")}: <b className="numbers text-ink">{fmt(result.purchase_amount_minor)}</b></p>
        <p className={`mt-1 text-title font-bold leading-snug ${good ? "text-success" : "text-orange-dark"}`}>{verdict}</p>
        {budgetLeft !== null && budgetLeft >= 0 && result.verdict !== "unknown" && (
          <p className="mt-1 text-label">{tx(`${fmt(budgetLeft)} would stay in the ${result.category} budget.`, `В бюджете «${result.category}» останется ${fmt(budgetLeft)}.`)}</p>
        )}
        {budgetLeft !== null && budgetLeft < 0 && result.verdict !== "over_budget" && result.verdict !== "unknown" && (
          <p className="mt-1 text-label">{tx(`The ${result.category} budget would be ${fmt(-budgetLeft)} over its limit.`, `Бюджет «${result.category}» будет превышен на ${fmt(-budgetLeft)}.`)}</p>
        )}
        {result.unbudgeted_category && (
          <p className="mt-1 text-label">{tx(`There is no “${result.unbudgeted_category}” budget, so none was used.`, `Бюджета «${result.unbudgeted_category}» нет, поэтому он не учтён.`)}</p>
        )}
      </div>

      {safer !== null && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-control bg-cream p-4">
          <div>
            <p className="text-caption font-semibold text-ink-soft">{good ? tx("You can spend up to", "Можно потратить до") : tx("Safer amount", "Безопаснее потратить до")}</p>
            <p className="text-figure font-bold leading-tight numbers">{fmt(safer)}</p>
            <p className="mt-1 text-caption text-ink-soft">
              {safer === 0
                ? tx("Everything left this month already has a purpose.", "Все оставшиеся в этом месяце деньги уже распределены.")
                : kept.length
                  ? tx(`The most that keeps these covered: ${list(kept)}.`, `Максимум, при котором остаются обеспечены: ${list(kept)}.`)
                  : tx("The most you have left this month.", "Столько осталось у вас в этом месяце.")}
            </p>
          </div>
          {safer > 0 && safer !== result.purchase_amount_minor && (
            <button type="button" disabled={loading} onClick={() => onUse(safer)} className={smallButton}>{tx("Use this amount", "Подставить эту сумму")}</button>
          )}
        </div>
      )}

      {rows.length > 0 && (
        <dl className="divide-y divide-border text-body">
          {result.safe_to_spend_before_minor !== null && result.safe_to_spend_after_minor !== null && (
            <div className="flex flex-wrap justify-between gap-x-3 py-2.5">
              <dt>{tx("Safe to spend", "Можно потратить")}</dt>
              <dd className="numbers">{fmt(result.safe_to_spend_before_minor)} → <b>{fmt(result.safe_to_spend_after_minor)}</b></dd>
            </div>
          )}
          <div className="flex flex-wrap justify-between gap-x-3 py-2.5">
            <dt>{tx("Left this month", "Остаток за месяц")}</dt>
            <dd className="numbers">{fmt(result.net_before_minor)} → <b>{fmt(result.net_after_minor)}</b></dd>
          </div>
          {rows.map((item) => (
            <div key={item.kind} className="flex flex-wrap justify-between gap-x-3 py-2.5">
              <dt>{names[item.kind].title}</dt>
              <dd className={`numbers ${item.short_minor ? "font-bold text-danger" : "text-ink-soft"}`}>{status(item.kind, item.needed_minor, item.short_minor)}</dd>
            </div>
          ))}
        </dl>
      )}

      {result.verdict !== "unknown" && (
        <details className="text-label">
          <summary className="cursor-pointer font-semibold text-orange-dark">{tx("Why? See the calculation", "Почему? Показать расчёт")}</summary>
          <dl className="mt-2 space-y-1 text-ink-soft">
            {calculation.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-3"><dt>{label}</dt><dd className="numbers">{value < 0 ? "−" : "+"}{fmt(Math.abs(value))}</dd></div>
            ))}
            <div className="flex justify-between gap-3 border-t border-border pt-1 font-bold text-ink">
              <dt>{balance < 0 ? tx("Missing", "Не хватает") : tx("Still free", "Останется свободно")}</dt><dd className="numbers">{fmt(Math.abs(balance))}</dd>
            </div>
          </dl>
          <p className="mt-2 text-ink-soft">{tx("If money is short, it is taken from goals first, then the reserve, budgets and bills.", "Если денег не хватает, сначала берутся деньги на цели, затем резерв, бюджеты и счета.")}</p>
        </details>
      )}

      <p className="text-caption leading-relaxed text-ink-soft">
        {tx(
          "Based on what you recorded this month, not on your bank balance. Salary that has not arrived is not counted.",
          "Расчёт по вашим записям за этот месяц, а не по балансу банковского счёта. Ещё не полученная зарплата не учитывается.",
        )}{" "}
        {result.verdict === "unknown" && <Link href="/dashboard/finance" className="font-bold text-orange-dark underline">{tx("Add income", "Добавить доход")}</Link>}
        {result.verdict !== "unknown" && (missing.has("bills") || missing.has("reserve")) && (
          <Link href="/dashboard/finance#plans" className="font-bold text-orange-dark underline">
            {missing.has("bills") && missing.has("reserve")
              ? tx("Add bills and a reserve", "Добавить счета и резерв")
              : missing.has("bills") ? tx("Add bills", "Добавить счета") : tx("Set a reserve", "Указать резерв")}
          </Link>
        )}
        {result.verdict !== "unknown" && missing.has("goal_plan") && (
          <>{" "}{tx("A goal without a monthly plan is not counted.", "Цель без плана на месяц не учитывается.")}</>
        )}
      </p>
    </div>
  );
}
