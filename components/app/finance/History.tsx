"use client";

import { Pencil } from "lucide-react";
import { useState } from "react";
import { type Transaction } from "@/lib/api";
import { formatDay, formatDeadline } from "@/lib/appText";
import type { Locale } from "@/lib/i18n";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import { CategoryTile, PartsBar, toneOf } from "../tones";
import { EmptyNote, field, iconButton, labelText, smallButton } from "../ui";
import type { Task } from "./forms";

const SHOWN = 25;
const TOP = 5;
/** "Food" and "food " are one category, as on the server. */
export const categoryKey = (category?: string | null) => (category ?? "").trim().split(/\s+/).join(" ").toLowerCase();
/** Each category once, in the spelling met first. */
export function uniqueCategories(names: (string | null | undefined)[]): string[] {
  const byKey = new Map<string, string>();
  for (const name of names) if (name?.trim() && !byKey.has(categoryKey(name))) byKey.set(categoryKey(name), name.trim());
  return [...byKey.values()];
}
/** Records without a date count on the day they were made, in Kazakhstan. */
export const transactionDay = (item: Transaction, locale: Locale) =>
  (item.date ? formatDay(item.date, locale) : item.created_at ? formatDeadline(item.created_at, locale) : "—");
export const transactionName = (item: Transaction, tx: (en: string, ru: string) => string) =>
  item.category || item.merchant || (item.type === "income" ? tx("Income", "Доход") : tx("Expense", "Расход"));
const monthBefore = (month: string) => {
  const [year, index] = month.split("-").map(Number);
  return index === 1 ? `${year - 1}-12` : `${year}-${String(index - 1).padStart(2, "0")}`;
};

