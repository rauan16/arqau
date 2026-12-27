"use client";

import { useState } from "react";
import { api, type CompanyDepartment, type CompanyMember, type CompanyMembership, type CompanyRole } from "@/lib/api";
import { roleText } from "@/lib/appText";
import { useCompany } from "@/lib/company-context";
import { useLocale, useText } from "@/lib/language-context";
import { usePersonLabel } from "../samplePeople";
import { RoleTile } from "../tones";
import { ErrorNote, field, labelText, PageHeader, panel, RefreshButton, smallButton, smallPrimary, SuccessNote } from "../ui";
import { Confirm, useAction, useCompanyGate } from "./shared";

const read = async ({ employer, permissions }: CompanyMembership) => {
  if (!permissions.includes("members.manage")) return null;
  const [members, employees, departments] = await Promise.all([
    api.company.members(employer.id), api.employees.list(employer.id), api.company.departments(employer.id),
  ]);
  return { members, departments, candidates: employees.filter((item) => item.employment_status === "active" && !item.company_role) };
};

/** One field for both decisions, so "whole company" is always chosen in words. */
function RoleSelect({ value, departments, onChange }: { value: string; departments: CompanyDepartment[]; onChange: (value: string) => void }) {
  const tx = useText();
  const locale = useLocale();
  return (
    <label className={labelText}>{tx("Access", "Доступ")}
      <select className={field} value={value} onChange={(event) => onChange(event.target.value)} required>
        <option value="" disabled>{tx("Choose", "Выберите")}</option>
        {departments.map((item) => <option key={item.id} value={item.id}>{roleText("manager", item.name, locale)}</option>)}
        <option value="manager">{roleText("manager", null, locale)}</option>
        <option value="owner">{roleText("owner", null, locale)}</option>
      </select>
    </label>
  );
}

const toRole = (value: string): { role: CompanyRole; department_id: string | null } =>
  value === "owner" || value === "manager" ? { role: value, department_id: null } : { role: "manager", department_id: value };
const fromMember = (member: CompanyMember) => (member.role === "owner" ? "owner" : member.department_id ?? "manager");

