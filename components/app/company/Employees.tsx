"use client";

import { useEffect, useRef, useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { api, ApiError, type CompanyDepartment, type CompanyInvitation, type CompanyMembership, type EmployerEmployee } from "@/lib/api";
import { amountError, emailStatusText, employmentStatusText, formatDay, formatDeadline, invitationStatusText, roleText, todayInput } from "@/lib/appText";
import { useAuth } from "@/lib/auth-context";
import { useCompany } from "@/lib/company-context";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge, parseTenge } from "@/lib/money";
import { EmptyNote, ErrorNote, field, labelText, PageHeader, panel, RefreshButton, smallButton, smallPrimary, StatusBadge, SuccessNote } from "../ui";
import { Confirm, DepartmentSelect, PAGE, ShowMore, useAction, useCompanyGate } from "./shared";

const read = async ({ employer, permissions }: CompanyMembership) => {
  const [employees, departments, invitations] = await Promise.all([
    api.employees.list(employer.id),
    api.company.departments(employer.id),
    permissions.includes("employees.manage") ? api.company.invitations(employer.id) : [],
  ]);
  return { employees, departments, invitations };
};

const NONE: CompanyInvitation[] = [];

type Run = ReturnType<typeof useAction>["run"];
type Panel = { id: string; kind: "salary" | "details" | "end" | "withdraw" } | null;

