"use client";

import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { api, type CompanyDepartment, type CompanyPermission, type EmployerEmployee } from "@/lib/api";
import { employmentStatusText, formatDay, payLabel, payText, roleText, todayInput } from "@/lib/appText";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import Dialog from "../../Dialog";
import { usePersonLabel } from "../../samplePeople";
import { ErrorNote, field, labelText, StatusBadge } from "../../ui";
import { PayFields, usePay } from "./PayFields";
import { DepartmentSelect, Facts, TaskDialog, type useAction } from "../shared";

type Step = "view" | "details" | "salary" | "end" | "withdraw";
type Action = Pick<ReturnType<typeof useAction>, "busy" | "error" | "setError" | "run">;
type StepProps = Action & { item: EmployerEmployee; onClose: () => void; onBack: () => void };

/** One person: what the company knows, then only what the viewer may change. */
export default function PersonDialog({ item, can, departments, onClose, ...action }: Action & {
  item: EmployerEmployee; can: (permission: CompanyPermission) => boolean; departments: CompanyDepartment[]; onClose: () => void;
}) {
  const tx = useText();
  const locale = useLocale();
  const personLabel = usePersonLabel();
  const [chosen, setStep] = useState<Step>("view");
  const working = item.employment_status !== "ended";
  const invited = item.employment_status === "invited";
  const steps: [Step, string][] = !working ? [] : [
    ...(can("employees.edit") ? [["details", tx("Edit details", "Изменить данные")]] as [Step, string][] : []),
    ...(can("salary.edit") && item.salary_profile_id && !item.is_you ? [["salary", tx("Edit salary", "Изменить зарплату")]] as [Step, string][] : []),
    ...(can("employees.manage") ? [invited ? ["withdraw", tx("Withdraw invitation", "Отозвать приглашение")] : ["end", tx("End employment", "Завершить работу")]] as [Step, string][] : []),
  ];
  // The person may have changed while this was open, for example after a refusal by the server.
  const step = steps.some(([name]) => name === chosen) ? chosen : "view";
  const props = { ...action, item, onClose, onBack: () => { action.setError(""); setStep("view"); } };

  if (step === "details") return <DetailsStep {...props} departments={can("employees.manage") ? departments : null} />;
  if (step === "salary") return <SalaryStep {...props} />;
  if (step === "end") return <EndStep {...props} />;
  if (step === "withdraw") {
    return (
      <TaskDialog
        {...props} danger title={tx("Withdraw this invitation?", "Отозвать это приглашение?")} action={tx("Yes, withdraw", "Да, отозвать")}
        onSubmit={() => void action.run(() => api.employments.withdraw(item.employment_id), tx("Invitation withdrawn.", "Приглашение отозвано."), onClose)}
      >
        <p>{item.display_name}</p>
      </TaskDialog>
    );
  }
  return (
    <Dialog title={personName(item, tx, personLabel)} busy={action.busy} onClose={onClose}>
      <div className="grid gap-5 px-5 py-5 sm:px-6">
        <Facts items={[
          [tx("Status", "Статус"), <StatusBadge key="status" status={item.employment_status} text={employmentStatusText(item.employment_status, locale)} />],
          [tx("Department", "Отдел"), item.department_name || tx("No department", "Без отдела")],
          [tx("First day", "Первый день"), formatDay(item.start_date, locale)],
          [tx("Last day", "Последний день"), item.end_date && formatDay(item.end_date, locale)],
          [tx("Employee number", "Табельный номер"), item.external_employee_id],
          [tx("Access to the company", "Доступ к компании"), item.company_role && roleText(item.company_role, null, locale).split(",")[0]],
          [payLabel(item, locale), can("salary.view") && <span className="numbers">{payText(item, locale)}</span>],
        ]} />
        {working && item.is_you && can("salary.edit") && (
          <p className="text-label text-ink-soft">{tx("Only another owner can change your salary.", "Вашу зарплату может изменить только другой владелец.")}</p>
        )}
        <ErrorNote text={action.error} />
        {steps.length > 0 && (
          <ul className="divide-y divide-border rounded-control border border-border-strong">
            {steps.map(([name, text]) => (
              <li key={name}>
                <button type="button" onClick={() => setStep(name)} className={`flex min-h-11 w-full items-center justify-between gap-3 px-4 py-2 text-left text-body font-semibold hover:bg-cream ${name === "end" || name === "withdraw" ? "text-danger" : ""}`}>
                  {text}<ChevronRight size={16} aria-hidden="true" className="shrink-0" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Dialog>
  );
}

export const personName = (item: EmployerEmployee, tx: (en: string, ru: string) => string, label: (name?: string | null) => string) =>
  `${label(item.display_name) || tx("Employee", "Сотрудник")}${item.is_you ? ` (${tx("you", "вы")})` : ""}`;

function SalaryStep({ item, setError, run, ...task }: StepProps) {
  const tx = useText();
  const pay = usePay(item);
  function save() {
    const terms = pay.read(setError);
    if (terms) void run(() => api.salary.updatePay(item.salary_profile_id!, terms), tx("Salary updated.", "Зарплата обновлена."), task.onClose);
  }
  return (
    <TaskDialog {...task} title={tx("Edit salary", "Изменить зарплату")} action={tx("Save", "Сохранить")} onSubmit={save}>
      <p className="font-semibold">{item.display_name}</p>
      <PayFields pay={pay} first />
      <p className="text-label text-ink-soft">{pay.type !== (item.pay_type ?? "monthly")
        ? tx("Earned pay of the whole current month is counted in the new way at once.", "Заработок за весь текущий месяц сразу считается по-новому.")
        : pay.type === "hourly"
          ? tx("The new rate is for shifts added from now on. Shifts already added keep their rate.", "Новая ставка действует для смен, добавленных с этого момента. У добавленных раньше ставка не меняется.")
          : tx("The new salary applies to the whole current pay period.", "Новая зарплата применяется ко всему текущему периоду.")}</p>
    </TaskDialog>
  );
}

/** `departments` is null for managers: moving people is the owner's decision. */
function DetailsStep({ item, departments, run, ...task }: StepProps & { departments: CompanyDepartment[] | null }) {
  const tx = useText();
  const [name, setName] = useState(item.display_name ?? "");
  const [number, setNumber] = useState(item.external_employee_id ?? "");
  const [department, setDepartment] = useState(item.department_id ?? "");
  const save = () => void run(
    () => api.employments.edit(item.employment_id, {
      // The field may show the invited email: only a name someone typed is saved.
      ...(name.trim() !== (item.display_name ?? "") && { display_name: name.trim() }), external_employee_id: number.trim(), ...(departments && { department_id: department || null }),
    }),
    tx("Employee details saved.", "Данные сотрудника сохранены."), task.onClose,
  );
  return (
    <TaskDialog {...task} title={tx("Edit details", "Изменить данные")} action={tx("Save", "Сохранить")} onSubmit={save}>
      <label className={labelText}>{tx("Full name", "Имя и фамилия")}<input data-first className={field} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className={labelText}>{tx("Employee number", "Табельный номер")}<input className={field} maxLength={60} value={number} onChange={(e) => setNumber(e.target.value)} /></label>
      {departments && <DepartmentSelect label={tx("Department", "Отдел")} none={tx("No department", "Без отдела")} value={department} departments={departments} onChange={setDepartment} />}
    </TaskDialog>
  );
}

function EndStep({ item, run, ...task }: StepProps) {
  const tx = useText();
  const locale = useLocale();
  const [day, setDay] = useState(todayInput);
  const [keep, setKeep] = useState(false);
  return (
    <TaskDialog
      {...task} danger title={tx("End employment?", "Завершить работу?")} action={tx("End employment", "Завершить работу")}
      onSubmit={() => void run(
        () => api.employments.end(item.employment_id, { last_day: day, keep_owner_access: keep }),
        (result) => [
          tx("Employment ended.", "Работа завершена."),
          result.cancelled_requests && tx(`Requests cancelled: ${result.cancelled_requests}.`, `Отменено запросов: ${result.cancelled_requests}.`),
          result.unpaid_requests && tx(`Still to be paid: ${formatMinorAsTenge(result.unpaid_amount_minor, locale)}.`, `Осталось выплатить: ${formatMinorAsTenge(result.unpaid_amount_minor, locale)}.`),
          result.access_removed && tx("Company access removed.", "Доступ к компании закрыт."),
        ].filter(Boolean).join(" "),
        task.onClose,
      )}
    >
      <p className="font-semibold">{item.display_name}</p>
      <ul className="list-disc space-y-1 pl-5 text-ink-soft">
        <li>{tx("It takes effect now and cannot be undone.", "Вступает в силу сразу, отменить нельзя.")}</li>
        <li>{tx("Requests waiting for a decision are cancelled.", "Запросы, ожидающие решения, будут отменены.")}</li>
        <li>{tx("Approved requests still have to be paid.", "Одобренные запросы всё равно нужно выплатить.")}</li>
        {item.company_role === "manager" && <li>{tx("Their manager access will be removed.", "Доступ менеджера будет закрыт.")}</li>}
        <li>{tx("All records are kept.", "Все записи сохранятся.")}</li>
      </ul>
      <label className={labelText}>{tx("Last working day", "Последний рабочий день")}
        <input data-first className={field} type="date" max={todayInput()} value={day} onChange={(e) => setDay(e.target.value)} required />
      </label>
      {item.company_role === "owner" && (
        <label className="flex items-center gap-2.5">
          <input type="checkbox" className="h-5 w-5 shrink-0 accent-orange-dark" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
          {tx("Stay an owner of the company in ARQAU", "Оставить владельцем компании в ARQAU")}
        </label>
      )}
    </TaskDialog>
  );
}
