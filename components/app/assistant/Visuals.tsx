"use client";

import { ArrowDown, ArrowUp, Equal, Plus } from "lucide-react";
import type { AuthoritativeCopilotFacts, CopilotResponse, SpendingChange, SpendingComparison } from "@/lib/api";
import { formatDay } from "@/lib/appText";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import { Division } from "../dashboard/Month";
import { PartsBar, toneOf, type Part } from "../tones";

const box = "border-y border-border py-4";

/** The server chooses the picture and supplies every figure in it. Nothing here comes from the AI. */
export default function Visuals({ reply }: { reply: CopilotResponse }) {
  const facts = reply.authoritative_facts;
  return (reply.visuals ?? []).map((kind) => {
    if (kind === "month_breakdown") return <MonthBreakdown key={kind} facts={facts} />;
    if (kind === "category_breakdown") return <Categories key={kind} facts={facts} />;
    return facts.spending_comparison ? <Comparison key={kind} comparison={facts.spending_comparison} /> : null;
  });
}

function MonthBreakdown({ facts }: { facts: AuthoritativeCopilotFacts }) {
  if (!facts.month || facts.safe_to_spend_minor == null) return null;
  return (
    <Division className={box} money={facts.month.money_minor} safe={facts.safe_to_spend_minor} short={facts.month.short_minor} summary={{
      month_expense_minor: facts.total_spending_minor ?? 0, bills_unpaid_minor: facts.upcoming_bills_unpaid_minor ?? 0,
      budgets_set_aside_minor: facts.budgets_set_aside_minor ?? 0, goals_set_aside_minor: facts.goals_set_aside_minor ?? 0,
      reserve_minor: facts.reserve_target_minor ?? null,
    }} />
  );
}

function Categories({ facts }: { facts: AuthoritativeCopilotFacts }) {
  const tx = useText();
  const locale = useLocale();
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale);
  const parts: Part[] = facts.top_spending_categories.map((item) => ({
    label: item.category || tx("No category", "Без категории"), amount: item.amount_minor, tone: toneOf(item.category), text: fmt(item.amount_minor),
  }));
  const other = facts.month?.other_spending_minor ?? 0;
  if (other > 0) parts.push({ label: tx("Everything else", "Остальное"), amount: other, tone: "ink", text: fmt(other) });
  if (!parts.length) return null;
  return (
    <section aria-label={tx("Expenses by category", "Расходы по категориям")} className={box}>
      <h3 className="text-label font-semibold numbers">
        {tx("Expenses this month", "Расходы за месяц")}: {fmt(facts.total_spending_minor ?? 0)}
        {!!facts.income_amount_minor && <span className="font-normal text-ink-soft">. {tx("Income", "Доходы")}: {fmt(facts.income_amount_minor)}</span>}
      </h3>
      <PartsBar parts={parts} />
    </section>
  );
}

const SIGN = {
  more: { icon: ArrowUp, tone: "text-orange-dark" }, new: { icon: Plus, tone: "text-orange-dark" },
  less: { icon: ArrowDown, tone: "text-success" }, same: { icon: Equal, tone: "text-ink-soft" },
} as const;

/** This month so far against the same days of last month. The direction is always a word, not only a colour. */
function Comparison({ comparison }: { comparison: SpendingComparison }) {
  const tx = useText();
  const locale = useLocale();
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale);
  const days = (start: string, end: string) => `${formatDay(start, locale)} – ${formatDay(end, locale)}`;
  const change = (item: SpendingChange) => {
    if (item.direction === "same") return tx("No change", "Без изменений");
    const amount = fmt(item.change_minor);
    const share = item.change_percent === null ? "" : ` (${item.change_percent}%)`;
    return item.direction === "less" ? tx(`${amount} less${share}`, `${amount} меньше${share}`) : tx(`${amount} more${share}`, `${amount} больше${share}`);
  };
  const row = (item: SpendingChange, name: string) => {
    const { icon: Icon, tone } = SIGN[item.direction];
    return (
      <li key={name} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2.5">
        <div className="min-w-0">
          <p className="font-semibold [overflow-wrap:anywhere]">{name}</p>
          <p className="text-caption text-ink-soft numbers">{item.direction === "new"
            ? tx(`Nothing then, ${fmt(item.current_minor)} now`, `Тогда ничего, сейчас ${fmt(item.current_minor)}`)
            : tx(`${fmt(item.previous_minor)} then, ${fmt(item.current_minor)} now`, `Тогда ${fmt(item.previous_minor)}, сейчас ${fmt(item.current_minor)}`)}</p>
        </div>
        <p className={`ml-auto inline-flex items-center gap-1.5 whitespace-nowrap font-semibold numbers ${tone}`}><Icon aria-hidden="true" size={15} strokeWidth={2} />{change(item)}</p>
      </li>
    );
  };
  return (
    <section aria-label={tx("Spending compared with last month", "Траты по сравнению с прошлым месяцем")} className={box}>
      <h3 className="text-label font-semibold">{tx("Spending compared with the same days of last month", "Траты по сравнению с теми же днями прошлого месяца")}</h3>
      <p className="mt-1 text-caption text-ink-soft numbers">
        <span className="block">{tx("Now", "Сейчас")}: {days(comparison.current_start, comparison.current_end)}</span>
        <span className="block">{tx("Then", "Тогда")}: {days(comparison.previous_start, comparison.previous_end)}</span>
        {comparison.records_start && <span className="block">{tx("Your records begin on", "Ваши записи начинаются с")} {formatDay(comparison.records_start, locale)}</span>}
      </p>
      <ul className="mt-2 divide-y divide-border text-body">
        {comparison.categories.map((item) => row(item, item.category || tx("No category", "Без категории")))}
        {row(comparison.total, tx("All spending", "Все траты"))}
      </ul>
    </section>
  );
}
