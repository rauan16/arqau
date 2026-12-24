"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Building2, Pencil, Plus } from "lucide-react";
import { api, ApiError, type EmployerEmployee, type EmployerRead, type EwaPolicyRead, type WageAccessRequestRead } from "@/lib/api";
import { employmentStatusText, errorText, formatDay, requestStatusText, todayInput } from "@/lib/appText";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge, parseTenge } from "@/lib/money";
import { ErrorNote, field, labelText, PageHeader, panel, RefreshButton, Skeleton, smallButton, smallPrimary, Stat, StatusBadge, SuccessNote } from "./ui";

/** Resolves to null only on 404, so an outage is never read as "nothing there". */
async function orNull<T>(call: Promise<T>): Promise<T | null> {
  try {
    return await call;
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

/** Loads the caller's company, then whatever the page needs from it. */
function useCompany<T>(read: (company: EmployerRead) => Promise<T>) {
  const locale = useLocale();
  const [company, setCompany] = useState<EmployerRead | null>(null);
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const current = await orNull(api.employers.mine());
      const next = current ? await read(current) : null;
      setCompany(current);
      setData(next);
      setError("");
    } catch (e) {
      setError(errorText(e, locale));
    } finally {
      setLoading(false);
    }
  }, [read, locale]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  return { company, data, loading, error, load };
}

const readPolicy = (company: EmployerRead) => orNull(api.employers.getPolicy(company.id));
const readEmployees = (company: EmployerRead) => api.employees.list(company.id);
const readRequests = (company: EmployerRead) => api.employers.listRequests(company.id);
const readOverview = async (company: EmployerRead) => {
  const [employees, requests, policy] = await Promise.all([readEmployees(company), readRequests(company), readPolicy(company)]);
  return { employees, requests, policy };
};