export function CompanyEmployeesPage() {
  const tx = useText();
  const locale = useLocale();
  const { membership, company, can, data, loading, error: loadError, load } = useCompany(read);
  const { busy, error, setError, message, run } = useAction(load);
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("");
  const [status, setStatus] = useState("current");
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState<Panel>(null);

  const gate = useCompanyGate({ loading, error: loadError, company, onRetry: () => void load() });
  if (gate || !company || !membership) return gate;
  const employees = data?.employees ?? [];
  const departments = data?.departments ?? [];
  const wanted = query.trim().toLowerCase();
  const found = employees.filter((item) =>
    (status === "all" || (status === "current" ? item.employment_status !== "ended" : item.employment_status === status)) &&
    (!department || (department === "none" ? !item.department_id : item.department_id === department)) &&
    (!wanted || `${item.display_name ?? ""} ${item.external_employee_id ?? ""}`.toLowerCase().includes(wanted)));

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader title={tx("Employees", "Сотрудники")} text={can("employees.manage")
        ? tx("Invite people by email. They join after they accept.", "Приглашайте по email. Сотрудник присоединится, когда примет приглашение.")
        : tx("Salaries are visible to company owners only.", "Зарплаты видят только владельцы компании.")}>
        <RefreshButton onClick={() => void load()} />
      </PageHeader>
      <ErrorNote text={loadError} onRetry={() => void load()} />
      <ErrorNote text={error} />
      <SuccessNote text={message} />
      {can("employees.manage") && <InviteForm companyId={company.id} departments={departments} busy={busy} run={run} setError={setError} />}
      <InvitationList companyId={company.id} items={data?.invitations ?? NONE} busy={busy} run={run} load={load} />
      {data && (
        <section className={panel}>
          <h2 className="text-[18px] font-extrabold">{tx("Team", "Команда")} ({found.length})</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <label className={labelText}>{tx("Name or number", "Имя или номер")}<input className={field} type="search" value={query} onChange={(e) => { setQuery(e.target.value); setShown(PAGE); }} /></label>
            {!membership.department_id && (
              <label className={labelText}>{tx("Department", "Отдел")}
                <select className={field} value={department} onChange={(e) => { setDepartment(e.target.value); setShown(PAGE); }}>
                  <option value="">{tx("All", "Все")}</option>
                  {departments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  <option value="none">{tx("No department", "Без отдела")}</option>
                </select>
              </label>
            )}
            <label className={labelText}>{tx("Status", "Статус")}
              <select className={field} value={status} onChange={(e) => { setStatus(e.target.value); setShown(PAGE); }}>
                <option value="current">{tx("Working or invited", "Работают или приглашены")}</option>
                <option value="active">{employmentStatusText("active", locale)}</option>
                <option value="invited">{employmentStatusText("invited", locale)}</option>
                <option value="ended">{employmentStatusText("ended", locale)}</option>
                <option value="all">{tx("All", "Все")}</option>
              </select>
            </label>
          </div>
          {found.length === 0 && <EmptyNote>{employees.length ? tx("Nobody matches these filters.", "По этим условиям никого нет.") : tx("No employees yet.", "Сотрудников пока нет.")}</EmptyNote>}
          <ul className="mt-2 divide-y divide-ink/[0.07]">
            {found.slice(0, shown).map((item) => {
              const working = item.employment_status !== "ended";
              const button = (kind: NonNullable<Panel>["kind"], text: string) => (
                <button type="button" className={smallButton} onClick={() => { setError(""); setOpen({ id: item.employment_id, kind }); }}>
                  {kind === "salary" || kind === "details" ? <Pencil size={13} /> : null}{text}
                </button>
              );
              const close = () => setOpen(null);
              const kind = open?.id === item.employment_id ? open.kind : null;
              return (
                <li key={item.employment_id} className="py-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="break-words text-[15px] font-bold">{item.display_name || tx("Employee", "Сотрудник")}{item.is_you ? ` (${tx("you", "вы")})` : ""}</p>
                      <p className="mt-0.5 text-[12px] text-ink-soft">
                        {[
                          item.department_name,
                          item.end_date ? `${formatDay(item.start_date, locale)} – ${formatDay(item.end_date, locale)}` : `${tx("Since", "С")} ${formatDay(item.start_date, locale)}`,
                          item.external_employee_id && `№ ${item.external_employee_id}`,
                          item.company_role && roleText(item.company_role, null, locale).split(",")[0],
                        ].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <StatusBadge status={item.employment_status} text={employmentStatusText(item.employment_status, locale)} />
                      {can("salary.view") && <span className="text-[14px] font-bold numbers">{item.monthly_salary_amount_minor ? formatMinorAsTenge(item.monthly_salary_amount_minor, locale) : "—"}</span>}
                    </div>
                  </div>
                  {working && !kind && (
                    <div className="mt-3 flex flex-wrap gap-2 empty:hidden">
                      {can("employees.edit") && button("details", tx("Edit details", "Изменить данные"))}
                      {can("salary.edit") && item.salary_profile_id && !item.is_you && button("salary", tx("Edit salary", "Изменить зарплату"))}
                      {can("employees.manage") && (item.employment_status === "invited"
                        ? button("withdraw", tx("Withdraw invitation", "Отозвать приглашение"))
                        : button("end", tx("End employment", "Завершить работу")))}
                    </div>
                  )}
                  {working && !kind && item.is_you && can("salary.edit") && (
                    <p className="mt-2 text-[12px] text-ink-soft">{tx("Only another owner can change your salary.", "Вашу зарплату может изменить только другой владелец.")}</p>
                  )}
                  {kind === "salary" && <SalaryForm item={item} busy={busy} run={run} setError={setError} close={close} />}
                  {kind === "details" && <DetailsForm item={item} departments={can("employees.manage") ? departments : null} busy={busy} run={run} close={close} />}
                  {kind === "end" && <EndForm item={item} busy={busy} run={run} close={close} />}
                  {kind === "withdraw" && (
                    <Confirm
                      title={tx("Withdraw this invitation?", "Отозвать это приглашение?")}
                      action={tx("Yes, withdraw", "Да, отозвать")} busy={busy} danger onCancel={close}
                      onConfirm={() => void run(() => api.employments.withdraw(item.employment_id), tx("Invitation withdrawn.", "Приглашение отозвано."), close)}
                    />
                  )}
                </li>
              );
            })}
          </ul>
          <ShowMore left={found.length - shown} onClick={() => setShown(shown + PAGE)} />
        </section>
      )}
    </div>
  );
}

function InviteForm({ companyId, departments, busy, run, setError }: {
  companyId: string; departments: CompanyDepartment[]; busy: boolean; run: Run; setError: (text: string) => void;
}) {
  const tx = useText();
  const locale = useLocale();
  const { user } = useAuth();
  const empty = () => ({ email: "", name: "", number: "", salary: "", department: "", start: todayInput() });
  const [form, setForm] = useState(empty);
  const [chosen, setLanguage] = useState<"ru" | "en" | "">("");
  const language = chosen || locale;
  const myself = form.email.trim().toLowerCase() === user?.email.toLowerCase();
  const set = (key: keyof ReturnType<typeof empty>) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value });

  function invite(event: React.FormEvent) {
    event.preventDefault();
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
        : tx("Invitation created. Its email is shown in the list below.", "Приглашение создано. Состояние письма показано в списке ниже."),
      () => setForm(empty()),
    );
  }

  return (
    <section className={panel}>
      <h2 className="text-[18px] font-extrabold">{tx("Invite an employee", "Пригласить сотрудника")}</h2>
      <form onSubmit={invite} className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className={labelText}>{tx("Email", "Email")}<input className={field} type="email" value={form.email} onChange={set("email")} required /></label>
        <label className={labelText}>{tx("Full name", "Имя и фамилия")}<input className={field} maxLength={120} value={form.name} onChange={set("name")} /></label>
        <label className={labelText}>{tx("Monthly salary, ₸", "Зарплата в месяц, ₸")}<input className={field} inputMode="decimal" placeholder="350 000" value={form.salary} onChange={set("salary")} required /></label>
        <label className={labelText}>{tx("Start date", "Дата начала работы")}<input className={field} type="date" value={form.start} onChange={set("start")} required /></label>
        <DepartmentSelect label={tx("Department (optional)", "Отдел (необязательно)")} none={tx("No department", "Без отдела")} value={form.department} departments={departments} onChange={(id) => setForm({ ...form, department: id })} />
        <label className={labelText}>{tx("Employee number (optional)", "Табельный номер (необязательно)")}<input className={field} maxLength={60} value={form.number} onChange={set("number")} /></label>
        {!myself && (
          <label className={labelText}>{tx("Language of the email", "Язык письма")}
            <select className={field} value={language} onChange={(e) => setLanguage(e.target.value as "ru" | "en")}>
              <option value="ru">Русский</option>
              <option value="en">English</option>
            </select>
          </label>
        )}
        <p className="self-center text-[12px] leading-relaxed text-ink-soft sm:col-span-2">{myself
          ? tx("This is your own address: you become an employee at once, without an email.", "Это ваш собственный адрес: вы станете сотрудником сразу, без письма.")
          : tx("The person needs no account yet. The email names the company and the link, but not the salary. The link works for 7 days.", "Аккаунт заранее не нужен. В письме есть компания и ссылка, но нет зарплаты. Ссылка действует 7 дней.")}</p>
        <button className={`${smallPrimary} justify-center py-3 sm:col-start-2`} disabled={busy}><Plus size={15} />{busy ? tx("Saving…", "Сохраняю…") : myself ? tx("Add myself", "Добавить себя") : tx("Send invitation", "Отправить приглашение")}</button>
      </form>
    </section>
  );
}

