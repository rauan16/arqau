"use client";

import { ChevronRight, Plus } from "lucide-react";
import { useState } from "react";
import { api, type CompanyInvitation, type CompanyMembership } from "@/lib/api";
import { employmentStatusText, formatDay, payText, roleText } from "@/lib/appText";
import { useAuth } from "@/lib/auth-context";
import { useCompany } from "@/lib/company-context";
import { useLocale, useText } from "@/lib/language-context";
import { usePersonLabel } from "../samplePeople";
import { RoleTile } from "../tones";
import { EmptyNote, ErrorNote, field, labelText, PageHeader, panel, RefreshButton, smallPrimary, StatusBadge, Toast } from "../ui";
import { InvitationList, InviteDialog, notDelivered, WithdrawDialog } from "./employees/Invitations";
import PersonDialog, { personName } from "./employees/PersonDialog";
import { openRow, PAGE, ShowMore, useAction, useCompanyGate } from "./shared";

const read = async ({ employer, permissions }: CompanyMembership) => {
  const [employees, departments, invitations] = await Promise.all([
    api.employees.list(employer.id),
    api.company.departments(employer.id),
    permissions.includes("employees.manage") ? api.company.invitations(employer.id) : [],
  ]);
  return { employees, departments, invitations };
};

const NONE: CompanyInvitation[] = [];

type Open = { kind: "invite" } | { kind: "person" | "withdraw"; id: string } | null;

