"use client";

import { Banknote, Clock, Users } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, type CompanyMembership, type CompanyOverview, type RequestTotals, type WageAccessRequestRead } from "@/lib/api";
import { employmentStatusText, errorText, formatDeadline, requestStatusText, roleText, todayInKazakhstan } from "@/lib/appText";
import { useCompany } from "@/lib/company-context";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import { capitalized, monthLabel } from "@/lib/month";
import { Heading } from "../dashboard/Lists";
import { usePersonLabel } from "../samplePeople";
import { IconTile, PartsBar, type Tone } from "../tones";
import { EmptyNote, ErrorNote, field, labelText, PageHeader, panel, RefreshButton, StatusBadge } from "../ui";
import { companyName, orNull, useCompanyGate } from "./shared";

const OPEN = 5;

/** This month in Kazakhstan and the eleven before it, as YYYY-MM. */
function lastMonths(): string[] {
  const [year, month] = todayInKazakhstan().split("-").map(Number);
  return Array.from({ length: 12 }, (_, back) => new Date(Date.UTC(year, month - 1 - back, 1)).toISOString().slice(0, 7));
}

const read = async ({ employer, permissions }: CompanyMembership) => {
  const [overview, policy, requests] = await Promise.all([
    api.company.overview(employer.id, ""),
    permissions.includes("company.edit") ? orNull(api.employers.getPolicy(employer.id)) : null,
    api.employers.listRequests(employer.id),
  ]);
  return { overview, policy, requests };
};

export function CompanyOverviewPage() {
  const tx = useText();
  const locale = useLocale();
  const { membership, data, can, loading, error, load } = useCompany(read);
  const gate = useCompanyGate({ loading, error, company: membership, onRetry: () => void load() });
  if (gate || !membership) return gate;
  if (!data) return <ErrorNote text={error} onRetry={() => void load()} />;

  const { overview, policy, requests } = data;
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale);
  const steps = [
    can("company.edit") && !policy?.enabled && { href: "/business/settings", text: tx("Turn on early access and set its limits", "Включите досрочный доступ и задайте лимиты") },
    can("employees.manage") && !overview.active_employees && !overview.invited_employees && { href: "/business/employees", text: tx("Invite your first employee", "Пригласите первого сотрудника") },
  ].filter((step) => !!step);

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader title={companyName(membership)} text={`${roleText(membership.role, membership.department_name, locale)}. ${membership.department_id
        ? tx("You see your department only.", "Вы видите только свой отдел.")
        : tx("The whole team and its early-access requests.", "Вся команда и её запросы на досрочную выплату.")}`}>
        <RefreshButton onClick={() => void load()} />
      </PageHeader>
      <ErrorNote text={error} onRetry={() => void load()} />
      {steps.length > 0 && (
        <section className="rounded-panel border border-border-strong bg-orange-soft p-5">
          <h2 className="text-title font-bold">{tx("Finish the setup", "Завершите настройку")}</h2>
          <ul className="mt-1 text-body">
            {steps.map((step) => <li key={step.href}><Link href={step.href} className="inline-flex min-h-11 items-center font-semibold text-orange-dark underline">{step.text}</Link></li>)}
          </ul>
        </section>
      )}

      <section aria-label={tx("Now", "Сейчас")} className="ui-panel overflow-hidden !p-0">
        <ul className="divide-y divide-border sm:grid sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <Now href="/business/requests" label={tx("To decide", "Ждут решения")} value={overview.pending.count} note={fmt(overview.pending.amount_minor)} icon={Clock} tone="orange" waiting />
          <Now href="/business/requests" label={tx("Approved, to pay", "Одобрены, к выплате")} value={overview.approved_unpaid.count} note={overview.approved_unpaid.count
            ? `${fmt(overview.approved_unpaid.amount_minor)}, ${can("requests.pay") ? tx("you pay it yourself", "выплачиваете вы") : tx("the owner pays it", "выплачивает владелец")}` : fmt(0)} icon={Banknote} tone="blue" />
          <Now href="/business/employees" label={tx("Active employees", "Активные сотрудники")} value={overview.active_employees} note={overview.invited_employees
            ? tx(`${overview.invited_employees} invited, no reply yet`, `Приглашены, ждём ответа: ${overview.invited_employees}`) : ""} icon={Users} tone="teal" />
        </ul>
      </section>

      <OpenRequests requests={requests} scoped={!!membership.department_id} />
      <MonthSection key={membership.employer.id} employerId={membership.employer.id} current={overview} scoped={!!membership.department_id} departmentsLink={can("departments.edit")} />
    </div>
  );
}

