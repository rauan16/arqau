"use client";

import { useEffect, useRef, useState } from "react";
import { api, ApiError, type CompanyDepartment, type CompanyInvitation } from "@/lib/api";
import { amountError, emailStatusText, formatDay, formatDeadline, invitationStatusText, todayInput } from "@/lib/appText";
import { useAuth } from "@/lib/auth-context";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge, parseTenge } from "@/lib/money";
import { EmptyNote, field, labelText, smallButton, StatusBadge } from "../../ui";
import { DepartmentSelect, PAGE, ShowMore, TaskDialog, type useAction } from "../shared";

type Action = Pick<ReturnType<typeof useAction>, "busy" | "error" | "setError" | "run">;

/** The company believes it wrote to this person, but nothing arrived. */
export const notDelivered = (item: CompanyInvitation) => item.status === "pending" && (item.email_status === "failed" || item.email_status === "not_sent");

/** The usual text for "too many" asks to wait a minute, but this limit is per hour and per day. */
async function explained<T>(call: Promise<T>): Promise<T> {
  try {
    return await call;
  } catch (e) {
    throw e instanceof ApiError && e.status === 429 ? new ApiError("Too many invitations. Try again later.", 409) : e;
  }
}

export function InviteDialog({ companyId, departments, busy, error, setError, run, onClose, onDone }: Action & {
  companyId: string; departments: CompanyDepartment[]; onClose: () => void;
  /** Where the new record is: an invitation waits, one's own employment starts at once. */
  onDone: (view: "team" | "invitations") => void;
}) {
  const tx = useText();
  const locale = useLocale();
  const { user } = useAuth();
  const [form, setForm] = useState(() => ({ email: "", name: "", number: "", salary: "", department: "", start: todayInput() }));
  const [chosen, setLanguage] = useState<"ru" | "en" | "">("");
  const language = chosen || locale;
  const myself = form.email.trim().toLowerCase() === user?.email.toLowerCase();
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value });

  function invite() {
    const minor = parseTenge(form.salary);
    if (minor === null) return setError(amountError(form.salary, locale));
    const terms = {
      email: form.email.trim(),
      display_name: form.name.trim() || undefined,
      external_employee_id: form.number.trim() || undefined,
      department_id: form.department || undefined,
      monthly_salary_amount_minor: minor,
      start_date: form.start || undefined,
    };
    void run<unknown>(
      () => (myself ? api.employers.onboardEmployee(companyId, terms) : explained(api.company.invite(companyId, { ...terms, language }))),
      myself
        ? tx("You are now an employee of this company.", "Теперь вы сотрудник этой компании.")
        : tx("Invitation created. The list shows whether its email was sent.", "Приглашение создано. В списке видно, отправлено ли письмо."),
      () => onDone(myself ? "team" : "invitations"),
    );
  }

  return (
    <TaskDialog
      title={myself ? tx("Add yourself", "Добавить себя") : tx("Invite an employee", "Пригласить сотрудника")}
      action={myself ? tx("Add myself", "Добавить себя") : tx("Send invitation", "Отправить приглашение")}
      busy={busy} error={error} onSubmit={invite} onClose={onClose}
    >
      <label className={labelText}>Email<input data-first className={field} type="email" autoComplete="off" value={form.email} onChange={set("email")} required /></label>
      <p className="-mt-2 text-caption text-ink-soft">{myself
        ? tx("This is your own address: you become an employee at once, without an email.", "Это ваш собственный адрес: вы станете сотрудником сразу, без письма.")
        : tx("The person needs no account yet. The email names the company and the link, but not the salary. The link works for 7 days.", "Аккаунт заранее не нужен. В письме есть компания и ссылка, но нет зарплаты. Ссылка действует 7 дней.")}</p>
      <label className={labelText}>{tx("Full name (optional)", "Имя и фамилия (необязательно)")}<input className={field} maxLength={120} autoComplete="off" value={form.name} onChange={set("name")} /></label>
      <div className="grid items-end gap-4 sm:grid-cols-2">
        <label className={labelText}>{tx("Monthly salary, ₸", "Зарплата в месяц, ₸")}<input className={`${field} numbers`} inputMode="decimal" placeholder="350 000" value={form.salary} onChange={set("salary")} required /></label>
        <label className={labelText}>{tx("Start date", "Дата начала работы")}<input className={field} type="date" value={form.start} onChange={set("start")} required /></label>
        <DepartmentSelect label={tx("Department", "Отдел")} none={tx("No department", "Без отдела")} value={form.department} departments={departments} onChange={(id) => setForm({ ...form, department: id })} />
        <label className={labelText}>{tx("Number (optional)", "Табельный № (необязательно)")}<input className={field} maxLength={60} value={form.number} onChange={set("number")} /></label>
      </div>
      {!myself && (
        <label className={labelText}>{tx("Language of the email", "Язык письма")}
          <select className={field} value={language} onChange={(e) => setLanguage(e.target.value as "ru" | "en")}>
            <option value="ru">Русский</option>
            <option value="en">English</option>
          </select>
        </label>
      )}
    </TaskDialog>
  );
}