export function CompanyEmployeesPage() {
  const demo = !!useAuth().user?.demo;
  const tx = useText();
  const locale = useLocale();
  const personLabel = usePersonLabel();
  const { membership, company, can, data, loading, error: loadError, load } = useCompany(read);
  const { busy, error, setError, message, clear, run, list } = useAction(load);
  const [view, setView] = useState<"team" | "invitations">("team");
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("");
  const [status, setStatus] = useState("current");
  const [shown, setShown] = useState(PAGE);
  const [task, setTask] = useState<Open>(null);

  const gate = useCompanyGate({ loading, error: loadError, company, onRetry: () => void load() });
  if (gate || !company || !membership) return gate;
  const employees = data?.employees ?? [];
  const departments = data?.departments ?? [];
  const invitations = data?.invitations ?? NONE;
  const wanted = query.trim().toLowerCase();
  const found = employees.filter((item) =>
    (status === "all" || (status === "current" ? item.employment_status !== "ended" : item.employment_status === status)) &&
    (!department || (department === "none" ? !item.department_id : item.department_id === department)) &&
    (!wanted || `${personLabel(item.display_name)} ${item.external_employee_id ?? ""}`.toLowerCase().includes(wanted)));

  const manages = can("employees.manage");
  const salaries = can("salary.view");
  const showing = manages ? view : "team";
  const current = employees.filter((item) => item.employment_status !== "ended").length;
  const failed = invitations.filter(notDelivered).length;
  const open = (next: Open) => { clear(); setTask(next); };
  const close = () => { setError(""); setTask(null); };
  const action = { busy, error, setError, run };
  const person = task?.kind === "person" && employees.find((item) => item.employment_id === task.id);
  const withdrawing = task?.kind === "withdraw" && invitations.find((item) => item.id === task.id);

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader title={tx("Employees", "Сотрудники")} text={manages
        ? demo ? tx("Inviting is switched off in the demo, because no emails are sent.", "В демо приглашать нельзя: письма не отправляются.") : tx("Invite people by email. They join after they accept.", "Приглашайте по email. Сотрудник присоединится, когда примет приглашение.")
        : tx("Salaries are visible to company owners only.", "Зарплаты видят только владельцы компании.")}>
        <div className="flex flex-wrap gap-2">
          {manages && data && !demo && <button type="button" onClick={() => open({ kind: "invite" })} className={smallPrimary}><Plus size={15} /> {tx("Invite an employee", "Пригласить сотрудника")}</button>}
          <RefreshButton onClick={() => void load()} />
        </div>
      </PageHeader>
      <ErrorNote text={loadError} onRetry={() => void load()} />
      {/* The dialog shows it, unless its person or invitation is gone from the list. */}
      <ErrorNote text={task?.kind === "invite" || person || withdrawing ? "" : error} />
      {data && (
        <section ref={list} tabIndex={-1} aria-label={showing === "team" ? tx("Team", "Команда") : tx("Invitations", "Приглашения")} className={`${panel} outline-none`}>
          {manages && (
            <div role="group" aria-label={tx("Section", "Раздел")} className="ui-segments mb-5 sm:w-fit">
              <button type="button" aria-pressed={showing === "team"} onClick={() => setView("team")}>{tx("Team", "Команда")} <span className="numbers">{current}</span></button>
              <button type="button" aria-pressed={showing === "invitations"} onClick={() => setView("invitations")}>
                {tx("Invitations", "Приглашения")} <span className="numbers">{invitations.length}</span>
                {failed > 0 && <span className="rounded-full bg-danger px-1.5 text-caption text-white numbers"><span className="sr-only">{tx("emails not delivered:", "писем не доставлено:")} </span>{failed}</span>}
              </button>
            </div>
          )}
          {showing === "invitations" ? (
            <InvitationList companyId={company.id} items={invitations} busy={busy} run={run} load={load} onWithdraw={(id) => open({ kind: "withdraw", id })} />
          ) : (
            <>
              <div className="grid gap-3 max-sm:grid-cols-2 sm:grid-flow-col sm:auto-cols-fr">
                <label className={`${labelText} max-sm:col-span-2`}>{tx("Name or number", "Имя или номер")}<input className={field} type="search" value={query} onChange={(e) => { setQuery(e.target.value); setShown(PAGE); }} /></label>
                {!membership.department_id && (
                  <label className={labelText}>{tx("Department", "Отдел")}
                    <select className={field} value={department} onChange={(e) => { setDepartment(e.target.value); setShown(PAGE); }}>
                      <option value="">{tx("All", "Все")}</option>
                      {departments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                      <option value="none">{tx("No department", "Без отдела")}</option>
                    </select>
                  </label>
                )}
                <label className={`${labelText} ${membership.department_id ? "max-sm:col-span-2" : ""}`}>{tx("Status", "Статус")}
                  <select className={field} value={status} onChange={(e) => { setStatus(e.target.value); setShown(PAGE); }}>
                    <option value="current">{tx("Working or invited", "Работают или приглашены")}</option>
                    <option value="active">{employmentStatusText("active", locale)}</option>
                    <option value="invited">{employmentStatusText("invited", locale)}</option>
                    <option value="ended">{employmentStatusText("ended", locale)}</option>
                    <option value="all">{tx("All", "Все")}</option>
                  </select>
                </label>
              </div>
              <p role="status" className="mb-2 mt-4 text-label text-ink-soft numbers">{tx("Found", "Найдено")}: {found.length}</p>
              {found.length === 0 ? (
                <EmptyNote>{employees.length ? tx("Nobody matches these filters.", "По этим условиям никого нет.")
                  : manages ? tx("No employees yet. Invite the first one: they appear here after they accept.", "Сотрудников пока нет. Пригласите первого: он появится здесь, когда примет приглашение.")
                    : tx("No employees yet.", "Сотрудников пока нет.")}</EmptyNote>
              ) : (
                <table className="ui-records">
                  <thead><tr>
                    <th scope="col">{tx("Employee", "Сотрудник")}</th><th scope="col">{tx("Department", "Отдел")}</th><th scope="col">{tx("Since", "Работает с")}</th><th scope="col">{tx("Status", "Статус")}</th>
                    {salaries && <th scope="col"><span className="block text-right">{tx("Pay", "Оплата")}</span></th>}
                    <th scope="col"><span className="sr-only">{tx("Details", "Подробнее")}</span></th>
                  </tr></thead>
                  <tbody>
                    {found.slice(0, shown).map((item) => (
                      <tr key={item.employment_id} onClick={openRow}>
                        <td><span className="flex items-center gap-3"><RoleTile role={item.company_role} /><span className="min-w-0">
                          <button type="button" className="ui-record-name" aria-haspopup="dialog" onClick={() => open({ kind: "person", id: item.employment_id })}>{personName(item, tx, personLabel)}</button>
                          {(item.external_employee_id || item.company_role) && (
                            <span className="block text-caption text-ink-soft">{[item.company_role && [roleText(item.company_role, null, locale).split(",")[0]].find((role) => role !== personLabel(item.display_name)), item.external_employee_id && `№ ${item.external_employee_id}`].filter(Boolean).join(", ")}</span>
                          )}
                        </span></span></td>
                        <td className={`max-md:hidden ${item.department_name ? "" : "text-ink-soft"}`}>{item.department_name || "—"}</td>
                        <td className="text-ink-soft numbers max-md:col-start-1 max-md:text-caption md:whitespace-nowrap">
                          <span className="md:hidden">{item.department_name ? `${item.department_name}, ${tx("since", "с")}` : tx("Since", "С")} </span>{formatDay(item.start_date, locale)}{item.end_date && <span className="md:block"> – {formatDay(item.end_date, locale)}</span>}
                        </td>
                        <td className={`max-md:col-start-2 max-md:justify-self-end ${salaries ? "max-md:row-start-2" : "max-md:row-start-1"}`}><StatusBadge status={item.employment_status} text={item.employment_status === "invited" ? tx("Invited", "Приглашён") : employmentStatusText(item.employment_status, locale)} /></td>
                        {salaries && <td className="whitespace-nowrap font-semibold numbers max-md:col-start-2 max-md:row-start-1"><span className="block text-right">{payText(item, locale)}</span></td>}
                        <td className="w-8 text-ink-soft max-md:hidden"><ChevronRight size={16} aria-hidden="true" /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <ShowMore left={found.length - shown} onClick={() => setShown(shown + PAGE)} />
            </>
          )}
        </section>
      )}

      {task?.kind === "invite" && <InviteDialog {...action} companyId={company.id} departments={departments} onClose={close} onDone={(next) => { close(); setView(next); }} />}
      {person && <PersonDialog {...action} item={person} can={can} departments={departments} onClose={close} />}
      {withdrawing && <WithdrawDialog {...action} companyId={company.id} item={withdrawing} onClose={close} />}
      <Toast text={message} onClose={clear} />
    </div>
  );
}