function NoCompany() {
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

export function BusinessOverviewPage() {
  const tx = useText();
  const locale = useLocale();
  const { company, data, loading, error, load } = useCompany(readOverview);
  if (loading) return <Skeleton />;
  if (error) return <ErrorNote text={error} onRetry={() => void load()} />;
  if (!company || !data) return <NoCompany />;

  const { employees, requests, policy } = data;
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale);
  const pending = requests.filter((item) => item.status === "pending");
  const approved = requests.filter((item) => item.status === "approved");
  const total = (items: WageAccessRequestRead[]) => fmt(items.reduce((sum, item) => sum + item.amount_minor, 0));
  const active = employees.filter((item) => item.employment_status === "active").length;
  const invited = employees.filter((item) => item.employment_status === "invited").length;
  const steps = [
    !policy?.enabled && { href: "/business/settings", text: tx("Turn on early access and set its limits", "Включите досрочный доступ и задайте лимиты") },
    employees.length === 0 && { href: "/business/employees", text: tx("Invite your first employee", "Пригласите первого сотрудника") },
  ].filter((step) => !!step);

  return (
    <div className="space-y-5">
      <PageHeader title={company.display_name || company.legal_name} text={tx("Your team and its early-access requests.", "Ваша команда и её запросы на досрочную выплату.")}>
        <RefreshButton onClick={() => void load()} />
      </PageHeader>
      {steps.length > 0 && (
        <section className="rounded-[18px] border border-orange/30 bg-orange-soft p-5">
          <h2 className="text-[17px] font-extrabold">{tx("Finish the setup", "Завершите настройку")}</h2>
          <ul className="mt-3 space-y-2 text-[14px]">
            {steps.map((step) => <li key={step.href}><Link href={step.href} className="font-bold text-orange-dark underline">{step.text}</Link></li>)}
          </ul>
        </section>
      )}
      <section className="grid gap-3 sm:grid-cols-3">
        <Stat label={tx("Active employees", "Активные сотрудники")} value={String(active)} note={invited ? tx(`${invited} invited, no reply yet`, `Приглашены, ждём ответа: ${invited}`) : undefined} />
        <Stat label={tx("Waiting for your decision", "Ждут вашего решения")} value={String(pending.length)} note={total(pending)} />
        <Stat label={tx("Approved, to be paid by you", "Одобрены, вам нужно выплатить")} value={String(approved.length)} note={total(approved)} />
      </section>
      <section className={panel}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[18px] font-extrabold">{tx("Recent requests", "Последние запросы")}</h2>
          <Link href="/business/requests" className="text-[13px] font-bold text-orange-dark">{tx("Review all", "Все запросы")}</Link>
        </div>
        {requests.length === 0 && <p className="mt-3 text-[13px] text-ink-soft">{tx("No requests yet.", "Запросов пока нет.")}</p>}
        <ul className="mt-2 divide-y divide-ink/[0.07]">
          {requests.slice(0, 6).map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-[14px]">
              <span className="font-bold">{item.employee_name || tx("Employee", "Сотрудник")}</span>
              <span className="flex items-center gap-3">
                <StatusBadge status={item.status} text={requestStatusText(item.status, locale)} />
                <b className="numbers">{fmt(item.amount_minor)}</b>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export function BusinessEmployeesPage() {
  const tx = useText();
  const locale = useLocale();
  const { company, data: employees, loading, error: loadError, load } = useCompany(readEmployees);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [externalId, setExternalId] = useState("");
  const [salary, setSalary] = useState("");
  const [start, setStart] = useState(todayInput);
  const [editing, setEditing] = useState<{ id: string; salary: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const invalidSalary = tx("Enter a monthly salary greater than zero.", "Введите зарплату больше нуля.");

  async function run(action: () => Promise<unknown>, done: string, after: () => void) {
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await action();
      setMessage(done);
      after();
    } catch (e) {
      setError(errorText(e, locale));
    } finally {
      await load();
      setSaving(false);
    }
  }

  function invite(event: React.FormEvent) {
    event.preventDefault();
    const minor = parseTenge(salary);
    if (!company) return;
    if (minor === null) return setError(invalidSalary);
    void run(
      () => api.employers.onboardEmployee(company.id, {
        email: email.trim(),
        display_name: name.trim() || undefined,
        external_employee_id: externalId.trim() || undefined,
        monthly_salary_amount_minor: minor,
        currency: "KZT",
        pay_schedule: "monthly",
        start_date: start || undefined,
      }),
      tx("Invitation created. The employee will see it after signing in to ARQAU.", "Приглашение создано. Сотрудник увидит его, когда войдёт в ARQAU."),
      () => { setEmail(""); setName(""); setExternalId(""); setSalary(""); setStart(todayInput()); },
    );
  }

  function saveSalary(event: React.FormEvent) {
    event.preventDefault();
    if (!editing) return;
    const minor = parseTenge(editing.salary);
    if (minor === null) return setError(invalidSalary);
    void run(() => api.salary.updateAmount(editing.id, minor), tx("Salary updated.", "Зарплата обновлена."), () => setEditing(null));
  }

  if (loading) return <Skeleton />;
  if (!company) return loadError ? <ErrorNote text={loadError} onRetry={() => void load()} /> : <NoCompany />;
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader title={tx("Employees", "Сотрудники")} text={tx("Invite people who already have an ARQAU account. They join after they accept.", "Приглашайте тех, у кого уже есть аккаунт ARQAU. Сотрудник присоединится, когда примет приглашение.")}>
        <RefreshButton onClick={() => void load()} />
      </PageHeader>
      <ErrorNote text={loadError} onRetry={() => void load()} />
      <ErrorNote text={error} />
      <SuccessNote text={message} />
      <section className={panel}>
        <h2 className="text-[18px] font-extrabold">{tx("Invite an employee", "Пригласить сотрудника")}</h2>
        <form onSubmit={invite} className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className={labelText}>{tx("Email of their ARQAU account", "Email аккаунта ARQAU")}<input className={field} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
          <label className={labelText}>{tx("Full name", "Имя и фамилия")}<input className={field} value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label className={labelText}>{tx("Monthly salary, ₸", "Зарплата в месяц, ₸")}<input className={field} inputMode="decimal" placeholder="350 000" value={salary} onChange={(e) => setSalary(e.target.value)} required /></label>
          <label className={labelText}>{tx("Start date", "Дата начала работы")}<input className={field} type="date" value={start} onChange={(e) => setStart(e.target.value)} required /></label>
          <label className={labelText}>{tx("Employee number (optional)", "Табельный номер (необязательно)")}<input className={field} value={externalId} onChange={(e) => setExternalId(e.target.value)} /></label>
          <button className={`${smallPrimary} justify-center self-end py-3`} disabled={saving}><Plus size={15} />{saving ? tx("Saving…", "Сохраняю…") : tx("Invite", "Пригласить")}</button>
        </form>
      </section>
      {employees && (
        <section className={panel}>
          <h2 className="text-[18px] font-extrabold">{tx("Team", "Команда")} ({employees.length})</h2>
          {employees.length === 0 && <p className="mt-3 text-[13px] text-ink-soft">{tx("No employees yet.", "Сотрудников пока нет.")}</p>}
          <ul className="mt-2 divide-y divide-ink/[0.07]">
            {employees.map((item: EmployerEmployee) => (
              <li key={item.employment_id} className="py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[15px] font-bold">{item.display_name || tx("Employee", "Сотрудник")}</p>
                    <p className="mt-0.5 text-[12px] text-ink-soft">
                      {tx("Since", "С")} {formatDay(item.start_date, locale)}
                      {item.external_employee_id ? ` · № ${item.external_employee_id}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <StatusBadge status={item.employment_status} text={employmentStatusText(item.employment_status, locale)} />
                    <span className="text-[14px] font-bold numbers">{item.monthly_salary_amount_minor ? formatMinorAsTenge(item.monthly_salary_amount_minor, locale) : "—"}</span>
                    {item.salary_profile_id && (
                      <button type="button" className={smallButton} onClick={() => setEditing({ id: item.salary_profile_id!, salary: String((item.monthly_salary_amount_minor ?? 0) / 100) })}>
                        <Pencil size={13} /> {tx("Edit salary", "Изменить зарплату")}
                      </button>
                    )}
                  </div>
                </div>
                {editing && editing.id === item.salary_profile_id && (
                  <form onSubmit={saveSalary} className="mt-3 flex flex-wrap items-end gap-2">
                    <label className={`${labelText} min-w-[180px] flex-1`}>{tx("New monthly salary, ₸", "Новая зарплата в месяц, ₸")}
                      <input autoFocus className={field} inputMode="decimal" value={editing.salary} onChange={(e) => setEditing({ ...editing, salary: e.target.value })} />
                    </label>
                    <button type="submit" disabled={saving} className={smallPrimary}>{tx("Save", "Сохранить")}</button>
                    <button type="button" onClick={() => setEditing(null)} className={smallButton}>{tx("Cancel", "Отмена")}</button>
                    <p className="w-full text-[12px] text-ink-soft">{tx("The new salary applies to the whole current pay period.", "Новая зарплата применяется ко всему текущему периоду.")}</p>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export function BusinessRequestsPage() {
  const tx = useText();
  const locale = useLocale();
  const { company, data: requests, loading, error: loadError, load } = useCompany(readRequests);
  const [open, setOpen] = useState<{ id: string; action: "approve" | "reject" | "paid" } | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function confirm() {
    if (!company || !open) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (open.action === "approve") await api.employers.approveRequest(company.id, open.id);
      else if (open.action === "reject") await api.employers.rejectRequest(company.id, open.id, reason.trim() || undefined);
      else await api.employers.recordExternalPayout(company.id, open.id);
      setMessage({
        approve: tx("Request approved. Pay the employee, then mark it as paid.", "Запрос одобрен. Выплатите деньги сотруднику и отметьте выплату."),
        reject: tx("Request rejected.", "Запрос отклонён."),
        paid: tx("Marked as paid. ARQAU did not transfer any money.", "Отмечено как выплаченное. ARQAU деньги не переводил."),
      }[open.action]);
      setOpen(null);
    } catch (e) {
      setError(errorText(e, locale));
    } finally {
      await load();
      setBusy(false);
    }
  }

  if (loading) return <Skeleton />;
  if (!company) return loadError ? <ErrorNote text={loadError} onRetry={() => void load()} /> : <NoCompany />;
  const start = (id: string, action: "approve" | "reject" | "paid") => { setReason(""); setOpen({ id, action }); };
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader
        title={tx("Early-access requests", "Запросы на досрочную выплату")}
        text={tx("Approve or reject each request. ARQAU does not transfer money: you pay approved requests yourself, then mark them as paid.", "Одобрите или отклоните каждый запрос. ARQAU не переводит деньги: одобренные запросы вы выплачиваете сами и затем отмечаете.")}
      >
        <RefreshButton onClick={() => void load()} />
      </PageHeader>
      <ErrorNote text={loadError} onRetry={() => void load()} />
      <ErrorNote text={error} />
      <SuccessNote text={message} />
      {requests && (
        <section className={panel}>
          {requests.length === 0 && <p className="text-[13px] text-ink-soft">{tx("No requests yet.", "Запросов пока нет.")}</p>}
          <ul className="divide-y divide-ink/[0.07]">
            {requests.map((item) => (
              <li key={item.id} className="py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[15px] font-bold">{item.employee_name || tx("Employee", "Сотрудник")}</p>
                    <p className="mt-0.5 text-[12px] text-ink-soft">{formatDay(item.created_at, locale)}{item.rejection_reason ? ` · ${item.rejection_reason}` : ""}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <StatusBadge status={item.status} text={requestStatusText(item.status, locale)} />
                    <span className="text-[18px] font-extrabold numbers">{formatMinorAsTenge(item.amount_minor, locale)}</span>
                  </div>
                </div>
                {item.is_own_request && (item.status === "pending" || item.status === "approved") ? (
                  <p className="mt-2 text-[13px] text-ink-soft">{tx("This is your own request. Another administrator must handle it.", "Это ваш собственный запрос. Его должен обработать другой администратор.")}</p>
                ) : open?.id === item.id ? (
                  <div className="mt-3 rounded-xl bg-orange-soft p-4 text-[13px]">
                    <p className="font-bold">
                      {{
                        approve: tx("Approve this request?", "Одобрить этот запрос?"),
                        reject: tx("Reject this request?", "Отклонить этот запрос?"),
                        paid: tx("Have you already sent this money to the employee?", "Вы уже отправили эти деньги сотруднику?"),
                      }[open.action]}
                    </p>
                    {open.action === "reject" && (
                      <label className={`${labelText} mt-3`}>{tx("Reason, shown to the employee (optional)", "Причина, её увидит сотрудник (необязательно)")}
                        <input className={field} maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
                      </label>
                    )}
                    <div className="mt-3 flex gap-2">
                      <button type="button" disabled={busy} onClick={() => void confirm()} className={smallPrimary}>
                        {{ approve: tx("Yes, approve", "Да, одобрить"), reject: tx("Yes, reject", "Да, отклонить"), paid: tx("Yes, mark as paid", "Да, отметить") }[open.action]}
                      </button>
                      <button type="button" disabled={busy} onClick={() => setOpen(null)} className={smallButton}>{tx("Back", "Назад")}</button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 flex gap-2 empty:hidden">
                    {item.status === "pending" && <button type="button" onClick={() => start(item.id, "approve")} className={smallPrimary}>{tx("Approve", "Одобрить")}</button>}
                    {item.status === "pending" && <button type="button" onClick={() => start(item.id, "reject")} className={smallButton}>{tx("Reject", "Отклонить")}</button>}
                    {item.status === "approved" && <button type="button" onClick={() => start(item.id, "paid")} className={smallButton}>{tx("Mark as paid", "Отметить как выплаченный")}</button>}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export function BusinessSetupPage() {
  const tx = useText();
  const { company, data: policy, loading, error, load } = useCompany(readPolicy);
  if (loading) return <Skeleton />;
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHeader title={company ? tx("Company settings", "Настройки компании") : tx("Create your company", "Создайте компанию")} />
      <ErrorNote text={error} onRetry={() => void load()} />
      {!error && !company && <CompanyForm onCreated={load} />}
      {company && (
        <>
          <section className={panel}>
            <h2 className="text-[18px] font-extrabold">{tx("Company", "Компания")}</h2>
            <dl className="mt-3 divide-y divide-ink/[0.07] text-[14px]">
              {[
                [tx("Legal name", "Юридическое название"), company.legal_name],
                [tx("Display name", "Короткое название"), company.display_name],
                [tx("Registration number", "БИН"), company.registration_number],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3 py-2.5"><dt className="text-ink-soft">{label}</dt><dd className="font-semibold">{value || "—"}</dd></div>
              ))}
            </dl>
          </section>
          {!error && <PolicyForm company={company} policy={policy} />}
        </>
      )}
    </div>
  );
}

function CompanyForm({ onCreated }: { onCreated: () => Promise<void> }) {
  const tx = useText();
  const locale = useLocale();
  const [legalName, setLegalName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [number, setNumber] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function create(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api.employers.create({ legal_name: legalName.trim(), display_name: displayName.trim() || undefined, registration_number: number.trim() || undefined, country: "KZ" });
      await onCreated();
    } catch (e) {
      setError(errorText(e, locale));
      setSaving(false);
    }
  }

  return (
    <section className={panel}>
      <p className="text-[14px] leading-relaxed text-ink-soft">{tx("You become its administrator. Next you set the early-access limits and invite employees.", "Вы станете её администратором. Затем задайте лимиты досрочного доступа и пригласите сотрудников.")}</p>
      <form onSubmit={create} className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className={labelText}>{tx("Legal name", "Юридическое название")}<input className={field} placeholder={tx("Example LLP", "ТОО «Пример»")} value={legalName} onChange={(e) => setLegalName(e.target.value)} required /></label>
        <label className={labelText}>{tx("Display name (optional)", "Короткое название (необязательно)")}<input className={field} value={displayName} onChange={(e) => setDisplayName(e.target.value)} /></label>
        <label className={labelText}>{tx("Registration number (optional)", "БИН (необязательно)")}<input className={field} value={number} onChange={(e) => setNumber(e.target.value)} /></label>
        <button className={`${smallPrimary} justify-center self-end py-3`} disabled={saving || !legalName.trim()}>{saving ? tx("Creating…", "Создаю…") : tx("Create company", "Создать компанию")}</button>
      </form>
      <div className="mt-3"><ErrorNote text={error} /></div>
    </section>
  );
}

function PolicyForm({ company, policy }: { company: EmployerRead; policy: EwaPolicyRead | null }) {
  const tx = useText();
  const locale = useLocale();
  // An empty field means "no limit"; a saved zero stays zero.
  const text = (value: number | null | undefined, fallback: string, scale = 1) =>
    policy ? (value == null ? "" : String(value / scale)) : fallback;
  const [enabled, setEnabled] = useState(policy?.enabled ?? false);
  const [values, setValues] = useState({
    percent: text(policy?.max_access_percentage, "50"),
    requests: text(policy?.max_withdrawals_per_period, "2"),
    tenure: text(policy?.minimum_tenure_days, "7"),
    remaining: text(policy?.minimum_remaining_salary_minor, "0", 100),
    minimum: text(policy?.minimum_withdrawal_minor, "5000", 100),
    maximum: text(policy?.maximum_withdrawal_minor, "100000", 100),
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setMessage("");
    // undefined marks an unreadable value, null an empty one.
    const whole = (value: string) => (value.trim() === "" ? null : /^\d{1,6}$/.test(value.trim()) ? Number(value) : undefined);
    const money = (value: string) => (value.trim() === "" ? null : /^0+$/.test(value.trim()) ? 0 : (parseTenge(value) ?? undefined));
    const percent = whole(values.percent);
    const requests = whole(values.requests);
    const tenure = whole(values.tenure);
    const remaining = money(values.remaining);
    const minimum = money(values.minimum);
    const maximum = money(values.maximum);
    if (percent == null || percent > 100) return setError(tx("Set the share of earned wages between 0 and 100%.", "Укажите долю заработка от 0 до 100%."));
    if ([requests, tenure, remaining, minimum, maximum].includes(undefined)) return setError(tx("Use whole numbers or amounts, or leave a field empty.", "Введите числа или оставьте поле пустым."));
    if (maximum != null && minimum != null && maximum < minimum) return setError(tx("The largest request must not be below the smallest.", "Максимальный запрос не может быть меньше минимального."));
    setSaving(true);
    setError("");
    try {
      await api.employers.savePolicy(company.id, {
        enabled,
        max_access_percentage: percent,
        max_withdrawals_per_period: requests,
        minimum_tenure_days: tenure,
        minimum_remaining_salary_minor: remaining,
        minimum_withdrawal_minor: minimum,
        maximum_withdrawal_minor: maximum,
      });
      setMessage(enabled ? tx("Saved. Early access is on.", "Сохранено. Досрочный доступ включён.") : tx("Saved. Early access is off.", "Сохранено. Досрочный доступ выключен."));
    } catch (e) {
      setError(errorText(e, locale));
    } finally {
      setSaving(false);
    }
  }

  const input = (key: keyof typeof values, label: string) => (
    <label className={labelText}>{label}
      <input className={field} inputMode="decimal" value={values[key]} onChange={(e) => setValues({ ...values, [key]: e.target.value })} />
    </label>
  );
  return (
    <section className={panel}>
      <h2 className="text-[18px] font-extrabold">{tx("Early-access rules", "Правила досрочного доступа")}</h2>
      <p className="mt-1 text-[13px] text-ink-soft">{tx("They apply to every employee. Leave a field empty for no limit.", "Действуют для всех сотрудников. Пустое поле означает «без ограничения».")}</p>
      <form onSubmit={save} className="mt-4 space-y-4">
        <label className="flex items-center gap-3 rounded-xl bg-cream p-3 text-[14px] font-semibold">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          {tx("Employees can request early access", "Сотрудники могут запрашивать досрочную выплату")}
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          {input("percent", tx("Share of earned wages, %", "Доля от заработанного, %"))}
          {input("requests", tx("Requests per pay period", "Запросов за период"))}
          {input("minimum", tx("Smallest request, ₸", "Минимальный запрос, ₸"))}
          {input("maximum", tx("Largest request, ₸", "Максимальный запрос, ₸"))}
          {input("tenure", tx("Days worked before the first request", "Дней работы до первого запроса"))}
          {input("remaining", tx("Earned wages to keep until payday, ₸", "Оставить до дня зарплаты, ₸"))}
        </div>
        <button className={`${smallPrimary} py-3`} disabled={saving}>{saving ? tx("Saving…", "Сохраняю…") : tx("Save rules", "Сохранить правила")}</button>
      </form>
      <div className="mt-3 space-y-3">
        <ErrorNote text={error} />
        <SuccessNote text={message} />
      </div>
    </section>
  );
}