function Now({ href, label, value, note, icon, tone, waiting = false }: { href: string; label: string; value: number; note: string; icon: typeof Users; tone: Tone; waiting?: boolean }) {
  // The one coloured cell: somebody waits for a decision.
  const urgent = waiting && value > 0;
  return (
    <li>
      <Link href={href} className={`flex h-full items-center gap-x-4 px-5 py-4 sm:items-start sm:p-6 ${urgent ? "bg-orange hover:bg-orange-2" : "hover:bg-cream"}`}>
        <IconTile icon={icon} tone={tone} />
        <span className="flex min-w-0 flex-1 items-center justify-between gap-x-4 sm:block">
          <span className="min-w-0">
            <span className={`block text-label font-medium ${urgent ? "" : "text-ink-soft"}`}>{label}</span>
            <span className={`block text-label numbers sm:hidden ${urgent ? "" : "text-ink-soft"}`}>{note}</span>
          </span>
          <span className="block text-figure font-bold numbers sm:mt-1 sm:text-page">{value}</span>
          <span className={`hidden text-label numbers sm:mt-1 sm:block ${urgent ? "" : "text-ink-soft"}`}>{note}</span>
        </span>
      </Link>
    </li>
  );
}

/** Work that is left: decisions first, the longest wait on top, then what is approved but not paid. */
function OpenRequests({ requests, scoped }: { requests: WageAccessRequestRead[]; scoped: boolean }) {
  const tx = useText();
  const locale = useLocale();
  const personLabel = usePersonLabel();
  const waiting = (status: string) => requests.filter((item) => item.status === status).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const open = [...waiting("pending"), ...waiting("approved")];
  return (
    <section className={panel}>
      <Heading title={tx("Open requests", "Открытые запросы")} link={tx("All requests", "Все запросы")} href="/business/requests" />
      {open.length === 0 ? (
        <EmptyNote>{requests.length ? tx("Nothing is waiting: every request is closed.", "Ничего не ждёт: все запросы завершены.") : tx("No requests yet.", "Запросов пока нет.")}</EmptyNote>
      ) : (
        <table className="ui-records mt-2">
          <thead><tr>
            <th scope="col">{tx("Employee", "Сотрудник")}</th>
            {!scoped && <th scope="col">{tx("Department", "Отдел")}</th>}
            <th scope="col">{tx("Requested", "Дата запроса")}</th><th scope="col">{tx("Status", "Статус")}</th>
            <th scope="col"><span className="block text-right">{tx("Amount", "Сумма")}</span></th>
          </tr></thead>
          <tbody>
            {open.slice(0, OPEN).map((item) => (
              <tr key={item.id}>
                <td className="[overflow-wrap:anywhere]">
                  <span className="font-semibold">{personLabel(item.employee_name) || tx("Employee", "Сотрудник")}</span>
                  {(item.is_own_request || item.employment_status === "ended") && <span className="block text-caption text-ink-soft">{item.is_own_request
                    ? tx("Your own request, somebody else decides", "Ваш запрос, решает другой администратор") : employmentStatusText("ended", locale)}</span>}
                </td>
                {!scoped && <td className={`max-md:hidden ${item.department_name ? "" : "text-ink-soft"}`}>{item.department_name || "—"}</td>}
                <td className="text-ink-soft numbers max-md:col-start-1 max-md:text-caption md:whitespace-nowrap">{!scoped && item.department_name && <span className="md:hidden">{item.department_name}, </span>}{formatDeadline(item.created_at, locale)}</td>
                <td className="max-md:col-span-2"><StatusBadge status={item.status} text={requestStatusText(item.status, locale)} /></td>
                <td className="whitespace-nowrap font-bold numbers max-md:col-start-2 max-md:row-start-1"><span className="block text-right">{formatMinorAsTenge(item.amount_minor, locale)}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {open.length > OPEN && <p className="border-t border-border pt-3 text-label text-ink-soft">{tx(`${open.length - OPEN} more open requests`, `Ещё открытых запросов: ${open.length - OPEN}`)}</p>}
    </section>
  );
}

function MonthSection({ employerId, current, scoped, departmentsLink }: { employerId: string; current: CompanyOverview; scoped: boolean; departmentsLink: boolean }) {
  const tx = useText();
  const locale = useLocale();
  // "" means the current month, as the server counts it.
  const [month, setMonth] = useState("");
  const [other, setOther] = useState<CompanyOverview | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const past = month !== "" && month !== current.month;

  // Asks again when the page is refreshed, so figures and rights stay as fresh as the rest.
  useEffect(() => {
    if (!past) return;
    let stale = false;
    api.company.overview(employerId, month).then(
      (value) => { if (!stale) { setOther(value); setFailure(null); } },
      (error: unknown) => { if (!stale) { setOther(null); setFailure(error); } },
    );
    return () => { stale = true; };
  }, [employerId, month, past, current, attempt]);

  const overview = !past ? current : other?.month === month ? other : null;
  const choose = (value: string) => { setMonth(value); setFailure(null); };
  return (
    <section className={panel}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-title font-bold">{tx("Early access by month", "Досрочный доступ по месяцам")}</h2>
        <label className={labelText}>{tx("Month", "Месяц")}
          <select className={field} value={month || current.month} onChange={(event) => choose(event.target.value)}>
            {[...new Set([current.month, ...lastMonths()])].sort().reverse().map((value) => <option key={value} value={value}>{capitalized(monthLabel(value, locale))}</option>)}
          </select>
        </label>
      </div>
      {overview ? <MonthFigures overview={overview} scoped={scoped} />
        : failure ? <div className="mt-4"><ErrorNote text={errorText(failure, locale)} onRetry={() => { setFailure(null); setAttempt(attempt + 1); }} /></div>
          : <div aria-busy="true" className="mt-4 h-32 animate-pulse rounded-control bg-cream-soft" />}
      {departmentsLink && (
        <p className="mt-2 border-t border-border pt-1"><Link href="/business/departments" className="inline-flex min-h-11 items-center text-label font-semibold text-orange-dark hover:underline">{tx("Manage departments", "Управлять отделами")}</Link></p>
      )}
    </section>
  );
}

/** Colours of the badges, as a bar: waiting, approved, paid, refused. */
const STATUS_ORDER: [string, Tone][] = [["pending", "amber"], ["approved", "blue"], ["paid", "green"], ["rejected", "rose"], ["cancelled", "stone"]];
const DEPARTMENT_TONES: Tone[] = ["blue", "teal", "amber", "rose", "green"];

function MonthFigures({ overview, scoped }: { overview: CompanyOverview; scoped: boolean }) {
  const tx = useText();
  const locale = useLocale();
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale);
  const requested = Object.values(overview.requests_by_status).reduce(
    (sum, item) => ({ count: sum.count + item.count, amount_minor: sum.amount_minor + item.amount_minor }), { count: 0, amount_minor: 0 },
  );
  const both = ({ count, amount_minor }: RequestTotals) => (count ? `${fmt(amount_minor)} (${count})` : "—");
  const { payroll } = overview;
  const hourly = !!payroll?.hourly_employees;
  const some = (minor?: number) => (minor ? fmt(minor) : "—");
  const facts = [
    [tx("Asked for early pay", "Просили досрочную выплату"), overview.employed_in_month
      ? tx(`${overview.requested_in_month} of ${overview.employed_in_month} people`, `${overview.requested_in_month} из ${overview.employed_in_month} чел.`)
      : tx("Nobody was employed", "Никто не работал")],
    [tx("Requested", "Запрошено"), both(requested)],
    [tx("Marked as paid", "Отмечено как выплаченное"), both(overview.paid_in_month)],
  ];
  const heads = [tx("Department", "Отдел"), tx("Employees now", "Сотрудники сейчас"), tx("Requested", "Запрошено"), tx("Marked as paid", "Отмечено как выплаченное"), ...(payroll ? [tx("Monthly salaries now", "Оклады сейчас, в месяц")] : []), ...(hourly ? [tx("Approved shifts", "Подтверждённые смены")] : [])];
  const row = (key: string, name: string, values: string[], strong = false) => (
    <tr key={key} className={strong ? "font-bold" : ""}>
      <th scope="row" className={`max-md:col-span-2 [overflow-wrap:anywhere] ${strong ? "font-bold" : "font-semibold"}`}>{name}</th>
      {values.map((value, index) => (
        <td key={heads[index + 1]} className={`numbers max-md:col-span-2 max-md:justify-between max-md:gap-3 md:!text-right ${value === "—" ? "max-md:hidden" : "max-md:flex"}`}><span className="font-normal text-ink-soft md:hidden">{heads[index + 1]}</span>{value}</td>
      ))}
    </tr>
  );
  return (
    <>
      <dl className="mt-4 grid gap-x-6 gap-y-2 text-body sm:grid-cols-3">
        {facts.map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-3 sm:block">
            <dt className="text-label text-ink-soft">{label}</dt><dd className="font-semibold numbers sm:mt-1">{value}</dd>
          </div>
        ))}
      </dl>
      {requested.count > 0 && (
        <div className="mt-5 border-t border-border pt-4">
          <h3 className="text-label font-semibold">{tx("Requests by status", "Запросы по статусам")}</h3>
          <PartsBar parts={STATUS_ORDER.flatMap(([status, tone]) => {
            const item = overview.requests_by_status[status];
            return item ? [{ label: `${requestStatusText(status, locale)}: ${item.count}`, amount: item.amount_minor, tone, text: fmt(item.amount_minor) }] : [];
          })} />
        </div>
      )}
      {!scoped && overview.departments.length > 0 && (
        <table className="ui-records mt-4">
          <thead><tr>{heads.map((head, index) => <th key={head} scope="col" className={index ? "md:!text-right" : ""}>{head}</th>)}</tr></thead>
          <tbody>
            {overview.departments.map((item) => row(item.department_id ?? "none", item.name ?? tx("No department", "Без отдела"), [
              String(item.active_employees), both(item.requests), both(item.paid), ...(payroll ? [some(item.payroll?.amount_minor)] : []), ...(hourly ? [some(item.payroll?.shifts_amount_minor)] : []),
            ]))}
            {overview.departments.length > 1 && row("total", tx("Total", "Всего"), [
              String(overview.active_employees), both(requested), both(overview.paid_in_month), ...(payroll ? [some(payroll.amount_minor)] : []), ...(hourly ? [some(payroll?.shifts_amount_minor)] : []),
            ], true)}
          </tbody>
        </table>
      )}
      {!scoped && payroll && overview.departments.filter((item) => item.payroll?.amount_minor).length > 1 && (
        <div className="mt-5 border-t border-border pt-4">
          <h3 className="text-label font-semibold numbers">{tx(`Salaries by department: ${fmt(payroll.amount_minor)} per month`, `Зарплаты по отделам: ${fmt(payroll.amount_minor)} в месяц`)}</h3>
          <PartsBar parts={overview.departments.map((item, index) => ({
            label: item.name ?? tx("No department", "Без отдела"), amount: item.payroll?.amount_minor ?? 0,
            tone: item.department_id ? DEPARTMENT_TONES[index % DEPARTMENT_TONES.length] : "stone", text: fmt(item.payroll?.amount_minor ?? 0),
          }))} />
        </div>
      )}
      {!scoped && hourly && overview.departments.filter((item) => item.payroll?.shifts_amount_minor).length > 1 && (
        <div className="mt-5 border-t border-border pt-4">
          <h3 className="text-label font-semibold numbers">{tx(`Approved shifts by department: ${fmt(payroll.shifts_amount_minor!)} in the month`, `Подтверждённые смены по отделам: ${fmt(payroll.shifts_amount_minor!)} за месяц`)}</h3>
          <PartsBar parts={overview.departments.map((item, index) => ({
            label: item.name ?? tx("No department", "Без отдела"), amount: item.payroll?.shifts_amount_minor ?? 0,
            tone: item.department_id ? DEPARTMENT_TONES[index % DEPARTMENT_TONES.length] : "stone", text: fmt(item.payroll?.shifts_amount_minor ?? 0),
          }))} />
        </div>
      )}
      {payroll && (
        <p className="mt-2 text-caption text-ink-soft">
          {tx("Salaries are the terms you entered. ARQAU does not pay them.", "Зарплаты указаны по введённым вами условиям. ARQAU их не выплачивает.")}
          {hourly && ` ${tx("Shifts are approved hours times the hourly rate, without overtime, taxes or deductions.", "Смены: подтверждённые часы, умноженные на ставку, без сверхурочных, налогов и удержаний.")}`}
          {payroll.not_counted > 0 && ` ${tx(`Not counted, no pay in tenge: ${payroll.not_counted}.`, `Не учтены, нет оплаты в тенге: ${payroll.not_counted}.`)}`}
        </p>
      )}
    </>
  );
}
