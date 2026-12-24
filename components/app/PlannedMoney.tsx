"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { api, type FinancialSettings, type PlannedBill } from "@/lib/api";
import { amountError, formatDay, todayInput } from "@/lib/appText";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge, parseTenge } from "@/lib/money";
import { field, labelText, panel, smallButton, smallPrimary } from "./ui";

type Props = {
  bills: PlannedBill[];
  settings: FinancialSettings;
  saving: boolean;
  onError: (text: string) => void;
  save: (action: () => Promise<unknown>, done?: () => void) => Promise<void>;
  remove: (question: string, action: () => Promise<unknown>) => void;
};

/** Bills, reserve and last month's money: everything What-if protects besides budgets and goals. */
export default function PlannedMoney({ bills, settings, saving, onError, save, remove }: Props) {
  const tx = useText();
  const locale = useLocale();
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale);
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [due, setDue] = useState(todayInput);
  const [category, setCategory] = useState("");
  const [monthly, setMonthly] = useState(true);
  const [paying, setPaying] = useState("");

  function addBill(event: React.FormEvent) {
    event.preventDefault();
    const minor = parseTenge(amount);
    if (minor === null) return onError(amountError(amount, locale));
    void save(
      () => api.finance.createBill({
        title: title.trim(), amount_minor: minor, due_date: due, repeats_monthly: monthly, category: category.trim() || undefined,
      }),
      () => { setTitle(""); setAmount(""); setCategory(""); setDue(todayInput()); },
    );
  }

  const pay = (bill: PlannedBill, record_expense: boolean) =>
    void save(() => api.finance.payBill(bill.id, { due_date: bill.due_date, record_expense }), () => setPaying(""));

  const note = (bill: PlannedBill) => {
    if (bill.status === "paid") return tx(`Paid ${formatDay(bill.paid_on, locale)}`, `Оплачен ${formatDay(bill.paid_on, locale)}`);
    const day = formatDay(bill.due_date, locale);
    return [
      bill.status === "overdue" ? tx(`Overdue since ${day}`, `Просрочен с ${day}`) : tx(`Due ${day}`, `Оплатить до ${day}`),
      bill.repeats_monthly ? tx("every month", "каждый месяц") : "",
      bill.category ?? "",
    ].filter(Boolean).join(" · ");
  };

  return (
    <div id="plans" className="grid scroll-mt-24 items-start gap-5 xl:grid-cols-[1.15fr_0.85fr]">
      <section className={panel}>
        <h2 className="text-[18px] font-extrabold">{tx("Upcoming bills", "Предстоящие счета")}</h2>
        <p className="mt-1 text-[12px] text-ink-soft">{tx("Unpaid bills due this month are kept out of the money you can spend.", "Неоплаченные счета этого месяца не входят в сумму, которую можно потратить.")}</p>
        {bills.length === 0 && <p className="mt-4 text-[13px] text-ink-soft">{tx("No bills yet.", "Счетов пока нет.")}</p>}
        <ul className="mt-2 divide-y divide-ink/[0.07]">
          {bills.map((bill) => (
            <li key={bill.id} className="py-3">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-bold">{bill.title}</p>
                  <p className={`text-[12px] ${bill.status === "overdue" ? "font-bold text-red-700" : "text-ink-soft"}`}>{note(bill)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="whitespace-nowrap text-[14px] font-bold numbers">{fmt(bill.amount_minor)}</span>
                  <button type="button" disabled={saving} aria-label={tx(`Delete bill ${bill.title}`, `Удалить счёт «${bill.title}»`)} onClick={() => remove(tx(`Delete the bill ${bill.title}?`, `Удалить счёт «${bill.title}»?`), () => api.finance.deleteBill(bill.id))} className="p-1 text-ink-soft hover:text-red-600"><Trash2 size={15} /></button>
                </div>
              </div>
              {bill.status !== "paid" && (paying === bill.id ? (
                <div className="mt-2 rounded-xl bg-cream p-3 text-[13px]">
                  <p>{tx("ARQAU does not make payments. Add this bill to your expenses?", "ARQAU не проводит платежи. Добавить этот счёт в расходы?")}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" disabled={saving} onClick={() => pay(bill, true)} className={smallPrimary}>{tx("Paid, add the expense", "Оплачен, добавить расход")}</button>
                    <button type="button" disabled={saving} onClick={() => pay(bill, false)} className={smallButton}>{tx("Paid, expense already added", "Оплачен, расход уже записан")}</button>
                    <button type="button" onClick={() => setPaying("")} className={smallButton}>{tx("Cancel", "Отмена")}</button>
                  </div>
                </div>
              ) : (
                <button type="button" onClick={() => setPaying(bill.id)} className={`${smallButton} mt-2`}>{tx("I paid it", "Я оплатил(а)")}</button>
              ))}
            </li>
          ))}
        </ul>
        <form onSubmit={addBill} className="mt-3 grid gap-3 border-t border-ink/[0.07] pt-4 sm:grid-cols-2">
          <label className={labelText}>{tx("Bill", "Счёт")}
            <input className={field} maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={tx("Internet", "Интернет")} required />
          </label>
          <label className={labelText}>{tx("Amount, ₸", "Сумма, ₸")}
            <input className={field} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="12 000" required />
          </label>
          <label className={labelText}>{tx("Due date", "Срок оплаты")}
            <input className={field} type="date" value={due} onChange={(e) => setDue(e.target.value)} required />
          </label>
          <label className={labelText}>{tx("Category (optional)", "Категория (необязательно)")}
            <input className={field} list="categories" maxLength={80} value={category} onChange={(e) => setCategory(e.target.value)} />
          </label>
          <label className="flex items-center gap-2 text-[13px] sm:col-span-2">
            <input type="checkbox" className="h-4 w-4 accent-orange" checked={monthly} onChange={(e) => setMonthly(e.target.checked)} /> {tx("Repeats every month", "Повторяется каждый месяц")}
          </label>
          <button disabled={saving} className={`${smallButton} justify-center sm:col-span-2`} type="submit"><Plus size={14} /> {tx("Add bill", "Добавить счёт")}</button>
        </form>
      </section>

      <section className={panel}>
        <h2 className="text-[18px] font-extrabold">{tx("Reserve and last month", "Резерв и прошлый месяц")}</h2>
        <div className="mt-4 space-y-5">
          <SettingField
            key={`reserve-${settings.reserve_minor}`}
            label={tx("Reserve to keep untouched, ₸", "Неприкосновенный резерв, ₸")}
            hint={tx("What-if warns you before a purchase reaches this money. Enter 0 if you do not need one.", "Калькулятор предупредит, если покупка заденет эти деньги. Введите 0, если резерв не нужен.")}
            value={settings.reserve_minor}
            saving={saving} onError={onError}
            onSave={(minor) => save(() => api.financial.updateSettings({ reserve_minor: minor }))}
          />
          <SettingField
            key={`carried-${settings.carried_over_minor}`}
            label={tx("Left from last month, ₸", "Осталось с прошлого месяца, ₸")}
            hint={tx("Useful when your salary came at the end of last month. Counts for this month only.", "Пригодится, если зарплата пришла в конце прошлого месяца. Действует только в этом месяце.")}
            value={settings.carried_over_minor}
            saving={saving} onError={onError}
            onSave={(minor) => save(() => api.financial.updateSettings({ carried_over_minor: minor }))}
          />
        </div>
      </section>
    </div>
  );
}

function SettingField({ label, hint, value, saving, onSave, onError }: {
  label: string; hint: string; value: number | null; saving: boolean;
  onSave: (minor: number | null) => Promise<void>; onError: (text: string) => void;
}) {
  const tx = useText();
  const locale = useLocale();
  const initial = value === null ? "" : String(value / 100);
  const [text, setText] = useState(initial);
  function submit(event: React.FormEvent) {
    event.preventDefault();
    const clean = text.trim();
    // Empty clears the setting; zero is a real answer.
    const minor = clean === "" ? null : /^0+$/.test(clean) ? 0 : parseTenge(clean);
    if (minor === null && clean !== "") return onError(amountError(clean, locale));
    void onSave(minor);
  }
  return (
    <form onSubmit={submit}>
      <div className="flex items-end gap-2">
        <label className={`${labelText} min-w-0 flex-1`}>{label}
          <input className={field} inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} placeholder={tx("Not set", "Не указано")} />
        </label>
        <button type="submit" disabled={saving || text === initial} className={smallButton}>{tx("Save", "Сохранить")}</button>
      </div>
      <p className="mt-1.5 text-[12px] leading-relaxed text-ink-soft">{hint}</p>
    </form>
  );
}