/** Sent and not accepted yet. An accepted invitation becomes a row of the team. */
export function InvitationList({ companyId, items, busy, run, load, onWithdraw }: Pick<Action, "busy" | "run"> & {
  companyId: string; items: CompanyInvitation[]; load: () => Promise<void>; onWithdraw: (id: string) => void;
}) {
  const tx = useText();
  const locale = useLocale();
  const [shown, setShown] = useState(PAGE);
  const waiting = items.filter((item) => item.status === "pending" && item.email_status === "queued").map((item) => item.id).join();
  const checks = useRef({ waiting: "", count: 0 });

  // An email usually leaves within a second or two. Look again a few times, then leave it to "Refresh".
  useEffect(() => {
    if (checks.current.waiting !== waiting) checks.current = { waiting, count: 0 };
    if (!waiting || checks.current.count >= 4) return;
    const timer = setTimeout(() => void load(), 1500 * ++checks.current.count);
    return () => clearTimeout(timer);
  }, [items, waiting, load]);

  if (!items.length) {
    return <EmptyNote>{tx("No open invitations. People who accepted are in the team.", "Открытых приглашений нет. Те, кто принял приглашение, уже в команде.")}</EmptyNote>;
  }
  return (
    <>
      <table className="ui-records">
        <thead><tr>
          <th scope="col">{tx("Person", "Кому")}</th><th scope="col">{tx("Terms", "Условия")}</th><th scope="col">{tx("Answer", "Ответ")}</th>
          <th scope="col"><span className="sr-only">{tx("Actions", "Действия")}</span></th>
        </tr></thead>
        <tbody>
          {items.slice(0, shown).map((item) => {
            const open = item.status === "pending";
            return (
              <tr key={item.id}>
                <td className="max-md:col-span-2">
                  <span className="block font-semibold [overflow-wrap:anywhere]">{item.display_name || item.email}</span>
                  {item.display_name && <span className="block text-caption text-ink-soft [overflow-wrap:anywhere]">{item.email}</span>}
                </td>
                <td className="max-md:col-span-2">
                  <span className="block font-medium numbers">{formatMinorAsTenge(item.monthly_salary_amount_minor, locale)}</span>
                  <span className="block text-caption text-ink-soft">{[item.department_name, tx(`from ${formatDay(item.start_date, locale)}`, `с ${formatDay(item.start_date, locale)}`)].filter(Boolean).join(", ")}</span>
                </td>
                <td className="max-md:col-span-2 max-md:mt-1">
                  <StatusBadge status={item.status} text={invitationStatusText(item.status, locale)} />
                  {open && <span className="mt-1 block text-caption text-ink-soft">{tx(`Valid until ${formatDeadline(item.expires_at, locale)}`, `Действует до ${formatDeadline(item.expires_at, locale)}`)}</span>}
                  {open && <span className={`block max-w-[17rem] text-caption ${notDelivered(item) ? "font-medium text-danger" : "text-ink-soft"}`}>{emailStatusText(item.email_status, locale)}</span>}
                </td>
                <td className="max-md:col-span-2 max-md:mt-2">
                  {/* A refusal is final. The company may still write a new invitation. */}
                  {(open || item.status === "expired") && (
                    <div className="flex flex-wrap gap-2 md:justify-end">
                      <button type="button" disabled={busy} className={smallButton} onClick={() => void run(
                        () => explained(api.company.resendInvitation(companyId, item.id)),
                        tx("A new invitation was created. The earlier link no longer works.", "Создано новое приглашение. Прежняя ссылка больше не действует."),
                      )}>{tx("Send again", "Отправить ещё раз")}</button>
                      <button type="button" disabled={busy} className={`${smallButton} text-danger`} onClick={() => onWithdraw(item.id)}>{tx("Withdraw", "Отозвать")}</button>
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <ShowMore left={items.length - shown} onClick={() => setShown(shown + PAGE)} />
    </>
  );
}

export function WithdrawDialog({ companyId, item, run, busy, error, onClose }: Pick<Action, "busy" | "error" | "run"> & { companyId: string; item: CompanyInvitation; onClose: () => void }) {
  const tx = useText();
  return (
    <TaskDialog
      danger busy={busy} error={error} onClose={onClose}
      title={tx("Withdraw this invitation?", "Отозвать это приглашение?")} action={tx("Yes, withdraw", "Да, отозвать")}
      onSubmit={() => void run(() => api.company.withdrawInvitation(companyId, item.id), tx("Invitation withdrawn.", "Приглашение отозвано."), onClose)}
    >
      <p className="font-semibold [overflow-wrap:anywhere]">{item.display_name || item.email}</p>
      <p className="text-ink-soft">{tx("The link in the email stops working.", "Ссылка из письма перестанет работать.")}</p>
    </TaskDialog>
  );
}
