"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { api, type CompanyMembership } from "@/lib/api";
import { useCompany } from "@/lib/company-context";
import { useText } from "@/lib/language-context";
import { dangerIconButton, EmptyNote, ErrorNote, field, iconButton, labelText, PageHeader, panel, RefreshButton, smallPrimary, Toast } from "../ui";
import { TaskDialog, useAction, useCompanyGate } from "./shared";

const read = ({ employer }: CompanyMembership) => api.company.departments(employer.id);

export function CompanyDepartmentsPage() {
  const tx = useText();
  const { company, can, data, loading, error: loadError, load } = useCompany(read);
  const { busy, error, setError, message, clear, run, list } = useAction(load);
  const [task, setTask] = useState<{ kind: "add" | "rename" | "remove"; id: string; name: string } | null>(null);
  const gate = useCompanyGate({ loading, error: loadError, company, allowed: can("departments.edit"), onRetry: () => void load() });
  if (gate || !company) return gate;
  const open = (kind: "add" | "rename" | "remove", id = "", name = "") => { clear(); setTask({ kind, id, name }); };
  const close = () => { setError(""); setTask(null); };
  const dialog = { busy, error, onClose: close };

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader title={tx("Departments", "Отделы")} text={tx("A manager can be limited to one department. Put people into departments on the Employees page.", "Менеджеру можно дать доступ только к одному отделу. Распределить людей по отделам можно на странице «Сотрудники».")}>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => open("add")} className={smallPrimary}><Plus size={15} /> {tx("Add department", "Добавить отдел")}</button>
          <RefreshButton onClick={() => void load()} />
        </div>
      </PageHeader>
      <ErrorNote text={loadError} onRetry={() => void load()} />
      <ErrorNote text={task ? "" : error} />
      {data && (
        <section ref={list} tabIndex={-1} aria-label={tx("Departments", "Отделы")} className={`${panel} outline-none`}>
          {data.length === 0 ? (
            <EmptyNote>{tx("No departments yet. They are optional: add them to filter people and to give a manager only a part of the company.", "Отделов пока нет. Они необязательны: добавьте их, чтобы отбирать сотрудников и давать менеджеру доступ только к части компании.")}</EmptyNote>
          ) : (
            <table className="ui-records">
              <thead><tr>
                <th scope="col">{tx("Department", "Отдел")}</th><th scope="col">{tx("Active employees", "Активные сотрудники")}</th>
                <th scope="col"><span className="sr-only">{tx("Actions", "Действия")}</span></th>
              </tr></thead>
              <tbody>
                {data.map((item) => (
                  <tr key={item.id}>
                    <td className="font-semibold [overflow-wrap:anywhere]">{item.name}</td>
                    <td className="numbers max-md:col-start-1 max-md:text-caption max-md:text-ink-soft"><span className="md:hidden">{tx("Active employees", "Активные сотрудники")}: </span>{item.active_employees}</td>
                    <td className="max-md:col-start-2 max-md:row-span-2 max-md:row-start-1 max-md:self-center md:!py-1.5">
                      <span className="flex justify-end gap-1">
                        <button type="button" aria-label={tx(`Rename ${item.name}`, `Переименовать «${item.name}»`)} onClick={() => open("rename", item.id, item.name)} className={iconButton}><Pencil size={15} /></button>
                        <button type="button" aria-label={tx(`Remove ${item.name}`, `Убрать «${item.name}»`)} onClick={() => open("remove", item.id, item.name)} className={dangerIconButton}><Trash2 size={15} /></button>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {task && task.kind !== "remove" && (
        <TaskDialog
          {...dialog} disabled={!task.name.trim()}
          title={task.kind === "add" ? tx("Add a department", "Добавить отдел") : tx("Rename the department", "Переименовать отдел")}
          action={task.kind === "add" ? tx("Add department", "Добавить отдел") : tx("Save", "Сохранить")}
          onSubmit={() => void (task.kind === "add"
            ? run(() => api.company.createDepartment(company.id, task.name.trim()), tx("Department added.", "Отдел добавлен."), close)
            : run(() => api.company.renameDepartment(company.id, task.id, task.name.trim()), tx("Department renamed.", "Отдел переименован."), close))}
        >
          <label className={labelText}>{tx("Name", "Название")}<input data-first className={field} maxLength={80} placeholder={tx("Sales", "Продажи")} value={task.name} onChange={(e) => setTask({ ...task, name: e.target.value })} required /></label>
        </TaskDialog>
      )}
      {task?.kind === "remove" && (
        <TaskDialog
          {...dialog} danger title={tx("Remove this department?", "Убрать этот отдел?")} action={tx("Yes, remove", "Да, убрать")}
          onSubmit={() => void run(() => api.company.removeDepartment(company.id, task.id), tx("Department removed.", "Отдел убран."), close)}
        >
          <p className="font-semibold [overflow-wrap:anywhere]">{task.name}</p>
          <p className="text-ink-soft">{tx("Only an empty department can be removed. Former employees keep it in their records.", "Убрать можно только пустой отдел. В записях бывших сотрудников он останется.")}</p>
        </TaskDialog>
      )}
      <Toast text={message} onClose={clear} />
    </div>
  );
}
