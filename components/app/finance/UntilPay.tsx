"use client";

import { CalendarClock, FileUp } from "lucide-react";
import { type ReserveAdvice } from "@/lib/api";
import { formatDay } from "@/lib/appText";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import { smallButton } from "../ui";

/** What has to last until the next pay, and the reserve that makes it last. Counted on the server. */
export default function UntilPay({ advice, automatic, busy, onAutomatic, onStatement }: {
  advice: ReserveAdvice; automatic: boolean; busy: boolean; onAutomatic: (on: boolean) => void; onStatement: () => void;
}) {
  const tx = useText();
  const locale = useLocale();
  const fmt = (minor: number | null) => formatMinorAsTenge(minor ?? 0, locale);
  const day = formatDay(advice.next_pay, locale);
  const ready = advice.status === "ready";

  return (
    <section aria-label={tx("Until the next pay", "До следующей зарплаты")} className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-5 xl:col-span-2">
      <div className="flex min-w-0 flex-1 basis-80 gap-3">
        <CalendarClock size={18} className="mt-0.5 shrink-0 text-ink-soft" />
        <div className="min-w-0 text-body">
          <h3 className="font-semibold">{ready ? tx(`Until the next pay on ${day}`, `До следующей зарплаты ${day}`) : tx("Reserve until the next pay", "Резерв до следующей зарплаты")}</h3>
          {ready ? (
            <p className="mt-1 text-ink-soft">
              {tx(`Going by your past months, keep about ${fmt(advice.need_minor)}. `, `По прошлым месяцам до неё стоит сохранить около ${fmt(advice.need_minor)}. `)}
              {advice.reserve_minor === 0
                ? tx("Your bills and budgets already cover it, so no other reserve is needed.", "Счета и бюджеты уже покрывают эту сумму, другой резерв не нужен.")
                : advice.covered_minor === 0
                  ? tx(`So the reserve is ${fmt(advice.reserve_minor)}.`, `Поэтому резерв: ${fmt(advice.reserve_minor)}.`)
                  : tx(`Bills and budgets cover ${fmt(advice.covered_minor)}, so the reserve is ${fmt(advice.reserve_minor)}.`, `Счета и бюджеты покрывают ${fmt(advice.covered_minor)}, поэтому резерв: ${fmt(advice.reserve_minor)}.`)}
              {" "}{automatic
                ? tx("ARQAU recalculates it every day.", "ARQAU пересчитывает его каждый день.")
                : advice.safe_to_spend_minor !== null && tx(`With it, safe to spend would be ${fmt(advice.safe_to_spend_minor)}.`, `С ним можно будет потратить ${fmt(advice.safe_to_spend_minor)}.`)}
            </p>
          ) : (
            <p className="mt-1 text-ink-soft">
              {advice.status === "too_short"
                ? tx("ARQAU can suggest it once it sees three full months of income and expenses.", "ARQAU подскажет его, когда увидит доходы и расходы за три полных месяца.")
                : tx("Your records do not show a pay that comes on about the same day every month, so ARQAU does not guess.", "В записях не видно зарплаты, которая приходит примерно в один и тот же день, поэтому ARQAU не гадает.")}
              {automatic && ` ${tx("Until then the reserve you entered is used.", "До этого действует резерв, который вы ввели.")}`}
            </p>
          )}
        </div>
      </div>
      {automatic
        ? <button type="button" disabled={busy} onClick={() => onAutomatic(false)} className={smallButton}>{tx("Set it by hand", "Задать вручную")}</button>
        : ready
          ? <button type="button" disabled={busy} onClick={() => onAutomatic(true)} className={smallButton}>{tx("Keep it automatic", "Считать автоматически")}</button>
          : advice.status === "too_short" && <button type="button" onClick={onStatement} className={smallButton}><FileUp size={15} /> {tx("Upload a statement", "Загрузить выписку")}</button>}
    </section>
  );
}
