"use client";

import { useState } from "react";
import { api, type CompanyMembership, type WageAccessRequestRead } from "@/lib/api";
import { employmentStatusText, formatDay, formatDeadline, requestStatusText } from "@/lib/appText";
import { useCompany } from "@/lib/company-context";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import Dialog from "../Dialog";
import { usePersonLabel } from "../samplePeople";
import { EmptyNote, ErrorNote, field, labelText, PageHeader, panel, RefreshButton, smallButton, smallPrimary, StatusBadge, Toast } from "../ui";
import { Facts, openRow, PAGE, ShowMore, TaskDialog, useAction, useCompanyGate } from "./shared";

const read = ({ employer }: CompanyMembership) => api.employers.listRequests(employer.id);

type Decision = "approve" | "reject" | "paid";
type Open = { id: string; step: "view" | Decision; fromDetails?: boolean } | null;

const group = (item: WageAccessRequestRead) => (item.status === "pending" ? "decide" : item.status === "approved" ? "pay" : "closed");

export function CompanyRequestsPage() {
  const tx = useText();
  const locale = useLocale();
  const personLabel = usePersonLabel();
  const { company, can, data: requests, loading, error: loadError, load } = useCompany(read);
  const { busy, error, setError, message, clear, run, list } = useAction(load);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [department, setDepartment] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [task, setTask] = useState<Open>(null);
  const [reason, setReason] = useState("");

  const gate = useCompanyGate({ loading, error: loadError, company, onRetry: () => void load() });
  if (gate || !company) return gate;
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale);
  const all = requests ?? [];
  const wanted = query.trim().toLowerCase();
  const departments = [...new Set(all.map((item) => item.department_name ?? ""))].sort((a, b) => a.localeCompare(b, locale));
  const found = all.filter((item) =>
    (!status || item.status === status)
    && (!department || (item.department_name ?? "") === (department === "none" ? "" : department.slice(1)))
    && (!wanted || personLabel(item.employee_name).toLowerCase().includes(wanted)));

  const open = (next: Open) => { clear(); setReason(""); setTask(next); };
  const close = () => { setError(""); setTask(null); };
  /** What the viewer may do with a request now. Nobody handles their own. */
  const choices = (item: WageAccessRequestRead): Decision[] => {
    if (item.is_own_request) return [];
    if (item.status === "pending") return can("requests.decide") ? ["approve", "reject"] : [];
    return item.status === "approved" && can("requests.pay") ? ["paid"] : [];
  };
  const label = { approve: tx("Approve", "Одобрить"), reject: tx("Reject", "Отклонить"), paid: tx("Mark as paid", "Отметить выплату") };
  const pays = can("requests.pay");
  /** Why the viewer has no buttons on a request that is still open. */
  const note = (item: WageAccessRequestRead) => {
    if (item.status === "approved" && !pays) return tx("The owner pays it and marks it as paid.", "Выплачивает и отмечает владелец.");
    return item.is_own_request && group(item) !== "closed"
      && tx("Your own request. Another administrator must handle it.", "Ваш собственный запрос. Его должен обработать другой администратор.");
  };

  function send(item: WageAccessRequestRead, step: Decision) {
    const change = {
      approve: () => api.employers.approveRequest(company!.id, item.id),
      reject: () => api.employers.rejectRequest(company!.id, item.id, reason.trim() || undefined),
      paid: () => api.employers.recordExternalPayout(company!.id, item.id),
    }[step];
    void run(change, {
      approve: pays
        ? tx("Request approved. Pay the employee, then mark it as paid.", "Запрос одобрен. Выплатите деньги сотруднику и отметьте выплату.")
        : tx("Request approved. The owner pays it.", "Запрос одобрен. Выплатит его владелец."),
      reject: tx("Request rejected.", "Запрос отклонён."),
      paid: tx("Marked as paid. ARQAU did not transfer any money.", "Отмечено как выплаченное. ARQAU деньги не переводил."),
    }[step], close);
  }

  const groups = (["decide", "pay", "closed"] as const)
    .map((name) => ({ name, items: found.filter((item) => group(item) === name) }))
    .filter(({ items }) => items.length);
  const closed = groups.find(({ name }) => name === "closed")?.items.length ?? 0;
  const current = task && all.find((item) => item.id === task.id);
  // The request may have changed while the dialog was open, for example after a refusal by the server.
  const step = current && task.step !== "view" && choices(current).includes(task.step) ? task.step : "view";

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader
        title={tx("Early-access requests", "Запросы на досрочную выплату")}
        text={pays
          ? tx("ARQAU does not transfer money: you pay approved requests yourself, then mark them as paid.", "ARQAU не переводит деньги: одобренные запросы вы выплачиваете сами и затем отмечаете.")
          : tx("You decide on requests. The owner pays approved ones and marks them as paid. ARQAU does not transfer money.", "Вы принимаете решение. Одобренные запросы выплачивает и отмечает владелец. ARQAU не переводит деньги.")}
      >
        <RefreshButton onClick={() => void load()} />
      </PageHeader>
      <ErrorNote text={loadError} onRetry={() => void load()} />
      <ErrorNote text={current ? "" : error} />
      {requests && (
        <section ref={list} tabIndex={-1} aria-label={tx("Requests", "Запросы")} className={`${panel} outline-none`}>
          {all.length > 0 && (
            <div className="mb-5 grid gap-3 max-sm:grid-cols-2 sm:grid-flow-col sm:auto-cols-fr">
              <label className={`${labelText} max-sm:col-span-2`}>{tx("Employee", "Сотрудник")}<input className={field} type="search" value={query} onChange={(e) => { setQuery(e.target.value); setShown(PAGE); }} /></label>
              {departments.length > 1 && (
                <label className={labelText}>{tx("Department", "Отдел")}
                  <select className={field} value={department} onChange={(e) => { setDepartment(e.target.value); setShown(PAGE); }}>
                    <option value="">{tx("All", "Все")}</option>
                    {/* A prefix, so that a department called "none" is not mistaken for none. */}
                    {departments.map((name) => <option key={name} value={name ? `=${name}` : "none"}>{name || tx("No department", "Без отдела")}</option>)}
                  </select>
                </label>
              )}
              <label className={`${labelText} ${departments.length > 1 ? "" : "max-sm:col-span-2"}`}>{tx("Status", "Статус")}
                <select className={field} value={status} onChange={(e) => { setStatus(e.target.value); setShown(PAGE); }}>
                  <option value="">{tx("All", "Все")}</option>
                  {["pending", "approved", "paid", "rejected", "cancelled"].map((value) => <option key={value} value={value}>{requestStatusText(value, locale)}</option>)}
                </select>
              </label>
            </div>
          )}
          {found.length === 0 ? (
            <EmptyNote>{all.length ? tx("Nothing matches these filters.", "По этим условиям ничего нет.") : tx("No requests yet. When an employee asks for part of their pay early, it appears here.", "Запросов пока нет. Когда сотрудник попросит часть зарплаты раньше, запрос появится здесь.")}</EmptyNote>
          ) : (
            <table className="ui-records">
              <thead><tr>
                <th scope="col">{tx("Employee", "Сотрудник")}</th><th scope="col">{tx("Department", "Отдел")}</th><th scope="col">{tx("Requested", "Дата запроса")}</th>
                <th scope="col"><span className="block text-right">{tx("Amount", "Сумма")}</span></th>
                <th scope="col"><span className="sr-only">{tx("Action or status", "Действие или статус")}</span></th>
              </tr></thead>
              {groups.map(({ name, items }) => (
                <tbody key={name}>
                  <tr className="max-md:!pt-6">
                    <th scope="rowgroup" colSpan={3} className="md:!pb-2 md:!pt-6">
                      <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span className="text-title font-bold">{{ decide: tx("To decide", "Ждут решения"), pay: tx("Approved, to pay", "Одобрены, к выплате"), closed: tx("Closed", "Завершены") }[name]}</span>
                        <span className={`rounded-full px-2 text-label font-semibold numbers ${name === "decide" ? "bg-orange text-ink" : name === "pay" ? "bg-info-soft text-info" : "bg-cream-soft"}`}>{items.length}</span>
                      </span>
                    </th>
                    <td className="whitespace-nowrap font-semibold numbers max-md:self-center md:!pb-2 md:!pt-6">{name !== "closed" && <span className="block text-right">{fmt(items.reduce((sum, item) => sum + item.amount_minor, 0))}</span>}</td>
                    <td />
                  </tr>
                  {(name === "closed" ? items.slice(0, shown) : items).map((item) => (
                    <tr key={item.id} onClick={openRow}>
                      <td>
                        <button type="button" className="ui-record-name" aria-haspopup="dialog" onClick={() => open({ id: item.id, step: "view" })}>{personLabel(item.employee_name) || tx("Employee", "Сотрудник")}</button>
                        {item.employment_status === "ended" && <span className="block text-caption text-ink-soft">{employmentStatusText("ended", locale)}</span>}
                        {item.rejection_reason && <span className="block max-w-[22rem] text-caption text-ink-soft [overflow-wrap:anywhere]">{item.rejection_reason}</span>}
                      </td>
                      <td className={`max-md:hidden ${item.department_name ? "" : "text-ink-soft"}`}>{item.department_name || "—"}</td>
                      <td className="text-ink-soft numbers max-md:col-start-1 max-md:text-caption md:whitespace-nowrap">{item.department_name && <span className="md:hidden">{item.department_name}, </span>}{formatDeadline(item.created_at, locale)}</td>
                      <td className="whitespace-nowrap font-bold numbers max-md:col-start-2 max-md:row-start-1"><span className="block text-right">{fmt(item.amount_minor)}</span></td>
                      {name === "closed" ? (
                        <td className="max-md:col-span-2 md:w-px"><span className="flex whitespace-nowrap md:justify-end"><StatusBadge status={item.status} text={requestStatusText(item.status, locale)} /></span></td>
                      ) : (
                        <td className="max-md:col-span-2 max-md:mt-2 md:w-px">
                          {note(item) ? <span className="block text-caption text-ink-soft md:w-44">{note(item)}</span> : (
                            <span className="flex gap-2 max-md:*:flex-1 max-md:*:justify-center md:justify-end">
                              {choices(item).map((choice) => (
                                <button key={choice} type="button" disabled={busy} onClick={() => open({ id: item.id, step: choice })} className={`${smallButton} whitespace-nowrap ${choice === "reject" ? "text-danger" : ""}`}>{label[choice]}</button>
                              ))}
                            </span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          )}
          <ShowMore left={closed - shown} onClick={() => setShown(shown + PAGE)} />
        </section>
      )}

      {current && step === "view" && (
        <Dialog key="view" title={tx("Request", "Запрос")} busy={busy} onClose={close}>
          <div className="grid gap-5 px-5 py-5 sm:px-6">
            <Heading item={current} />
            <Facts items={[
              [tx("Status", "Статус"), <StatusBadge key="status" status={current.status} text={requestStatusText(current.status, locale)} />],
              [tx("Department", "Отдел"), current.department_name || tx("No department", "Без отдела")],
              [tx("Employment", "Работа"), current.employment_status && employmentStatusText(current.employment_status, locale)],
              [tx("Pay period", "Расчётный период"), current.pay_period_start && current.pay_period_end && `${formatDay(current.pay_period_start, locale)} – ${formatDay(current.pay_period_end, locale)}`],
              [tx("Reason for rejection", "Причина отказа"), current.rejection_reason],
            ]} />
            <Trail item={current} />
            {note(current) && <p className="text-label text-ink-soft">{note(current)}</p>}
            <ErrorNote text={error} />
          </div>
          {choices(current).length > 0 && (
            <div className="ui-dialog-actions">
              {[...choices(current)].reverse().map((choice) => (
                <button key={choice} type="button" disabled={busy} onClick={() => { setError(""); setTask({ id: current.id, step: choice, fromDetails: true }); }} className={choice === "reject" ? `${smallButton} text-danger` : smallPrimary}>{label[choice]}</button>
              ))}
            </div>
          )}
        </Dialog>
      )}
      {current && step !== "view" && (
        <TaskDialog
          key={step} busy={busy} error={error} danger={step === "reject"} onClose={close}
          onBack={task.fromDetails ? () => { setError(""); setTask({ id: current.id, step: "view" }); } : undefined}
          title={{
            approve: tx("Approve this request?", "Одобрить этот запрос?"),
            reject: tx("Reject this request?", "Отклонить этот запрос?"),
            paid: tx("Have you already sent this money?", "Вы уже отправили эти деньги?"),
          }[step]}
          action={{ approve: tx("Yes, approve", "Да, одобрить"), reject: tx("Yes, reject", "Да, отклонить"), paid: tx("Yes, mark as paid", "Да, отметить") }[step]}
          onSubmit={() => send(current, step)}
        >
          <Heading item={current} />
          {step === "reject" ? (
            <label className={labelText}>{tx("Reason, shown to the employee (optional)", "Причина, её увидит сотрудник (необязательно)")}
              <input data-first className={field} maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
            </label>
          ) : (
            <p className="text-ink-soft">{step === "approve"
              ? (pays ? tx("ARQAU does not transfer money. After approving, pay the employee yourself and mark the request as paid.", "ARQAU не переводит деньги. После одобрения выплатите их сотруднику сами и отметьте выплату.")
                : tx("ARQAU does not transfer money. After you approve, the owner pays the employee and marks the request as paid.", "ARQAU не переводит деньги. После одобрения владелец выплатит их сотруднику и отметит запрос."))
              : tx("ARQAU does not transfer money and cannot check the payment. It only records what you confirm here.", "ARQAU не переводит деньги и не может проверить выплату. Он только записывает то, что вы подтвердите.")}</p>
          )}
        </TaskDialog>
      )}
      <Toast text={message} onClose={clear} />
    </div>
  );
}

/** Whose money and how much: the same on every step, so nobody confirms the wrong one. */
function Heading({ item }: { item: WageAccessRequestRead }) {
  const tx = useText();
  const locale = useLocale();
  const personLabel = usePersonLabel();
  return (
    <div>
      <p className="text-page font-bold tracking-[-0.02em] numbers">{formatMinorAsTenge(item.amount_minor, locale)}</p>
      <p className="mt-1 text-lead font-semibold [overflow-wrap:anywhere]">{personLabel(item.employee_name) || tx("Employee", "Сотрудник")}</p>
    </div>
  );
}

function Trail({ item }: { item: WageAccessRequestRead }) {
  const tx = useText();
  const locale = useLocale();
  const steps = ([
    [tx("Requested", "Отправлен"), item.created_at],
    [tx("Approved", "Одобрен"), item.approved_at],
    [tx("Rejected", "Отклонён"), item.rejected_at],
    [tx("Cancelled", "Отменён"), item.cancelled_at],
    [tx("Marked as paid", "Отмечена выплата"), item.paid_at],
  ] as [string, string | null | undefined][]).filter(([, at]) => at);
  return (
    <ol aria-label={tx("History of the request", "История запроса")} className="border-l-2 border-orange pl-4">
      {steps.map(([text, at]) => (
        <li key={text} className="flex justify-between gap-4 py-1 text-body"><span className="font-medium">{text}</span><span className="text-ink-soft numbers">{formatDeadline(at!, locale)}</span></li>
      ))}
    </ol>
  );
}
