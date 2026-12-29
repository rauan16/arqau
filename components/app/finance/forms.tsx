"use client";

import { useId, useState } from "react";
import { api, type Budget, type FinancialSettings, type Goal, type PlannedBill, type Transaction } from "@/lib/api";
import { amountError, formatDay, todayInKazakhstan } from "@/lib/appText";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge, parseTenge } from "@/lib/money";
import Dialog from "../Dialog";
import { dangerButton, ErrorNote, field, labelText, smallButton, smallPrimary } from "../ui";

export type Task =
  | { kind: "transaction"; type: "income" | "expense"; item?: Transaction }
  | { kind: "bill"; item?: PlannedBill; remove?: boolean }
  | { kind: "pay"; item: PlannedBill }
  | { kind: "budget"; item?: Budget }
  | { kind: "goal"; item?: Goal }
  | { kind: "saving"; item: Goal }
  | { kind: "statement" }
  | { kind: "reserve" }
  | { kind: "carried" };

export interface TaskProps {
  busy: boolean;
  error: string;
  onClose: () => void;
  /** Runs one change once. `adds` marks what would be recorded twice if it were sent again. */
  save: (action: () => Promise<unknown>, done: string, adds?: boolean) => void;
}

const typed = (minor: number | null | undefined) => (minor == null ? "" : String(minor / 100));
/** Only what a person changed is sent, so nothing else is overwritten. */
const changed = <T extends object>(next: T, before: { [K in keyof T]?: unknown }) =>
  Object.fromEntries(Object.entries(next).filter(([key, value]) => value !== (before[key as keyof T] ?? ""))) as Partial<T>;

/** An amount typed by a person, checked when the form is sent. */
function useAmount(initial: number | null | undefined, optional = false) {
  const locale = useLocale();
  const [text, setText] = useState(typed(initial));
  const [error, setError] = useState("");
  return {
    text, error,
    change: (value: string) => { setText(value); setError(""); },
    /** undefined: not valid. null: left empty where that is allowed. */
    read(zero = false): number | null | undefined {
      const clean = text.trim();
      if (optional && !clean) return null;
      if (zero && /^0+$/.test(clean)) return 0;
      const minor = parseTenge(clean);
      if (minor !== null) return minor;
      setError(amountError(clean, locale));
      return undefined;
    },
  };
}

function AmountField({ label, amount, hint, placeholder, first = false, disabled }: {
  label: string; amount: ReturnType<typeof useAmount>; hint?: string; placeholder?: string; first?: boolean; disabled: boolean;
}) {
  const id = useId();
  const note = amount.error || hint;
  return (
    <div>
      <label className={labelText}>{label}
        <input
          className={`${field} numbers`} inputMode="decimal" autoComplete="off" data-first={first || undefined} disabled={disabled}
          value={amount.text} onChange={(event) => amount.change(event.target.value)} placeholder={placeholder}
          aria-invalid={!!amount.error} aria-describedby={note ? id : undefined}
        />
      </label>
      {note && <p id={id} role={amount.error ? "alert" : undefined} className={`mt-1.5 text-caption ${amount.error ? "text-danger" : "text-ink-soft"}`}>{note}</p>}
    </div>
  );
}

