"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { api, type CompanyMembership, type CompanyOverview, type RequestTotals } from "@/lib/api";
import { requestStatusText, roleText, todayInput } from "@/lib/appText";
import { useCompany } from "@/lib/company-context";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import { ErrorNote, field, PageHeader, panel, RefreshButton, Stat, StatusBadge } from "../ui";
import { companyName, orNull, useCompanyGate } from "./shared";

/** This month and the eleven before it, as YYYY-MM. */
function lastMonths(): string[] {
  const [year, month] = todayInput().split("-").map(Number);
  return Array.from({ length: 12 }, (_, back) => {
    const day = new Date(year, month - 1 - back, 1);
    return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}`;
  });
}

export function CompanyOverviewPage() {
  const tx = useText();
  const locale = useLocale();
  // "" means the current month, as the server counts it.
  const [month, setMonth] = useState("");
  const read = useCallback(async ({ employer, permissions }: CompanyMembership) => {
    const [overview, policy, requests] = await Promise.all([
      api.company.overview(employer.id, month),
      permissions.includes("company.edit") ? orNull(api.employers.getPolicy(employer.id)) : null,
      api.employers.listRequests(employer.id),
    ]);
    return { overview, policy, requests: requests.slice(0, 5) };
  }, [month]);
  const { membership, data, can, loading, error, load } = useCompany(read);
  const gate = useCompanyGate({ loading, error, company: membership, onRetry: () => void load() });
  if (gate || !membership) return gate;
  if (!data) return <ErrorNote text={error} onRetry={() => void load()} />;

  const { overview, policy, requests } = data;
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale);
  const monthName = (value: string) => {
    const [year, index] = value.split("-").map(Number);
    return new Date(year, index - 1, 1).toLocaleDateString(locale === "ru" ? "ru-RU" : "en-GB", { month: "long", year: "numeric" });
  };
  const steps = [
    can("company.edit") && !policy?.enabled && { href: "/business/settings", text: tx("Turn on early access and set its limits", "Включите досрочный доступ и задайте лимиты") },
    can("employees.manage") && !overview.active_employees && !overview.invited_employees && { href: "/business/employees", text: tx("Invite your first employee", "Пригласите первого сотрудника") },
  ].filter((step) => !!step);

  return (
    <div className="space-y-5">
      <PageHeader title={companyName(membership)} text={`${roleText(membership.role, membership.department_name, locale)}. ${membership.department_id
        ? tx("You see your department only.", "Вы видите только свой отдел.")
        : tx("The whole team and its early-access requests.", "Вся команда и её запросы на досрочную выплату.")}`}>
        <RefreshButton onClick={() => void load()} />
      </PageHeader>
      <ErrorNote text={error} onRetry={() => void load()} />
      {steps.length > 0 && (
        <section className="rounded-[18px] border border-orange/30 bg-orange-soft p-5">
          <h2 className="text-[17px] font-extrabold">{tx("Finish the setup", "Завершите настройку")}</h2>
          <ul className="mt-3 space-y-2 text-[14px]">
            {steps.map((step) => <li key={step.href}><Link href={step.href} className="font-bold text-orange-dark underline">{step.text}</Link></li>)}
          </ul>
        </section>
      )}
      <section className={`grid gap-3 sm:grid-cols-2 ${overview.payroll ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
        <Stat label={tx("Active employees", "Активные сотрудники")} value={String(overview.active_employees)} note={overview.invited_employees ? tx(`${overview.invited_employees} invited, no reply yet`, `Приглашены, ждём ответа: ${overview.invited_employees}`) : undefined} />
        <Stat label={tx("Waiting for a decision", "Ждут решения")} value={String(overview.pending.count)} note={fmt(overview.pending.amount_minor)} />
        <Stat label={tx("Approved, still to be paid", "Одобрены, нужно выплатить")} value={String(overview.approved_unpaid.count)} note={fmt(overview.approved_unpaid.amount_minor)} />
        {overview.payroll && (
          <Stat label={tx("Monthly salaries", "Зарплаты в месяц")} value={fmt(overview.payroll.amount_minor)} note={overview.payroll.not_counted
            ? tx(`Not counted, no salary in tenge: ${overview.payroll.not_counted}`, `Не учтены, нет зарплаты в тенге: ${overview.payroll.not_counted}`)
            : tx("Active employees now", "Активные сотрудники сейчас")} />
        )}
      </section>
      <MonthSection
        overview={overview} fmt={fmt}
        picker={
          <label className="text-[12px] font-semibold text-ink-soft">{tx("Month", "Месяц")}
            <select className={field} value={overview.month} onChange={(event) => setMonth(event.target.value)}>
              {[...new Set([overview.month, ...lastMonths()])].sort().reverse().map((value) => <option key={value} value={value}>{monthName(value)}</option>)}
            </select>
          </label>
        }
      />
      <section className={panel}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[18px] font-extrabold">{tx("Recent requests", "Последние запросы")}</h2>
          <Link href="/business/requests" className="text-[13px] font-bold text-orange-dark">{tx("Review all", "Все запросы")}</Link>
        </div>
        {requests.length === 0 && <p className="mt-3 text-[13px] text-ink-soft">{tx("No requests yet.", "Запросов пока нет.")}</p>}
        <ul className="mt-2 divide-y divide-ink/[0.07]">
          {requests.map((item) => (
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

function MonthSection({ overview, fmt, picker }: { overview: CompanyOverview; fmt: (minor: number) => string; picker: React.ReactNode }) {
  const tx = useText();
  const locale = useLocale();
  const totals = Object.values(overview.requests_by_status).reduce(
    (sum, item) => ({ count: sum.count + item.count, amount_minor: sum.amount_minor + item.amount_minor }), { count: 0, amount_minor: 0 },
  );
  const cell = (label: string, value: string) => (
    <td className="flex justify-between gap-3 py-0.5 sm:table-cell sm:py-3 sm:pl-4 sm:text-right"><span className="text-ink-soft sm:hidden">{label}</span><span className="numbers">{value}</span></td>
  );
  const both = ({ count, amount_minor }: RequestTotals) => (count ? `${count} · ${fmt(amount_minor)}` : "—");
  const heads = [tx("Department", "Отдел"), tx("Employees now", "Сотрудники сейчас"), tx("Requests", "Запросы"), tx("Paid", "Выплачено"), ...(overview.payroll ? [tx("Monthly salaries", "Зарплаты в месяц")] : [])];
  return (
    <section className={panel}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-[18px] font-extrabold">{tx("Early access by month", "Досрочный доступ по месяцам")}</h2>
        {picker}
      </div>
      <p className="mt-3 text-[14px] leading-relaxed">
        {overview.employed_in_month > 0
          ? tx(
              `${overview.requested_in_month} of ${overview.employed_in_month} people employed that month asked for early pay.`,
              `Из ${overview.employed_in_month} работавших в этом месяце досрочную выплату запросили ${overview.requested_in_month}.`,
            )
          : tx("Nobody was employed that month.", "В этом месяце никто не работал.")}{" "}
        <span className="text-ink-soft">
          {tx("Requests", "Запросов")}: <b className="text-ink numbers">{both(totals)}</b>. {tx("Paid", "Выплачено")}: <b className="text-ink numbers">{both(overview.paid_in_month)}</b>.
        </span>
      </p>
      <p className="mt-2 flex flex-wrap gap-2">
        {Object.entries(overview.requests_by_status).map(([status, item]) => (
          <StatusBadge key={status} status={status} text={`${requestStatusText(status, locale)}: ${item.count}`} />
        ))}
      </p>
      {overview.departments.length > 0 && (
        <table className="mt-4 w-full text-[14px]">
          <thead className="hidden sm:table-header-group">
            <tr className="border-b border-ink/[0.12] text-[12px] text-ink-soft">
              {heads.map((head, index) => <th key={head} scope="col" className={`pb-2 font-semibold ${index ? "pl-4 text-right" : "text-left"}`}>{head}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/[0.07]">
            {overview.departments.map((item) => (
              <tr key={item.department_id ?? "none"} className="block py-3 sm:table-row sm:py-0">
                <th scope="row" className="block pb-1 text-left font-bold sm:table-cell sm:py-3">{item.name ?? tx("No department", "Без отдела")}</th>
                {cell(heads[1], String(item.active_employees))}
                {cell(heads[2], both(item.requests))}
                {cell(heads[3], both(item.paid))}
                {overview.payroll && item.payroll && cell(heads[4], fmt(item.payroll.amount_minor))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
