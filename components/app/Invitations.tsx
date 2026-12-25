"use client";

import { useCallback, useEffect, useState } from "react";
import { Building2 } from "lucide-react";
import { api, type EmploymentInvitation, type InvitationTerms } from "@/lib/api";
import { errorText, formatDay } from "@/lib/appText";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import { Confirm } from "./company/shared";
import { ErrorNote, smallButton, smallPrimary } from "./ui";

/** An offer sent by email, or one made before invitations went by email. */
type Offer = InvitationTerms | EmploymentInvitation;
const idOf = (item: Offer) => ("invitation_id" in item ? item.invitation_id : item.employment_id);

/** Employer offers waiting for the employee's answer. Renders nothing without any. */
export default function Invitations({ onChange }: { onChange?: () => void }) {
  const tx = useText();
  const locale = useLocale();
  const [items, setItems] = useState<Offer[]>([]);
  const [busy, setBusy] = useState(false);
  const [declining, setDeclining] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [byEmail, earlier] = await Promise.all([api.invitations.mine(), api.employments.invitations()]);
      setItems([...byEmail, ...earlier]);
      setError("");
    } catch (e) {
      setError(errorText(e, locale));
    }
  }, [locale]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  async function answer(item: Offer, accept: boolean) {
    setBusy(true);
    try {
      if ("invitation_id" in item) {
        await (accept ? api.invitations.accept : api.invitations.decline)({ invitation_id: item.invitation_id });
      } else {
        await (accept ? api.employments.accept : api.employments.decline)(item.employment_id);
      }
      await load();
      onChange?.();
    } catch (e) {
      setError(errorText(e, locale));
    } finally {
      setBusy(false);
      setDeclining("");
    }
  }

  if (!items.length && !error) return null;
  return (
    <div className="space-y-3">
      <ErrorNote text={error} onRetry={() => void load()} />
      {items.map((item) => (
        <section key={idOf(item)} className="rounded-panel border border-orange/30 bg-orange-soft p-5">
          <h2 className="flex items-center gap-2 text-title font-bold">
            <Building2 size={18} className="text-orange" />
            {tx(`${item.employer_name} invites you as an employee`, `«${item.employer_name}» приглашает вас как сотрудника`)}
          </h2>
          <p className="mt-2 text-label leading-relaxed text-ink-soft">
            {tx("Monthly salary", "Зарплата в месяц")}:{" "}
            <b className="text-ink">{item.monthly_salary_amount_minor ? formatMinorAsTenge(item.monthly_salary_amount_minor, locale) : "—"}</b>
            {" · "}
            {tx("Start date", "Дата начала")}: <b className="text-ink">{formatDay(item.start_date, locale)}</b>
          </p>
          <p className="mt-1 text-label leading-relaxed text-ink-soft">
            {tx(
              "If you accept, this employer can see your early-access requests. Your transactions, budgets and chats stay private.",
              "После согласия работодатель будет видеть ваши запросы на досрочную выплату. Операции, бюджеты и переписка остаются личными.",
            )}
          </p>
          {declining === idOf(item) ? (
            <Confirm
              danger busy={busy}
              title={tx(`Decline the invitation from ${item.employer_name}?`, `Отклонить приглашение от «${item.employer_name}»?`)}
              action={busy ? tx("Declining…", "Отклоняю…") : tx("Yes, decline", "Да, отклонить")}
              onConfirm={() => void answer(item, false)} onCancel={() => setDeclining("")}
            />
          ) : <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => void answer(item, true)} className={smallPrimary}>{tx("Accept", "Принять")}</button>
            <button type="button" disabled={busy} onClick={() => setDeclining(idOf(item))} className={smallButton}>{tx("Decline", "Отклонить")}</button>
          </div>}
        </section>
      ))}
    </div>
  );
}
