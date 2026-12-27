"use client";

import { Wallet } from "lucide-react";
import Link from "next/link";
import { type EWAResultResponse, type WageAccessRequest } from "@/lib/api";
import { hoursText, reasonText, requestStatusText } from "@/lib/appText";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import { IconTile } from "../tones";
import { panel, smallPrimary, StatusBadge } from "../ui";

/** Wages that may be asked for early. Not money in hand, so it never joins the figures of the month. */
export default function EarlyAccess({ wages, latest }: { wages: EWAResultResponse; latest?: WageAccessRequest }) {
  const tx = useText();
  const locale = useLocale();
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale);
  const employed = !wages.eligibility_reasons.includes("NO_EMPLOYMENT");
  const facts = [
    `${tx("Earned this pay period", "Заработано за период")}: ${fmt(wages.earned_amount_minor)}`,
    wages.pay_type === "hourly" && `${tx("approved shifts", "подтверждённые смены")}: ${hoursText(wages.approved_minutes ?? 0, locale)}`,
    !!wages.waiting_shifts && `${tx("shifts waiting for approval", "смен ждут подтверждения")}: ${wages.waiting_shifts}`,
    wages.reserved_amount_minor > 0 && `${tx("in open requests", "в открытых запросах")}: ${fmt(wages.reserved_amount_minor)}`,
    wages.paid_amount_minor > 0 && `${tx("already paid", "уже выплачено")}: ${fmt(wages.paid_amount_minor)}`,
  ].filter(Boolean).join(", ");

  return (
    <section aria-label={tx("Early access to wages", "Досрочный доступ к зарплате")} className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
        <div className="flex min-w-0 gap-4">
          <IconTile icon={Wallet} tone="orange" />
          <div className="min-w-0">
          <h2 className="text-title font-bold">{tx("Early access to wages", "Досрочный доступ к зарплате")}</h2>
          {employed && <p className="mt-1 text-figure font-bold numbers">{fmt(wages.available_amount_minor)}</p>}
          {employed && <p className="mt-1 text-label text-ink-soft numbers">{facts}</p>}
          {wages.eligibility_reasons.length > 0 && <p className="mt-1 text-body">{wages.eligibility_reasons.map((code) => reasonText(code, locale)).join(" ")}</p>}
          {employed && <p className="mt-1 text-label text-ink-soft">{tx("Not included in what you can spend until it is paid and recorded as income.", "Не входит в сумму, которую можно потратить, пока не выплачено и не записано как доход.")}</p>}
          </div>
        </div>
        {wages.can_request_withdrawal && <Link href="/dashboard/get-money" className={smallPrimary}>{tx("Request early access", "Запросить досрочно")}</Link>}
      </div>
      {latest && (
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border pt-4 text-body">
          <span>{tx("Latest request", "Последний запрос")}: <b className="numbers">{fmt(latest.amount_minor)}</b></span>
          <StatusBadge status={latest.status} text={requestStatusText(latest.status, locale)} />
          <Link href="/dashboard/history" className="inline-flex min-h-11 items-center text-label font-semibold text-orange-dark hover:underline sm:ml-auto">{tx("All requests", "Все запросы")}</Link>
        </div>
      )}
    </section>
  );
}