/** Sent and not accepted yet. An accepted invitation becomes a row of the team. */
function InvitationList({ companyId, items, busy, run, load }: {
  companyId: string; items: CompanyInvitation[]; busy: boolean; run: Run; load: () => Promise<void>;
}) {
  const tx = useText();
  const locale = useLocale();
  const [shown, setShown] = useState(PAGE);
  const [asking, setAsking] = useState("");
  const waiting = items.filter((item) => item.status === "pending" && item.email_status === "queued").map((item) => item.id).join();
  const checks = useRef({ waiting: "", count: 0 });

  // An email usually leaves within a second or two. Look again a few times, then leave it to "Refresh".
  useEffect(() => {
    if (checks.current.waiting !== waiting) checks.current = { waiting, count: 0 };
    if (!waiting || checks.current.count >= 4) return;
    const timer = setTimeout(() => void load(), 1500 * ++checks.current.count);
    return () => clearTimeout(timer);
  }, [items, waiting, load]);

  if (!items.length) return null;
  return (
    <section className={panel}>
      <h2 className="text-[18px] font-extrabold">{tx("Invitations", "Приглашения")} ({items.length})</h2>
      <ul className="mt-2 divide-y divide-ink/[0.07]">
        {items.slice(0, shown).map((item) => {
          const open = item.status === "pending";
          // A refusal is final. The company may still write a new invitation above.
          const waitingOrExpired = open || item.status === "expired";
          return (
            <li key={item.id} className="py-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="break-words text-[15px] font-bold">{item.display_name || item.email}</p>
                  <p className="mt-0.5 break-words text-[12px] text-ink-soft">
                    {[
                      item.display_name && item.email,
                      item.department_name,
                      formatMinorAsTenge(item.monthly_salary_amount_minor, locale),
                      open && tx(`valid until ${formatDeadline(item.expires_at, locale)}`, `действует до ${formatDeadline(item.expires_at, locale)}`),
                    ].filter(Boolean).join(" · ")}
                  </p>
                  {open && <p className={`mt-1 text-[12px] ${item.email_status === "failed" || item.email_status === "not_sent" ? "text-red-700" : "text-ink-soft"}`}>{emailStatusText(item.email_status, locale)}</p>}
                </div>
                <StatusBadge status={item.status} text={invitationStatusText(item.status, locale)} />
              </div>
              {asking === item.id ? (
                <Confirm
                  title={tx("Withdraw this invitation?", "Отозвать это приглашение?")} text={tx("The link in the email stops working.", "Ссылка из письма перестанет работать.")}
                  action={tx("Yes, withdraw", "Да, отозвать")} busy={busy} danger onCancel={() => setAsking("")}
                  onConfirm={() => void run(() => api.company.withdrawInvitation(companyId, item.id), tx("Invitation withdrawn.", "Приглашение отозвано."), () => setAsking(""))}
                />
              ) : waitingOrExpired && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" disabled={busy} className={smallButton} onClick={() => void run(
                    () => explained(api.company.resendInvitation(companyId, item.id)),
                    tx("A new invitation was created. The earlier link no longer works.", "Создано новое приглашение. Прежняя ссылка больше не действует."),
                  )}>{tx("Send again", "Отправить ещё раз")}</button>
                  <button type="button" disabled={busy} className={smallButton} onClick={() => setAsking(item.id)}>{tx("Withdraw", "Отозвать")}</button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <ShowMore left={items.length - shown} onClick={() => setShown(shown + PAGE)} />
    </section>
  );
}

/** The usual text for "too many" asks to wait a minute, but this limit is per hour and per day. */
async function explained<T>(call: Promise<T>): Promise<T> {
  try {
    return await call;
  } catch (e) {
    throw e instanceof ApiError && e.status === 429 ? new ApiError("Too many invitations. Try again later.", 409) : e;
  }
}

interface RowForm { item: EmployerEmployee; busy: boolean; run: Run; close: () => void }

function SalaryForm({ item, busy, run, setError, close }: RowForm & { setError: (text: string) => void }) {
  const tx = useText();
  const locale = useLocale();
  const [salary, setSalary] = useState(String((item.monthly_salary_amount_minor ?? 0) / 100));
  function save(event: React.FormEvent) {
    event.preventDefault();
    const minor = parseTenge(salary);
    if (minor === null) return setError(amountError(salary, locale));
    void run(() => api.salary.updateAmount(item.salary_profile_id!, minor), tx("Salary updated.", "Зарплата обновлена."), close);
  }
  return (
    <form onSubmit={save} className="mt-3 flex flex-wrap items-end gap-2">
      <label className={`${labelText} min-w-[180px] flex-1`}>{tx("New monthly salary, ₸", "Новая зарплата в месяц, ₸")}
        <input autoFocus className={field} inputMode="decimal" value={salary} onChange={(e) => setSalary(e.target.value)} />
      </label>
      <button type="submit" disabled={busy} className={smallPrimary}>{tx("Save", "Сохранить")}</button>
      <button type="button" onClick={close} className={smallButton}>{tx("Cancel", "Отмена")}</button>
      <p className="w-full text-[12px] text-ink-soft">{tx("The new salary applies to the whole current pay period.", "Новая зарплата применяется ко всему текущему периоду.")}</p>
    </form>
  );
}

/** `departments` is null for managers: moving people is the owner's decision. */
function DetailsForm({ item, departments, busy, run, close }: RowForm & { departments: CompanyDepartment[] | null }) {
  const tx = useText();
  const [name, setName] = useState(item.display_name ?? "");
  const [number, setNumber] = useState(item.external_employee_id ?? "");
  const [department, setDepartment] = useState(item.department_id ?? "");
  function save(event: React.FormEvent) {
    event.preventDefault();
    void run(
      () => api.employments.edit(item.employment_id, {
        // The field may show the invited email: only a name someone typed is saved.
        ...(name.trim() !== (item.display_name ?? "") && { display_name: name.trim() }), external_employee_id: number.trim(), ...(departments && { department_id: department || null }),
      }),
      tx("Employee details saved.", "Данные сотрудника сохранены."), close,
    );
  }
  return (
    <form onSubmit={save} className="mt-3 grid gap-3 sm:grid-cols-3">
      <label className={labelText}>{tx("Full name", "Имя и фамилия")}<input autoFocus className={field} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className={labelText}>{tx("Employee number", "Табельный номер")}<input className={field} maxLength={60} value={number} onChange={(e) => setNumber(e.target.value)} /></label>
      {departments && <DepartmentSelect label={tx("Department", "Отдел")} none={tx("No department", "Без отдела")} value={department} departments={departments} onChange={setDepartment} />}
      <div className="flex gap-2 sm:col-span-3">
        <button type="submit" disabled={busy} className={smallPrimary}>{tx("Save", "Сохранить")}</button>
        <button type="button" onClick={close} className={smallButton}>{tx("Cancel", "Отмена")}</button>
      </div>
    </form>
  );
}

function EndForm({ item, busy, run, close }: RowForm) {
  const tx = useText();
  const locale = useLocale();
  const [day, setDay] = useState(todayInput);
  const [keep, setKeep] = useState(false);
  return (
    <Confirm
      title={tx(`End employment of ${item.display_name}?`, `Завершить работу: ${item.display_name}?`)}
      text={tx(
        "It takes effect now and cannot be undone. Requests waiting for a decision are cancelled. Approved requests still have to be paid. All records are kept.",
        "Вступает в силу сразу, отменить нельзя. Запросы, ожидающие решения, будут отменены. Одобренные всё равно нужно выплатить. Все записи сохранятся.",
      )}
      action={tx("End employment", "Завершить работу")} busy={busy} danger onCancel={close}
      onConfirm={() => void run(
        () => api.employments.end(item.employment_id, { last_day: day, keep_owner_access: keep }),
        (result) => [
          tx("Employment ended.", "Работа завершена."),
          result.cancelled_requests && tx(`Requests cancelled: ${result.cancelled_requests}.`, `Отменено запросов: ${result.cancelled_requests}.`),
          result.unpaid_requests && tx(`Still to be paid: ${formatMinorAsTenge(result.unpaid_amount_minor, locale)}.`, `Осталось выплатить: ${formatMinorAsTenge(result.unpaid_amount_minor, locale)}.`),
          result.access_removed && tx("Company access removed.", "Доступ к компании закрыт."),
        ].filter(Boolean).join(" "),
        close,
      )}
    >
      <label className={`${labelText} mt-3 max-w-[220px]`}>{tx("Last working day", "Последний рабочий день")}
        <input className={field} type="date" max={todayInput()} value={day} onChange={(e) => setDay(e.target.value)} required />
      </label>
      {item.company_role === "owner" ? (
        <label className="mt-3 flex items-start gap-2">
          <input type="checkbox" className="mt-0.5" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
          {tx("Stay an owner of the company in ARQAU", "Оставить владельцем компании в ARQAU")}
        </label>
      ) : item.company_role && (
        <p className="mt-3">{tx("Their manager access will be removed.", "Доступ менеджера будет закрыт.")}</p>
      )}
    </Confirm>
  );
}
