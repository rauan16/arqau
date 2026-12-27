"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { api, type CompanyMembership, type CompanyShift } from "@/lib/api";
import { formatShiftDay, hoursText, shiftStatusText } from "@/lib/appText";
import { useCompany } from "@/lib/company-context";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import { SHIFT_TONE } from "../MyShifts";
import { usePersonLabel } from "../samplePeople";
import { ShiftFields, useShift } from "../ShiftFields";
import { EmptyNote, ErrorNote, field, labelText, PageHeader, panel, RefreshButton, smallButton, smallPrimary, StatusBadge, Toast } from "../ui";
import { Facts, ShowMore, TaskDialog, useAction, useCompanyGate } from "./shared";

const read = ({ employer }: CompanyMembership) => api.shifts.list(employer.id);
const SHOWN = 20;

/** Worked hours of people paid by the hour. What is approved here is what they have earned. */
export function CompanyShiftsPage() {
  const tx = useText();
  const locale = useLocale();
  const personLabel = usePersonLabel();
  const { company, can, data, loading, error: loadError, load } = useCompany(read);
  const { busy, error, setError, message, clear, run, list } = useAction(load);
  const [task, setTask] = useState<"add" | { reject: string } | null>(null);
  const [shown, setShown] = useState(SHOWN);

  const gate = useCompanyGate({ loading, error: loadError, company, onRetry: () => void load() });
  if (gate || !company) return gate;
  const items = data?.items ?? [];
  const pay = can("salary.view");
  const departments = new Set(items.map((item) => item.department_name)).size > 1;
  const close = () => { setError(""); setTask(null); };
  const rejecting = typeof task === "object" && task && items.find((item) => item.id === task.reject);
  const waiting = items.filter((item) => item.status === "waiting");
  const decided = items.filter((item) => item.status !== "waiting");
  const groups = ([
    ["waiting", tx("To confirm", "Ждут подтверждения"), waiting],
    ["decided", tx("Decided this month", "Решённые за месяц"), decided],
  ] as const).filter(([, , rows]) => rows.length);

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader
        title={tx("Shifts", "Смены")}
        text={tx("For people paid by the hour. An approved shift adds its hours to what the person has earned.", "Для сотрудников с почасовой оплатой. Часы подтверждённой смены добавляются к заработку.")}
      >
        <div className="flex flex-wrap gap-2">
          {!!data?.people.length && <button type="button" onClick={() => { clear(); setTask("add"); }} className={smallPrimary}><Plus size={15} /> {tx("Add a shift", "Добавить смену")}</button>}
          <RefreshButton onClick={() => void load()} />
        </div>
      </PageHeader>
      <ErrorNote text={loadError} onRetry={() => void load()} />
      <ErrorNote text={task ? "" : error} />
      {data && (
        <section ref={list} tabIndex={-1} aria-label={tx("Shifts", "Смены")} className={`${panel} outline-none`}>
          {items.length === 0 ? (
            <EmptyNote>{data.people.length
              ? tx("No shifts this month yet. Add one, or wait for an employee to add theirs.", "В этом месяце смен пока нет. Добавьте смену сами или дождитесь записи сотрудника.")
              : pay
                ? tx("Nobody is paid by the hour yet. Choose “By the hour” when you invite a person or edit their salary.", "Почасовой оплаты пока ни у кого нет. Выберите «По часам» в приглашении или при изменении зарплаты.")
                : tx("Nobody in your department is paid by the hour.", "В вашем отделе ни у кого нет почасовой оплаты.")}</EmptyNote>
          ) : (
            <table className="ui-records">
              <thead><tr>
                <th scope="col">{tx("Employee", "Сотрудник")}</th>
                {departments && <th scope="col">{tx("Department", "Отдел")}</th>}
                <th scope="col">{tx("Day", "День")}</th>
                <th scope="col"><span className="block text-right">{tx("Paid hours", "Часы")}</span></th>
                {pay && <th scope="col"><span className="block text-right">{tx("Amount", "Сумма")}</span></th>}
                <th scope="col"><span className="sr-only">{tx("Action or status", "Действие или статус")}</span></th>
              </tr></thead>
              {groups.map(([name, title, rows]) => (
                <tbody key={name}>
                  <tr className="max-md:!pt-6">
                    <th scope="rowgroup" colSpan={3 + Number(departments) + Number(pay)} className="md:!pb-2 md:!pt-6">
                      <span className="flex items-center gap-2.5"><span className="text-title font-bold">{title}</span>
                        <span className={`rounded-full px-2 text-label font-semibold numbers ${name === "waiting" ? "bg-orange text-ink" : "bg-cream-soft"}`}>{rows.length}</span></span>
                    </th>
                    <td />
                  </tr>
                  {(name === "decided" ? rows.slice(0, shown) : rows).map((item) => (
                    <tr key={item.id}>
                      <td className="font-semibold [overflow-wrap:anywhere]">{personLabel(item.employee_name)}</td>
                      {departments && <td className="max-md:hidden">{item.department_name || "—"}</td>}
                      <td className="text-ink-soft numbers max-md:col-start-1 max-md:text-caption md:whitespace-nowrap">{formatShiftDay(item.work_date, locale)}{departments && item.department_name && <span className="md:hidden">, {item.department_name}</span>}</td>
                      <td className="whitespace-nowrap font-semibold numbers max-md:col-start-2 max-md:row-start-1"><span className="block text-right">{hoursText(item.minutes, locale)}</span></td>
                      {pay && <td className="whitespace-nowrap numbers max-md:col-start-2 max-md:row-start-2"><span className="block text-right">{formatMinorAsTenge(item.amount_minor ?? 0, locale)}</span></td>}
                      <td className="max-md:col-span-2 max-md:mt-2 md:w-px">
                        {item.is_own && item.status === "waiting" ? (
                          <span className="block text-caption text-ink-soft md:w-44">{tx("Your own shift. Another administrator confirms it.", "Ваша смена. Её подтвердит другой администратор.")}</span>
                        ) : (
                          <span className="flex items-center gap-2 md:justify-end">
                            {item.status === "waiting" ? can("shifts.decide") && (
                              <>
                                <button type="button" disabled={busy} className={`${smallButton} max-md:flex-1 max-md:justify-center`} onClick={() => void run(() => api.shifts.approve(item.id), tx("Shift approved. It is now part of the earned pay.", "Смена подтверждена и учтена в заработке."))}>{tx("Approve", "Подтвердить")}</button>
                                <button type="button" disabled={busy} className={`${smallButton} text-danger max-md:flex-1 max-md:justify-center`} onClick={() => { clear(); setTask({ reject: item.id }); }}>{tx("Reject", "Отклонить")}</button>
                              </>
                            ) : (
                              <>
                                <StatusBadge status={SHIFT_TONE[item.status]} text={shiftStatusText(item.status, locale)} />
                                {item.status === "approved" && !item.is_own && can("shifts.decide") && (
                                  <button type="button" disabled={busy} className="inline-flex min-h-11 items-center px-2 text-label font-semibold text-ink-soft hover:text-danger hover:underline" onClick={() => { clear(); setTask({ reject: item.id }); }}>{tx("Undo", "Отменить")}</button>
                                )}
                              </>
                            )}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          )}
          <ShowMore left={decided.length - shown} onClick={() => setShown(shown + 50)} />
        </section>
      )}
      {task === "add" && data && <AddShift companyId={company.id} people={data.people} busy={busy} error={error} setError={setError} run={run} onClose={close} />}
      {rejecting && <RejectShift item={rejecting} busy={busy} error={error} run={run} onClose={close} />}
      <Toast text={message} onClose={clear} />
    </div>
  );
}

type Action = Pick<ReturnType<typeof useAction>, "busy" | "error" | "run"> & { onClose: () => void };

function AddShift({ companyId, people, setError, run, ...task }: Action & {
  companyId: string; people: { employment_id: string; name: string }[]; setError: (text: string) => void;
}) {
  const tx = useText();
  const personLabel = usePersonLabel();
  const shift = useShift();
  const [person, setPerson] = useState(people.length === 1 ? people[0].employment_id : "");
  function save() {
    const data = shift.read(setError);
    if (data) void run(() => api.shifts.add(companyId, { employment_id: person, ...data }), tx("Shift added and approved.", "Смена добавлена и подтверждена."), task.onClose);
  }
  return (
    <TaskDialog {...task} title={tx("Add a shift", "Добавить смену")} action={tx("Add", "Добавить")} onSubmit={save}>
      <label className={labelText}>{tx("Employee", "Сотрудник")}
        <select data-first className={field} value={person} onChange={(e) => setPerson(e.target.value)} required>
          <option value="">{tx("Choose", "Выберите")}</option>
          {people.map((item) => <option key={item.employment_id} value={item.employment_id}>{personLabel(item.name)}</option>)}
        </select>
      </label>
      <ShiftFields shift={shift} />
      <p className="text-label text-ink-soft">{tx("You record it, so it counts at once.", "Вы вносите её сами, поэтому она учитывается сразу.")}</p>
    </TaskDialog>
  );
}

function RejectShift({ item, run, ...task }: Action & { item: CompanyShift }) {
  const tx = useText();
  const locale = useLocale();
  const personLabel = usePersonLabel();
  return (
    <TaskDialog
      {...task} danger title={tx("Reject this shift?", "Отклонить эту смену?")} action={tx("Yes, reject", "Да, отклонить")}
      onSubmit={() => void run(() => api.shifts.reject(item.id), tx("Shift rejected.", "Смена отклонена."), task.onClose)}
    >
      <Facts items={[
        [tx("Employee", "Сотрудник"), personLabel(item.employee_name)],
        [tx("Day", "День"), formatShiftDay(item.work_date, locale)],
        [tx("Paid hours", "Часы"), hoursText(item.minutes, locale)],
      ]} />
      <p className="text-ink-soft">{item.status === "approved"
        ? tx("Its hours are taken out of the earned pay. Early-pay requests already made do not change. To correct the hours, add the shift again.", "Её часы уйдут из заработка. Уже отправленные запросы на выплату не изменятся. Чтобы исправить часы, добавьте смену заново.")
        : tx("It will not count as earned pay. The employee sees that it was rejected and can add a corrected one.", "Она не войдёт в заработок. Сотрудник увидит отказ и сможет добавить исправленную.")}</p>
    </TaskDialog>
  );
}