function TaskForm({ title, action, busy, error, onClose, onSubmit, remove, removeOnly = false, children }: {
  title: string; action: string; onSubmit: () => void; children: React.ReactNode;
  remove?: { question: string; note?: string; run: () => void };
  /** There is nothing left to edit, only to delete. */
  removeOnly?: boolean;
} & Pick<TaskProps, "busy" | "error" | "onClose">) {
  const tx = useText();
  const [removing, setRemoving] = useState(removeOnly);
  return (
    <Dialog title={removing && remove ? remove.question : title} busy={busy} onClose={onClose}>
      {removing && remove ? (
        <>
          <div className="space-y-4 px-5 py-5 sm:px-6">
            <p className="text-body text-ink-soft">{remove.note ?? tx("This cannot be undone.", "Отменить это нельзя.")}</p>
            <ErrorNote text={error} />
          </div>
          <div className="ui-dialog-actions">
            <button type="button" autoFocus data-first disabled={busy} onClick={removeOnly ? onClose : () => setRemoving(false)} className={smallButton}>{removeOnly ? tx("Cancel", "Отмена") : tx("Back", "Назад")}</button>
            <button type="button" disabled={busy} onClick={remove.run} className={dangerButton}>{busy ? tx("Deleting…", "Удаляю…") : tx("Yes, delete", "Да, удалить")}</button>
          </div>
        </>
      ) : (
        <form onSubmit={(event) => { event.preventDefault(); onSubmit(); }}>
          <div className="grid gap-4 px-5 py-5 sm:px-6">
            {children}
            <ErrorNote text={error} />
          </div>
          <div className="ui-dialog-actions">
            {remove && <button type="button" disabled={busy} onClick={() => setRemoving(true)} className={`${smallButton} mr-auto text-danger`}>{tx("Delete", "Удалить")}</button>}
            <button type="button" disabled={busy} onClick={onClose} className={smallButton}>{tx("Cancel", "Отмена")}</button>
            <button type="submit" disabled={busy} className={smallPrimary}>{busy ? tx("Saving…", "Сохраняю…") : action}</button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

function CategoryField({ label, value, options, placeholder, required = false, disabled, onChange }: {
  label: string; value: string; options: string[]; placeholder?: string; required?: boolean; disabled: boolean; onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <label className={labelText}>{label}
      <input className={field} list={id} maxLength={80} autoComplete="off" value={value} required={required} disabled={disabled} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} />
      <datalist id={id}>{options.map((item) => <option key={item} value={item} />)}</datalist>
    </label>
  );
}

export function TransactionTask({ type: first, item, categories, ...task }: TaskProps & {
  type: "income" | "expense"; item?: Transaction; categories: Record<"income" | "expense", string[]>;
}) {
  const tx = useText();
  const { busy, save } = task;
  const [type, setType] = useState(first);
  const amount = useAmount(item?.amount_minor);
  const before = { category: item?.category ?? "", description: item?.description ?? "", date: item?.date?.slice(0, 10) ?? "" };
  const [category, setCategory] = useState(before.category);
  const [note, setNote] = useState(before.description);
  const [day, setDay] = useState(item ? before.date : todayInKazakhstan);
  const income = type === "income";

  function submit() {
    const minor = amount.read();
    if (minor == null) return;
    const values = { type, amount_minor: minor, category: category.trim(), description: note.trim(), date: day };
    if (!item) {
      return save(
        () => api.finance.createTransaction({ ...values, category: values.category || undefined, description: values.description || undefined, date: day || undefined }),
        income ? tx("Income added.", "Доход добавлен.") : tx("Expense added.", "Расход добавлен."), true,
      );
    }
    const { date, ...rest } = values;
    const changes = { ...changed(rest, { ...before, type: item.type, amount_minor: item.amount_minor }), ...(date && date !== before.date && { date }) };
    if (!Object.keys(changes).length) return task.onClose();
    save(() => api.finance.updateTransaction(item.id, changes), tx("Transaction updated.", "Операция изменена."));
  }

  return (
    <TaskForm
      {...task} onSubmit={submit}
      title={item ? tx("Edit transaction", "Изменить операцию") : income ? tx("Add income", "Добавить доход") : tx("Add expense", "Добавить расход")}
      action={item ? tx("Save", "Сохранить") : income ? tx("Add income", "Добавить доход") : tx("Add expense", "Добавить расход")}
      remove={item && {
        question: tx("Delete this transaction?", "Удалить эту операцию?"),
        note: tx("Totals and budgets are calculated again without it. This cannot be undone.", "Итоги и бюджеты будут пересчитаны без неё. Отменить это нельзя."),
        run: () => save(() => api.finance.deleteTransaction(item.id), tx("Transaction deleted.", "Операция удалена.")),
      }}
    >
      <div role="group" aria-label={tx("Type", "Тип")} className="ui-segments">
        {([["expense", tx("Expense", "Расход")], ["income", tx("Income", "Доход")]] as const).map(([value, text]) => (
          <button key={value} type="button" disabled={busy} aria-pressed={type === value} onClick={() => setType(value)}>{text}</button>
        ))}
      </div>
      <AmountField first label={tx("Amount, ₸", "Сумма, ₸")} amount={amount} placeholder="25 000" disabled={busy} />
      <div className="grid gap-4 sm:grid-cols-2">
        <CategoryField label={tx("Category", "Категория")} value={category} options={categories[type]} disabled={busy} onChange={setCategory} placeholder={income ? tx("Salary", "Зарплата") : tx("Food", "Еда")} />
        <label className={labelText}>{tx("Date", "Дата")}
          <input className={field} type="date" max={todayInKazakhstan()} value={day} disabled={busy} required={!!before.date} onChange={(event) => setDay(event.target.value)} />
        </label>
      </div>
      <label className={labelText}>{tx("Note (optional)", "Заметка (необязательно)")}
        <input className={field} maxLength={300} value={note} disabled={busy} onChange={(event) => setNote(event.target.value)} />
      </label>
    </TaskForm>
  );
}

export function BillTask({ item, removeOnly, categories, ...task }: TaskProps & { item?: PlannedBill; removeOnly?: boolean; categories: string[] }) {
  const tx = useText();
  const { busy, save } = task;
  const amount = useAmount(item?.amount_minor);
  const [title, setTitle] = useState(item?.title ?? "");
  const [due, setDue] = useState(item?.due_date ?? todayInKazakhstan);
  const [category, setCategory] = useState(item?.category ?? "");
  const [monthly, setMonthly] = useState(item?.repeats_monthly ?? true);

  function submit() {
    const minor = amount.read();
    if (minor == null) return;
    const values = { title: title.trim(), amount_minor: minor, due_date: due, repeats_monthly: monthly };
    const kind = category.trim();
    if (!item) return save(() => api.finance.createBill({ ...values, category: kind || undefined }), tx("Bill added.", "Счёт добавлен."), true);
    // The date is sent only when it was changed: the server keeps the usual day for short months.
    const changes = { ...changed(values, { ...item }), ...(kind !== (item.category ?? "") && { category: kind || null }) };
    if (!Object.keys(changes).length) return task.onClose();
    save(() => api.finance.updateBill(item.id, changes), tx("Bill updated.", "Счёт изменён."));
  }

  return (
    <TaskForm
      {...task} onSubmit={submit} removeOnly={removeOnly}
      title={item ? tx("Edit bill", "Изменить счёт") : tx("Add a bill", "Добавить счёт")}
      action={item ? tx("Save", "Сохранить") : tx("Add bill", "Добавить счёт")}
      remove={item && {
        question: tx(`Delete the bill ${item.title}?`, `Удалить счёт «${item.title}»?`),
        note: tx("Expenses already recorded stay in the history.", "Уже записанные расходы останутся в истории."),
        run: () => save(() => api.finance.deleteBill(item.id), tx("Bill deleted.", "Счёт удалён.")),
      }}
    >
      <label className={labelText}>{tx("Name", "Название")}
        <input className={field} data-first maxLength={80} value={title} disabled={busy} onChange={(event) => setTitle(event.target.value)} placeholder={tx("Internet", "Интернет")} required />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <AmountField label={tx("Amount, ₸", "Сумма, ₸")} amount={amount} placeholder="12 000" disabled={busy} />
        <label className={labelText}>{tx("Due date", "Срок оплаты")}
          <input className={field} type="date" value={due} disabled={busy} onChange={(event) => setDue(event.target.value)} required />
        </label>
      </div>
      <CategoryField label={tx("Category (optional)", "Категория (необязательно)")} value={category} options={categories} disabled={busy} onChange={setCategory} />
      <label className="flex min-h-6 items-center gap-2.5 text-body">
        <input type="checkbox" className="h-5 w-5 accent-orange-dark" checked={monthly} disabled={busy} onChange={(event) => setMonthly(event.target.checked)} /> {tx("Repeats every month", "Повторяется каждый месяц")}
      </label>
    </TaskForm>
  );
}

/** Two honest answers instead of one button: the expense may already be in the history. */
export function PayTask({ item, busy, error, onClose, save }: TaskProps & { item: PlannedBill }) {
  const tx = useText();
  const locale = useLocale();
  const [record, setRecord] = useState(true);
  const option = (value: boolean, title: string, text: string) => (
    <label className="flex cursor-pointer items-start gap-3 rounded-control border border-border-strong p-3 has-checked:border-ink has-checked:bg-cream">
      <input type="radio" name="record" className="mt-0.5 h-5 w-5 shrink-0 accent-orange-dark" data-first={value || undefined} checked={record === value} disabled={busy} onChange={() => setRecord(value)} />
      <span><span className="block text-body font-semibold">{title}</span><span className="block text-label text-ink-soft">{text}</span></span>
    </label>
  );
  return (
    <TaskForm
      title={tx("Mark as paid", "Отметить оплату")} action={tx("Mark as paid", "Отметить как оплаченный")} busy={busy} error={error} onClose={onClose}
      onSubmit={() => save(
        () => api.finance.payBill(item.id, { due_date: item.due_date, record_expense: record }),
        record ? tx("Marked as paid. The expense is in the history.", "Оплата отмечена. Расход записан в историю.") : tx("Marked as paid.", "Оплата отмечена."),
      )}
    >
      <div>
        <p className="text-figure font-bold numbers">{formatMinorAsTenge(item.amount_minor, locale)}</p>
        <p className="mt-1 text-label text-ink-soft">{item.title} · {tx("due", "срок")} {formatDay(item.due_date, locale)}</p>
      </div>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-label font-semibold">{tx("Is this expense in your history?", "Этот расход уже есть в истории?")}</legend>
        {option(true, tx("No, add it", "Нет, добавить"), tx("An expense with today's date will be recorded.", "Будет записан расход с сегодняшней датой."))}
        {option(false, tx("Yes, it is already there", "Да, уже записан"), tx("Nothing is added, so it is not counted twice.", "Ничего не добавится, и расход не посчитается дважды."))}
      </fieldset>
      <p className="text-caption text-ink-soft">{tx("ARQAU does not make payments. It only keeps a record.", "ARQAU не проводит платежи, а только ведёт учёт.")}</p>
    </TaskForm>
  );
}

export function BudgetTask({ item, categories, ...task }: TaskProps & { item?: Budget; categories: string[] }) {
  const tx = useText();
  const { busy, save } = task;
  const limit = useAmount(item?.limit_minor);
  const [category, setCategory] = useState(item?.category ?? "");
  const weekly = item?.period === "weekly";

  function submit() {
    const minor = limit.read();
    if (minor == null) return;
    if (item) save(() => api.finance.updateBudget(item.id, { limit_minor: minor }), tx("Budget updated.", "Бюджет изменён."));
    else save(() => api.finance.createBudget({ category: category.trim(), limit_minor: minor, period: "monthly" }), tx("Budget added.", "Бюджет добавлен."), true);
  }

  return (
    <TaskForm
      {...task} onSubmit={submit}
      title={item ? tx(`Budget: ${item.category}`, `Бюджет: ${item.category}`) : tx("Add a budget", "Добавить бюджет")}
      action={item ? tx("Save", "Сохранить") : tx("Add budget", "Добавить бюджет")}
      remove={item && {
        question: tx(`Delete the ${item.category} budget?`, `Удалить бюджет «${item.category}»?`),
        note: tx("The expenses in this category stay in the history.", "Расходы этой категории останутся в истории."),
        run: () => save(() => api.finance.deleteBudget(item.id), tx("Budget deleted.", "Бюджет удалён.")),
      }}
    >
      {!item && <CategoryField label={tx("Expense category", "Категория расходов")} value={category} options={categories} required disabled={busy} onChange={setCategory} placeholder={tx("Food", "Еда")} />}
      <AmountField
        first={!!item} amount={limit} placeholder="60 000" disabled={busy}
        label={weekly ? tx("Limit per week, ₸", "Лимит на неделю, ₸") : tx("Limit per month, ₸", "Лимит на месяц, ₸")}
        hint={tx("Expenses with the same category count towards it.", "Учитываются расходы с такой же категорией.")}
      />
    </TaskForm>
  );
}

export function GoalTask({ item, ...task }: TaskProps & { item?: Goal }) {
  const tx = useText();
  const { busy, save } = task;
  const [title, setTitle] = useState(item?.title ?? "");
  const target = useAmount(item?.target_minor);
  // Zero and "no plan" mean the same to a person, so an old zero is shown as empty.
  const plan = useAmount(item?.monthly_plan_minor || null, true);

  function submit() {
    const target_minor = target.read();
    const monthly = plan.read();
    if (target_minor == null || monthly === undefined) return;
    if (!item) {
      return save(() => api.finance.createGoal({ title: title.trim(), target_minor, monthly_plan_minor: monthly ?? undefined }), tx("Goal added.", "Цель добавлена."), true);
    }
    const changes = {
      ...changed({ title: title.trim(), target_minor }, { ...item }),
      ...(monthly !== (item.monthly_plan_minor || null) && { monthly_plan_minor: monthly }),
    };
    if (!Object.keys(changes).length) return task.onClose();
    save(() => api.finance.updateGoal(item.id, changes), tx("Goal updated.", "Цель изменена."));
  }

  return (
    <TaskForm
      {...task} onSubmit={submit}
      title={item ? tx("Edit goal", "Изменить цель") : tx("Add a goal", "Добавить цель")}
      action={item ? tx("Save", "Сохранить") : tx("Add goal", "Добавить цель")}
      remove={item && {
        question: tx(`Delete the goal ${item.title}?`, `Удалить цель «${item.title}»?`),
        note: tx("Its saved progress is deleted too. This cannot be undone.", "Накопленный прогресс тоже удалится. Отменить это нельзя."),
        run: () => save(() => api.finance.deleteGoal(item.id), tx("Goal deleted.", "Цель удалена.")),
      }}
    >
      <label className={labelText}>{tx("Goal", "Цель")}
        <input className={field} data-first maxLength={80} value={title} disabled={busy} onChange={(event) => setTitle(event.target.value)} placeholder={tx("Holiday", "Отпуск")} required />
      </label>
      <AmountField label={tx("Target, ₸", "Нужно накопить, ₸")} amount={target} placeholder="300 000" disabled={busy} />
      <AmountField
        label={tx("Plan per month, ₸ (optional)", "План на месяц, ₸ (необязательно)")} amount={plan} placeholder="25 000" disabled={busy}
        hint={tx("This month's plan is kept out of the money you can spend.", "План на этот месяц не входит в сумму, которую можно потратить.")}
      />
    </TaskForm>
  );
}

export function SavingTask({ item, ...task }: TaskProps & { item: Goal }) {
  const tx = useText();
  const locale = useLocale();
  const amount = useAmount(null);
  return (
    <TaskForm
      {...task} title={tx(`Add savings: ${item.title}`, `Пополнить: ${item.title}`)} action={tx("Add", "Добавить")}
      onSubmit={() => {
        const minor = amount.read();
        if (minor != null) task.save(() => api.finance.updateGoal(item.id, { add_minor: minor }), tx("Savings added.", "Накопления добавлены."), true);
      }}
    >
      <p className="text-body text-ink-soft numbers">{tx("Saved so far", "Уже накоплено")}: <b className="text-ink">{formatMinorAsTenge(item.current_minor, locale)}</b> {tx("of", "из")} {formatMinorAsTenge(item.target_minor, locale)}</p>
      <AmountField first label={tx("Amount, ₸", "Сумма, ₸")} amount={amount} placeholder="25 000" disabled={task.busy} hint={tx("ARQAU only tracks progress. No money is moved.", "ARQAU только отмечает прогресс. Деньги не переводятся.")} />
    </TaskForm>
  );
}

/** The reserve, or what was left from last month. Empty clears it; zero is a real answer. */
export function SettingTask({ kind, settings, ...task }: TaskProps & { kind: "reserve" | "carried"; settings: FinancialSettings }) {
  const tx = useText();
  const reserve = kind === "reserve";
  const amount = useAmount(reserve ? settings.reserve_minor : settings.carried_over_minor, true);
  return (
    <TaskForm
      {...task} action={tx("Save", "Сохранить")}
      title={reserve ? tx("Reserve", "Резерв") : tx("Left from last month", "Осталось с прошлого месяца")}
      onSubmit={() => {
        const minor = amount.read(true);
        if (minor === undefined) return;
        task.save(() => api.financial.updateSettings(reserve ? { reserve_minor: minor } : { carried_over_minor: minor }), reserve ? tx("Reserve saved.", "Резерв сохранён.") : tx("Saved.", "Сохранено."));
      }}
    >
      <AmountField
        first amount={amount} placeholder={tx("Not set", "Не указано")} disabled={task.busy}
        label={reserve ? tx("Reserve to keep untouched, ₸", "Неприкосновенный резерв, ₸") : tx("Left from last month, ₸", "Осталось с прошлого месяца, ₸")}
        hint={reserve
          ? settings.reserve_auto ? tx("Now ARQAU works the reserve out itself. An amount you save here takes its place.", "Сейчас ARQAU считает резерв сам. Если сохранить здесь сумму, будет действовать она.") : tx("What-if warns you before a purchase reaches this money. Enter 0 if you do not need one.", "Калькулятор предупредит, если покупка заденет эти деньги. Введите 0, если резерв не нужен.")
          : tx("Useful when your salary came at the end of last month. Counts for this month only.", "Пригодится, если зарплата пришла в конце прошлого месяца. Действует только в этом месяце.")}
      />
    </TaskForm>
  );
}