export default function FinanceHistory({ items, total, month, loadingMore, onMore, open }: {
  items: Transaction[];
  /** All records on the server; `items` are the newest of them. */
  total: number;
  /** The current month in Kazakhstan, YYYY-MM. */
  month: string;
  loadingMore: boolean;
  onMore: () => void;
  open: (task: Task) => void;
}) {
  const tx = useText();
  const locale = useLocale();
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale);
  const [type, setType] = useState<"" | "income" | "expense">("");
  const [period, setPeriod] = useState<"this" | "last" | "all">("this");
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(SHOWN);
  const first = <T,>(set: (value: T) => void) => (value: T) => { set(value); setShown(SHOWN); };

  const day = (item: Transaction) => transactionDay(item, locale);
  const monthOf = (item: Transaction) => (item.date
    ? item.date.slice(0, 7)
    : item.created_at ? new Date(Date.parse(`${item.created_at.slice(0, 19)}Z`) + 5 * 3_600_000).toISOString().slice(0, 7) : "");
  const name = (item: Transaction) => transactionName(item, tx);

  const wanted = query.trim().toLowerCase();
  const wantedMonth = period === "this" ? month : period === "last" ? monthBefore(month) : "";
  const categories = uniqueCategories(items.map((item) => item.category)).sort((a, b) => a.localeCompare(b, locale));
  const found = items.filter((item) =>
    (!type || item.type === type)
    && (!wantedMonth || monthOf(item) === wantedMonth)
    && (!category || categoryKey(item.category) === category)
    && (!wanted || [item.category, item.merchant, item.description].some((text) => text?.toLowerCase().includes(wanted))));
  const sum = (kind: Transaction["type"]) => found.reduce((all, item) => (item.type === kind ? all + item.amount_minor : all), 0);
  const income = sum("income");
  const expenses = sum("expense");
  // The largest categories of what is listed; the rest together, so the parts add up to the expenses above.
  const byCategory = new Map<string, { label: string; amount: number }>();
  for (const item of found) if (item.type === "expense") {
    const label = item.category?.trim() || tx("No category", "Без категории");
    const entry = byCategory.get(categoryKey(label)) ?? { label, amount: 0 };
    entry.amount += item.amount_minor;
    byCategory.set(categoryKey(label), entry);
  }
  const ranked = [...byCategory.values()].sort((a, b) => b.amount - a.amount);
  const others = ranked.slice(TOP).reduce((all, { amount }) => all + amount, 0);
  const split = [
    ...ranked.slice(0, TOP).map(({ label, amount }) => ({ label, amount, tone: toneOf(label), text: fmt(amount) })),
    ...(others ? [{ label: tx("Everything else", "Остальное"), amount: others, tone: "ink" as const, text: fmt(others) }] : []),
  ];
  const filtered = !!(type || category || wanted || period !== "all");
  const clear = () => { setType(""); setPeriod("all"); setCategory(""); setQuery(""); setShown(SHOWN); };

  return (
    <>
      <h2 className="text-title font-bold">{tx("Transactions", "Операции")}</h2>
      {total === 0 ? (
        <EmptyNote>{tx("No transactions yet. Add your income first: the figures above are calculated from it.", "Операций пока нет. Сначала добавьте доход: по нему рассчитываются суммы выше.")}</EmptyNote>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 items-end gap-3 sm:grid-cols-[auto_1fr_1fr]">
            <div role="group" aria-label={tx("Type", "Тип")} className="ui-segments col-span-2 sm:col-span-1">
              {([["", tx("All", "Все")], ["income", tx("Income", "Доходы")], ["expense", tx("Expenses", "Расходы")]] as const).map(([value, text]) => (
                <button key={value} type="button" aria-pressed={type === value} onClick={() => first(setType)(value)}>{text}</button>
              ))}
            </div>
            <label className={labelText}>{tx("Period", "Период")}
              <select className={field} value={period} onChange={(event) => first(setPeriod)(event.target.value as typeof period)}>
                <option value="this">{tx("This month", "Этот месяц")}</option>
                <option value="last">{tx("Last month", "Прошлый месяц")}</option>
                <option value="all">{tx("All time", "Всё время")}</option>
              </select>
            </label>
            <label className={labelText}>{tx("Category", "Категория")}
              <select className={field} value={category} onChange={(event) => first(setCategory)(event.target.value)}>
                <option value="">{tx("All", "Все")}</option>
                {categories.map((item) => <option key={item} value={categoryKey(item)}>{item}</option>)}
              </select>
            </label>
            <label className={`${labelText} col-span-2 sm:col-span-3`}>{tx("Search", "Поиск")}
              <input className={field} type="search" value={query} onChange={(event) => first(setQuery)(event.target.value)} placeholder={tx("Category, shop or note", "Категория, магазин или заметка")} />
            </label>
          </div>

          <p role="status" className="mt-4 flex flex-wrap gap-x-4 gap-y-1 border-b border-border pb-3 text-label text-ink-soft numbers">
            <span>{tx("Found", "Найдено")}: {found.length}</span>
            {income > 0 && <span>{tx("Income", "Доходы")}: <b className="text-ink">{fmt(income)}</b></span>}
            {expenses > 0 && <span>{tx("Expenses", "Расходы")}: <b className="text-ink">{fmt(expenses)}</b></span>}
          </p>
          {ranked.length > 1 && (
            <section aria-label={tx("Expenses by category", "Расходы по категориям")} className="border-b border-border py-4">
              <h3 className="text-label font-semibold">{tx("Expenses by category", "Расходы по категориям")}</h3>
              <PartsBar parts={split} />
            </section>
          )}
          {found.length === 0 && (
            <>
              <EmptyNote>{tx("Nothing matches these filters.", "По этим условиям ничего нет.")}</EmptyNote>
              {filtered && <button type="button" onClick={clear} className={`${smallButton} mt-3`}>{tx("Show all transactions", "Показать все операции")}</button>}
            </>
          )}
          <ul className="divide-y divide-border">
            {found.slice(0, shown).map((item) => {
              const details = [item.merchant !== name(item) && item.merchant, item.description !== name(item) && item.description].filter(Boolean).join(" · ");
              return (
                <li key={item.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-3 py-2">
                  <CategoryTile name={name(item)} income={item.type === "income"} />
                  <span className="min-w-0">
                    <span className="block truncate text-body font-semibold">{name(item)}</span>
                    <span className="block truncate text-caption text-ink-soft">{[day(item), details].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className={`whitespace-nowrap text-right text-body font-semibold numbers ${item.type === "income" ? "text-success" : ""}`}>{item.type === "income" ? "+" : "−"}{fmt(item.amount_minor)}</span>
                  <button type="button" aria-label={tx(`Edit: ${name(item)}, ${fmt(item.amount_minor)}`, `Изменить: ${name(item)}, ${fmt(item.amount_minor)}`)} onClick={() => open({ kind: "transaction", type: item.type, item })} className={iconButton}><Pencil size={15} /></button>
                </li>
              );
            })}
          </ul>
          {found.length > shown && <button type="button" onClick={() => setShown(shown + SHOWN)} className={`${smallButton} mt-3`}>{tx(`Show more (${found.length - shown})`, `Показать ещё (${found.length - shown})`)}</button>}
          {total > items.length && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-control bg-cream px-4 py-3 text-label text-ink-soft">
              <span>{tx(`The search covers the latest ${items.length} of ${total} transactions.`, `Поиск идёт по последним ${items.length} операциям из ${total}.`)}</span>
              <button type="button" disabled={loadingMore} onClick={onMore} className={smallButton}>{loadingMore ? tx("Loading…", "Загружаю…") : tx("Load older", "Загрузить более ранние")}</button>
            </div>
          )}
        </>
      )}
    </>
  );
}
