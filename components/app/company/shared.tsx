"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Building2 } from "lucide-react";
import { ApiError, type CompanyDepartment, type CompanyMembership } from "@/lib/api";
import { errorText } from "@/lib/appText";
import { useLocale, useText } from "@/lib/language-context";
import Dialog from "../Dialog";
import { dangerButton, ErrorNote, field, labelText, panel, Skeleton, smallButton, smallPrimary } from "../ui";

export const PAGE = 50;

/** Resolves to null only on 404, so an outage is never read as "nothing there". */
export async function orNull<T>(call: Promise<T>): Promise<T | null> {
  try {
    return await call;
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

export const companyName = ({ employer }: CompanyMembership) => employer.display_name || employer.legal_name;

/** One change at a time: runs it, reports the result, reads the page again. */
export function useAction(load: () => Promise<void>) {
  const locale = useLocale();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  // State changes too late to stop a second quick press.
  const running = useRef(false);
  const moved = useRef(false);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // The button that started it may be gone together with its row.
    if (!busy && moved.current && document.activeElement === document.body) list.current?.focus({ preventScroll: true });
    moved.current = busy;
  }, [busy]);

  async function run<T>(action: () => Promise<T>, done: string | ((result: T) => string), after?: () => void) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await action();
      // First the new list, then the result: the old state must not stand next to it.
      await load();
      setMessage(typeof done === "string" ? done : done(result));
      after?.();
    } catch (e) {
      await load();
      setError(errorText(e, locale));
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  /** Forgets the last result, before something new is opened. */
  const clear = () => { setError(""); setMessage(""); };
  return { busy, error, setError, message, clear, run, list };
}

export function NoCompany() {
  const tx = useText();
  return (
    <section className={`${panel} mx-auto max-w-2xl p-8`}>
      <Building2 className="text-orange-dark" />
      <h1 className="mt-4 text-[28px] font-extrabold">{tx("Set up your company", "Создайте компанию")}</h1>
      <p className="mt-2 text-[14px] leading-relaxed text-ink-soft">
        {tx(
          "This account does not manage a company yet. Create one to invite employees and review early-access requests.",
          "Этот аккаунт пока не управляет компанией. Создайте её, чтобы приглашать сотрудников и рассматривать запросы на досрочную выплату.",
        )}
      </p>
      <Link href="/business/register" className="btn-primary mt-5">{tx("Create company", "Создать компанию")}</Link>
    </section>
  );
}

/** What a page shows instead of itself, or null when it can be shown. */
export function useCompanyGate({ loading, error, company, allowed = true, onRetry }: {
  loading: boolean; error: string; company: unknown; allowed?: boolean; onRetry: () => void;
}) {
  const tx = useText();
  if (loading) return <Skeleton />;
  if (!company) return error ? <ErrorNote text={error} onRetry={onRetry} /> : <NoCompany />;
  if (!allowed) {
    return (
      <section className={`${panel} mx-auto max-w-2xl p-8`}>
        <h1 className="text-[22px] font-extrabold">{tx("Only company owners can open this page", "Эта страница доступна только владельцам компании")}</h1>
      </section>
    );
  }
  return null;
}

export function DepartmentSelect({ label, none, value, departments, onChange }: {
  label: string; none: string; value: string; departments: CompanyDepartment[]; onChange: (id: string) => void;
}) {
  return (
    <label className={labelText}>{label}
      <select className={field} value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{none}</option>
        {departments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
    </label>
  );
}

/** One task in front of the page: a form, or a last question before a change. */
export function TaskDialog({ title, action, busy, error, danger = false, disabled = false, onSubmit, onClose, onBack, children }: {
  title: string; action: string; busy: boolean; error: string; danger?: boolean; disabled?: boolean;
  onSubmit: () => void; onClose: () => void;
  /** Set when the task was opened from details, which it then returns to. */
  onBack?: () => void;
  children?: React.ReactNode;
}) {
  const tx = useText();
  return (
    <Dialog title={title} busy={busy} onClose={onClose}>
      <form onSubmit={(event) => { event.preventDefault(); onSubmit(); }}>
        <div className="grid gap-4 px-5 py-5 text-body sm:px-6">
          {children}
          <ErrorNote text={error} />
        </div>
        <div className="ui-dialog-actions">
          <button type="button" disabled={busy} onClick={onBack ?? onClose} className={smallButton}>{onBack ? tx("Back", "Назад") : tx("Cancel", "Отмена")}</button>
          <button type="submit" disabled={busy || disabled} className={danger ? dangerButton : smallPrimary}>{busy ? tx("Saving…", "Сохраняю…") : action}</button>
        </div>
      </form>
    </Dialog>
  );
}

/** Label and value pairs of one record. Empty ones are left out. */
export function Facts({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <dl className="divide-y divide-border text-body">
      {items.filter(([, value]) => value).map(([label, value]) => (
        <div key={label} className="flex items-baseline justify-between gap-4 py-2 first:pt-0 last:pb-0">
          <dt className="shrink-0 text-ink-soft">{label}</dt><dd className="min-w-0 break-words text-right font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A mouse may open a record anywhere in its row. The keyboard uses the button with the name. */
export function openRow(event: React.MouseEvent<HTMLTableRowElement>) {
  if ((event.target as HTMLElement).closest("button") || window.getSelection()?.toString()) return;
  const name = event.currentTarget.querySelector("button");
  name?.focus();
  name?.click();
}

/** Asks once more, in place, before something is changed. `danger` is for what ends, removes or refuses. */
export function Confirm({ title, text, action, busy, danger = false, onConfirm, onCancel, children }: {
  title: string; text?: string; action: string; busy: boolean; danger?: boolean; onConfirm: () => void; onCancel: () => void; children?: React.ReactNode;
}) {
  const tx = useText();
  return (
    <div className={`mt-3 rounded-control border p-4 text-label ${danger ? "border-danger-line bg-danger-soft" : "border-border bg-cream"}`}>
      <p className="font-bold">{title}</p>
      {text && <p className="mt-1 leading-relaxed text-ink-soft">{text}</p>}
      {children}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={onConfirm} className={danger ? dangerButton : smallPrimary}>{action}</button>
        <button type="button" disabled={busy} onClick={onCancel} className={smallButton}>{tx("Back", "Назад")}</button>
      </div>
    </div>
  );
}

export function ShowMore({ left, onClick }: { left: number; onClick: () => void }) {
  const tx = useText();
  if (left <= 0) return null;
  return <button type="button" onClick={onClick} className={`${smallButton} mt-4`}>{tx(`Show more (${left})`, `Показать ещё (${left})`)}</button>;
}
