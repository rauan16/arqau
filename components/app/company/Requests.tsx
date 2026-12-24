"use client";

import { useState } from "react";
import { api, type CompanyMembership } from "@/lib/api";
import { employmentStatusText, errorText, formatDay, requestStatusText } from "@/lib/appText";
import { useCompany } from "@/lib/company-context";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import { EmptyNote, ErrorNote, field, labelText, PageHeader, panel, RefreshButton, smallButton, smallPrimary, StatusBadge, SuccessNote } from "../ui";
import { Confirm, PAGE, ShowMore, useCompanyGate } from "./shared";

const read = ({ employer }: CompanyMembership) => api.employers.listRequests(employer.id);

export function CompanyRequestsPage() {
  const tx = useText();
  const locale = useLocale();
  const { company, can, data: requests, loading, error: loadError, load } = useCompany(read);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [shown, setShown] = useState(PAGE);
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

  const gate = useCompanyGate({ loading, error: loadError, company, onRetry: () => void load() });
  if (gate) return gate;
  const wanted = query.trim().toLowerCase();
  const found = (requests ?? []).filter((item) =>
    (!status || item.status === status) && (!wanted || (item.employee_name ?? "").toLowerCase().includes(wanted)));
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
          {requests.length > 0 && (
            <div className="mb-2 grid gap-3 sm:grid-cols-2">
              <label className={labelText}>{tx("Employee", "Сотрудник")}<input className={field} type="search" value={query} onChange={(e) => { setQuery(e.target.value); setShown(PAGE); }} /></label>
              <label className={labelText}>{tx("Status", "Статус")}
                <select className={field} value={status} onChange={(e) => { setStatus(e.target.value); setShown(PAGE); }}>
                  <option value="">{tx("All", "Все")}</option>
                  {["pending", "approved", "paid", "rejected", "cancelled"].map((value) => <option key={value} value={value}>{requestStatusText(value, locale)}</option>)}
                </select>
              </label>
            </div>
          )}
          {found.length === 0 && <EmptyNote>{requests.length ? tx("Nothing matches these filters.", "По этим условиям ничего нет.") : tx("No requests yet.", "Запросов пока нет.")}</EmptyNote>}
          <ul className="divide-y divide-ink/[0.07]">
            {found.slice(0, shown).map((item) => (
              <li key={item.id} className="py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[15px] font-bold">{item.employee_name || tx("Employee", "Сотрудник")}</p>
                    <p className="mt-0.5 text-[12px] text-ink-soft">{[
                      formatDay(item.created_at, locale), item.department_name,
                      item.employment_status === "ended" && employmentStatusText("ended", locale), item.rejection_reason,
                    ].filter(Boolean).join(" · ")}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <StatusBadge status={item.status} text={requestStatusText(item.status, locale)} />
                    <span className="text-[18px] font-extrabold numbers">{formatMinorAsTenge(item.amount_minor, locale)}</span>
                  </div>
                </div>
                {item.is_own_request && (item.status === "pending" || item.status === "approved") ? (
                  <p className="mt-2 text-[13px] text-ink-soft">{tx("This is your own request. Another administrator must handle it.", "Это ваш собственный запрос. Его должен обработать другой администратор.")}</p>
                ) : open?.id === item.id ? (
                  <Confirm
                    title={{
                      approve: tx("Approve this request?", "Одобрить этот запрос?"),
                      reject: tx("Reject this request?", "Отклонить этот запрос?"),
                      paid: tx("Have you already sent this money to the employee?", "Вы уже отправили эти деньги сотруднику?"),
                    }[open.action]}
                    action={{ approve: tx("Yes, approve", "Да, одобрить"), reject: tx("Yes, reject", "Да, отклонить"), paid: tx("Yes, mark as paid", "Да, отметить") }[open.action]}
                    busy={busy} danger={open.action === "reject"} onConfirm={() => void confirm()} onCancel={() => setOpen(null)}
                  >
                    {open.action === "reject" && (
                      <label className={`${labelText} mt-3`}>{tx("Reason, shown to the employee (optional)", "Причина, её увидит сотрудник (необязательно)")}
                        <input className={field} maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
                      </label>
                    )}
                  </Confirm>
                ) : (
                  <div className="mt-3 flex gap-2 empty:hidden">
                    {can("requests.decide") && item.status === "pending" && <button type="button" onClick={() => start(item.id, "approve")} className={smallPrimary}>{tx("Approve", "Одобрить")}</button>}
                    {can("requests.decide") && item.status === "pending" && <button type="button" onClick={() => start(item.id, "reject")} className={smallButton}>{tx("Reject", "Отклонить")}</button>}
                    {can("requests.pay") && item.status === "approved" && <button type="button" onClick={() => start(item.id, "paid")} className={smallButton}>{tx("Mark as paid", "Отметить как выплаченный")}</button>}
                  </div>
                )}
              </li>
            ))}
          </ul>
          <ShowMore left={found.length - shown} onClick={() => setShown(shown + PAGE)} />
        </section>
      )}
    </div>
  );
}
