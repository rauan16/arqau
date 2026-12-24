"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { api, type CompanyMembership } from "@/lib/api";
import { useCompany } from "@/lib/company-context";
import { useText } from "@/lib/language-context";
import { ErrorNote, field, labelText, PageHeader, panel, RefreshButton, smallButton, smallPrimary, SuccessNote } from "../ui";
import { Confirm, useAction, useCompanyGate } from "./shared";

const read = ({ employer }: CompanyMembership) => api.company.departments(employer.id);

export function CompanyDepartmentsPage() {
  const tx = useText();
  const { company, can, data, loading, error: loadError, load } = useCompany(read);
  const { busy, error, message, run } = useAction(load);
  const [name, setName] = useState("");
  const [open, setOpen] = useState<{ id: string; kind: "rename" | "remove"; name: string } | null>(null);
  const gate = useCompanyGate({ loading, error: loadError, company, allowed: can("departments.edit"), onRetry: () => void load() });
  if (gate || !company) return gate;
  const close = () => setOpen(null);

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHeader title={tx("Departments", "Отделы")} text={tx("A manager can be limited to one department. Put people into departments on the Employees page.", "Менеджеру можно дать доступ только к одному отделу. Распределить людей по отделам можно на странице «Сотрудники».")}>
        <RefreshButton onClick={() => void load()} />
      </PageHeader>
      <ErrorNote text={loadError} onRetry={() => void load()} />
      <ErrorNote text={error} />
      <SuccessNote text={message} />
      <section className={panel}>
        <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => {
          event.preventDefault();
          void run(() => api.company.createDepartment(company.id, name.trim()), tx("Department added.", "Отдел добавлен."), () => setName(""));
        }}>
          <label className={`${labelText} min-w-[200px] flex-1`}>{tx("New department", "Новый отдел")}<input className={field} maxLength={80} placeholder={tx("Sales", "Продажи")} value={name} onChange={(e) => setName(e.target.value)} required /></label>
          <button className={`${smallPrimary} py-3`} disabled={busy || !name.trim()}><Plus size={15} />{tx("Add department", "Добавить отдел")}</button>
        </form>
        {data?.length === 0 && <p className="mt-4 text-[13px] text-ink-soft">{tx("No departments yet.", "Отделов пока нет.")}</p>}
        <ul className="mt-3 divide-y divide-ink/[0.07]">
          {data?.map((item) => (
            <li key={item.id} className="py-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="break-words text-[15px] font-bold">{item.name}</p>
                  <p className="mt-0.5 text-[12px] text-ink-soft">{tx("Active employees", "Активные сотрудники")}: {item.active_employees}</p>
                </div>
                {open?.id !== item.id && (
                  <div className="flex gap-2">
                    <button type="button" className={smallButton} onClick={() => setOpen({ id: item.id, kind: "rename", name: item.name })}>{tx("Rename", "Переименовать")}</button>
                    <button type="button" className={smallButton} onClick={() => setOpen({ id: item.id, kind: "remove", name: "" })}>{tx("Remove", "Убрать")}</button>
                  </div>
                )}
              </div>
              {open?.id === item.id && open.kind === "rename" && (
                <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(event) => {
                  event.preventDefault();
                  void run(() => api.company.renameDepartment(company.id, item.id, open.name.trim()), tx("Department renamed.", "Отдел переименован."), close);
                }}>
                  <label className={`${labelText} min-w-[180px] flex-1`}>{tx("New name", "Новое название")}<input autoFocus className={field} maxLength={80} value={open.name} onChange={(e) => setOpen({ ...open, name: e.target.value })} required /></label>
                  <button className={smallPrimary} disabled={busy || !open.name.trim()}>{tx("Save", "Сохранить")}</button>
                  <button type="button" className={smallButton} onClick={close}>{tx("Cancel", "Отмена")}</button>
                </form>
              )}
              {open?.id === item.id && open.kind === "remove" && (
                <Confirm
                  title={tx("Remove this department?", "Убрать этот отдел?")}
                  text={tx("Only an empty department can be removed. Former employees keep it in their records.", "Убрать можно только пустой отдел. В записях бывших сотрудников он останется.")}
                  action={tx("Yes, remove", "Да, убрать")} busy={busy} onCancel={close}
                  onConfirm={() => void run(() => api.company.removeDepartment(company.id, item.id), tx("Department removed.", "Отдел убран."), close)}
                />
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