export function CompanyAccessPage() {
  const tx = useText();
  const locale = useLocale();
  const personLabel = usePersonLabel();
  const { company, can, data, loading, error: loadError, load } = useCompany(read);
  const { busy, error, message, run } = useAction(load);
  const [person, setPerson] = useState("");
  const [role, setRole] = useState("");
  const [open, setOpen] = useState<{ id: string; kind: "change" | "remove"; role: string } | null>(null);
  const gate = useCompanyGate({ loading, error: loadError, company, allowed: can("members.manage"), onRetry: () => void load() });
  if (gate || !company) return gate;
  const close = () => setOpen(null);

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHeader title={tx("Access", "Доступ")} text={tx("Who helps to run the company in ARQAU, and what they can do.", "Кто помогает управлять компанией в ARQAU и что может делать.")}>
        <RefreshButton onClick={() => void load()} />
      </PageHeader>
      <ErrorNote text={loadError} onRetry={() => void load()} />
      <ErrorNote text={error} />
      <SuccessNote text={message} />
      <section className={`${panel} text-[14px] leading-relaxed`}>
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="font-bold">{tx("Owner", "Владелец")}</dt>
            <dd className="mt-1 text-ink-soft">{tx("Does everything: employees, salaries, departments, rules, access and the activity log. Only an owner marks requests as paid.", "Может всё: сотрудники, зарплаты, отделы, правила, доступ и журнал действий. Только владелец отмечает выплаты.")}</dd>
          </div>
          <div>
            <dt className="font-bold">{tx("Manager", "Менеджер")}</dt>
            <dd className="mt-1 text-ink-soft">{tx("Sees people and approves or rejects early-access requests in their department or the whole company. Does not see salaries or mark payments.", "Видит людей, одобряет и отклоняет запросы своего отдела или всей компании. Не видит зарплаты и не отмечает выплаты.")}</dd>
          </div>
        </dl>
        <p className="mt-4 border-t border-ink/[0.07] pt-3 text-[13px] text-ink-soft">{tx("Nobody in the company can see an employee's personal expenses, budgets, goals or AI chats.", "Никто в компании не видит личные расходы, бюджеты, цели и переписку сотрудника с ИИ.")}</p>
      </section>
      {data && (
        <section className={panel}>
          <h2 className="text-[18px] font-extrabold">{tx("Give access", "Дать доступ")}</h2>
          {data.candidates.length === 0 ? (
            <p className="mt-3 text-[13px] text-ink-soft">{tx("Only active employees can get access. Invite the person on the Employees page first.", "Доступ можно дать только работающему сотруднику. Сначала пригласите человека на странице «Сотрудники».")}</p>
          ) : (
            <form className="mt-4 grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]" onSubmit={(event) => {
              event.preventDefault();
              void run(() => api.company.addMember(company.id, { employment_id: person, ...toRole(role) }), tx("Access given.", "Доступ выдан."), () => { setPerson(""); setRole(""); });
            }}>
              <label className={labelText}>{tx("Employee", "Сотрудник")}
                <select className={field} value={person} onChange={(event) => setPerson(event.target.value)} required>
                  <option value="" disabled>{tx("Choose", "Выберите")}</option>
                  {data.candidates.map((item) => <option key={item.employment_id} value={item.employment_id}>{[personLabel(item.display_name), item.department_name].filter(Boolean).join(", ")}</option>)}
                </select>
              </label>
              <RoleSelect value={role} departments={data.departments} onChange={setRole} />
              <button className={`${smallPrimary} justify-center py-3`} disabled={busy || !person || !role}>{tx("Give access", "Дать доступ")}</button>
            </form>
          )}
        </section>
      )}
      {data && (
        <section className={panel}>
          <h2 className="text-[18px] font-extrabold">{tx("Who has access", "У кого есть доступ")} ({data.members.length})</h2>
          <ul className="mt-2 divide-y divide-ink/[0.07]">
            {data.members.map((item) => (
              <li key={item.id} className="py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3"><RoleTile role={item.role} /><div className="min-w-0">
                    <p className="break-words text-[15px] font-bold">{personLabel(item.name)}{item.is_you ? ` (${tx("you", "вы")})` : ""}</p>
                    <p className="mt-0.5 text-[12px] text-ink-soft">{roleText(item.role, item.department_name, locale)}</p>
                  </div></div>
                  {open?.id !== item.id && (
                    <div className="flex gap-2">
                      <button type="button" className={smallButton} onClick={() => setOpen({ id: item.id, kind: "change", role: fromMember(item) })}>{tx("Change", "Изменить")}</button>
                      <button type="button" className={smallButton} onClick={() => setOpen({ id: item.id, kind: "remove", role: "" })}>{tx("Remove access", "Закрыть доступ")}</button>
                    </div>
                  )}
                </div>
                {open?.id === item.id && open.kind === "change" && (
                  <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(event) => {
                    event.preventDefault();
                    void run(() => api.company.updateMember(company.id, item.id, toRole(open.role)), tx("Access changed.", "Доступ изменён."), close);
                  }}>
                    <div className="min-w-[200px] flex-1"><RoleSelect value={open.role} departments={data.departments} onChange={(value) => setOpen({ ...open, role: value })} /></div>
                    <button className={smallPrimary} disabled={busy}>{tx("Save", "Сохранить")}</button>
                    <button type="button" className={smallButton} onClick={close}>{tx("Cancel", "Отмена")}</button>
                  </form>
                )}
                {open?.id === item.id && open.kind === "remove" && (
                  <Confirm
                    title={item.is_you ? tx("Remove your own access?", "Закрыть доступ самому себе?") : tx(`Remove access for ${personLabel(item.name)}?`, `Закрыть доступ: ${personLabel(item.name)}?`)}
                    text={tx("It takes effect at once. Their employment does not change.", "Действует сразу. На работу в компании это не влияет.")}
                    action={tx("Yes, remove", "Да, закрыть")} busy={busy} danger onCancel={close}
                    onConfirm={() => void run(() => api.company.removeMember(company.id, item.id), tx("Access removed.", "Доступ закрыт."), close)}
                  />
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
