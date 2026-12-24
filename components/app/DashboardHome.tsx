"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowUpRight, ChevronRight, Sparkles } from "lucide-react";
import { api, type Budget, type EWAResultResponse, type FinanceSummary, type WageAccessRequest } from "@/lib/api";
import { errorText, keptAsideText, reasonText, requestStatusText } from "@/lib/appText";
import { useAuth } from "@/lib/auth-context";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import Invitations from "./Invitations";
import { ErrorNote, PageHeader, panel, Skeleton, Stat, StatusBadge } from "./ui";

export default function DashboardHome() {
  const { user } = useAuth();
  const tx = useText();
  const locale = useLocale();
  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [wages, setWages] = useState<EWAResultResponse | null>(null);
  const [latest, setLatest] = useState<WageAccessRequest | null>(null);
  const [errors, setErrors] = useState({ money: "", wages: "" });
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    // The two halves fail independently, so one outage does not hide the other.
    const [money, access] = await Promise.allSettled([
      Promise.all([api.finance.getSummary(), api.finance.getBudgets()]),
      Promise.all([api.ewa.getCalculation(), api.ewa.getRequests()]),
    ]);
    if (money.status === "fulfilled") {
      setSummary(money.value[0]);
      setBudgets(money.value[1]);
    }
    if (access.status === "fulfilled") {
      setWages(access.value[0]);
      setLatest(access.value[1][0] ?? null);
    }
    setErrors({
      money: money.status === "rejected" ? errorText(money.reason, locale) : "",
      wages: access.status === "rejected" ? errorText(access.reason, locale) : "",
    });
    setLoading(false);
  }, [locale]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  if (loading) return <Skeleton />;

  const fmt = (minor: number) => formatMinorAsTenge(minor, locale);
  const name = user?.name || user?.email?.split("@")[0] || "";
  const questions = [
    tx("How much can I spend this month?", "Сколько я могу потратить в этом месяце?"),
    tx("What do I spend the most on?", "На что я трачу больше всего?"),
    tx("How much have I earned so far?", "Сколько я уже заработал?"),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={tx(`Hello, ${name}`, `Здравствуйте, ${name}`)}
        text={tx("Your earned wages, spending and budgets for this month.", "Заработанные деньги, расходы и бюджеты за этот месяц.")}
      />

      <Invitations onChange={() => void load()} />

      <ErrorNote text={errors.wages} onRetry={() => void load()} />
      {wages && (
        <section className="rounded-[18px] bg-ink p-6 text-cream sm:p-8">
          <div className="flex flex-wrap items-end justify-between gap-5">
            <div>
              <p className="text-[13px] font-semibold text-cream/70">{tx("Available for early access", "Доступно досрочно")}</p>
              <p className="mt-1 text-[44px] font-extrabold leading-tight tracking-tight numbers sm:text-[54px]">{fmt(wages.available_amount_minor)}</p>
              <p className="mt-2 text-[13px] text-cream/70 numbers">
                {tx("Earned this pay period", "Заработано за период")}: {fmt(wages.earned_amount_minor)}
                {wages.reserved_amount_minor > 0 && <> · {tx("in open requests", "в открытых запросах")}: {fmt(wages.reserved_amount_minor)}</>}
                {wages.paid_amount_minor > 0 && <> · {tx("already paid", "уже выплачено")}: {fmt(wages.paid_amount_minor)}</>}
              </p>
            </div>
            {wages.can_request_withdrawal && (
              <Link href="/dashboard/get-money" className="btn-primary">
                {tx("Request early access", "Запросить досрочно")} <ArrowUpRight size={16} />
              </Link>
            )}
          </div>
          {wages.eligibility_reasons.length > 0 && (
            <p className="mt-4 rounded-xl bg-cream/10 p-3 text-[13px] leading-relaxed">
              {wages.eligibility_reasons.map((code) => reasonText(code, locale)).join(" ")}
            </p>
          )}
          {latest && (
            <Link href="/dashboard/history" className="mt-4 flex flex-wrap items-center gap-3 border-t border-cream/15 pt-4 text-[13px]">
              <span>{tx("Latest request", "Последний запрос")}: <b className="numbers">{fmt(latest.amount_minor)}</b></span>
              <StatusBadge status={latest.status} text={requestStatusText(latest.status, locale)} />
            </Link>
          )}
        </section>
      )}

      <ErrorNote text={errors.money} onRetry={() => void load()} />
      {summary && summary.transaction_count === 0 && (
        <section className={panel}>
          <h2 className="text-[18px] font-extrabold">{tx("Start with your income and expenses", "Начните с доходов и расходов")}</h2>
          <p className="mt-2 max-w-[560px] text-[14px] leading-relaxed text-ink-soft">
            {tx(
              "Add a few transactions and ARQAU will show what is safe to spend and answer questions about your money.",
              "Добавьте несколько операций, и ARQAU покажет, сколько можно потратить, и ответит на вопросы о ваших деньгах.",
            )}
          </p>
          <Link href="/dashboard/finance" className="btn-primary mt-5">{tx("Add a transaction", "Добавить операцию")}</Link>
        </section>
      )}
      {summary && summary.transaction_count > 0 && (
        <section className="grid gap-3 sm:grid-cols-3">
          <Stat
            label={tx("Safe to spend this month", "Можно потратить в этом месяце")}
            value={summary.safe_to_spend_minor === null ? "—" : fmt(summary.safe_to_spend_minor)}
            note={
              summary.safe_to_spend_minor === null
                ? tx("Add this month's income to see it", "Добавьте доход за этот месяц")
                : `${tx(
                    `About ${fmt(summary.safe_to_spend_per_day_minor ?? 0)} a day.`,
                    `Около ${fmt(summary.safe_to_spend_per_day_minor ?? 0)} в день.`,
                  )} ${keptAsideText(summary, tx, fmt)}.`
            }
          />
          <Stat label={tx("Income this month", "Доходы за месяц")} value={fmt(summary.month_income_minor)} />
          <Stat label={tx("Spent this month", "Расходы за месяц")} value={fmt(summary.month_expense_minor)} />
        </section>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <section className={panel}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[17px] font-extrabold">{tx("Budgets", "Бюджеты")}</h2>
            <Link href="/dashboard/finance" className="text-[13px] font-bold text-orange-dark">{tx("Manage", "Изменить")}</Link>
          </div>
          {budgets.length === 0 ? (
            <p className="mt-3 text-[13px] text-ink-soft">{tx("No budgets yet. Set a limit for a category to follow it here.", "Бюджетов пока нет. Задайте лимит для категории, и он появится здесь.")}</p>
          ) : (
            <div className="mt-4 space-y-4">
              {budgets.slice(0, 4).map((budget) => <BudgetBar key={budget.id} budget={budget} />)}
            </div>
          )}
        </section>
        <section className={panel}>
          <h2 className="flex items-center gap-2 text-[17px] font-extrabold">
            <Sparkles size={18} className="text-orange" /> {tx("Ask ARQAU", "Спросите ARQAU")}
          </h2>
          <div className="mt-4 space-y-2">
            {questions.map((question) => (
              <Link
                key={question}
                href={`/dashboard/ai?q=${encodeURIComponent(question)}`}
                className="flex items-center justify-between gap-3 rounded-xl bg-cream px-4 py-3 text-[13px] font-semibold transition-colors hover:bg-orange-soft"
              >
                {question} <ChevronRight size={16} className="shrink-0 text-orange" />
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

export function BudgetBar({ budget }: { budget: Budget }) {
  const tx = useText();
  const locale = useLocale();
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale);
  const over = budget.remaining_minor < 0;
  const share = Math.min(100, (budget.spent_minor / Math.max(1, budget.limit_minor)) * 100);
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-[13px]">
        <span className="font-bold">{budget.category}</span>
        <span className={`numbers ${over ? "font-bold text-red-700" : "text-ink-soft"}`}>
          {over
            ? tx(`${fmt(-budget.remaining_minor)} over`, `перерасход ${fmt(-budget.remaining_minor)}`)
            : tx(`${fmt(budget.remaining_minor)} left`, `осталось ${fmt(budget.remaining_minor)}`)}
        </span>
      </div>
      <div className="mt-1.5 h-2 rounded-full bg-ink/10">
        <div className={`h-2 rounded-full ${over ? "bg-red-600" : "bg-orange"}`} style={{ width: `${share}%` }} />
      </div>
      <p className="mt-1 text-[12px] text-ink-soft numbers">
        {tx(`${fmt(budget.spent_minor)} of ${fmt(budget.limit_minor)}`, `${fmt(budget.spent_minor)} из ${fmt(budget.limit_minor)}`)}
        {" · "}
        {budget.period === "weekly" ? tx("this week", "эта неделя") : tx("this month", "этот месяц")}
      </p>
    </div>
  );
}
