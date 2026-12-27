"use client";

import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import { SAMPLE_WAGES as W } from "@/lib/sampleMonth";

const DAYS = Array.from({ length: W.days }, (_, index) => index + 1);
/** On phones only these days keep their number. */
const LABELLED = [1, 5, 10, 15, 20, 26, 31];

/**
 * The signature of the page: one month of the sample employee, a cell for each day.
 * Two shifts on, two off, and payday at the end. `onOrange` draws it in ink.
 */
export default function MonthLine({ onOrange = false, height = "h-12 sm:h-14" }: { onOrange?: boolean; height?: string }) {
  const tx = useText();
  const worked = onOrange ? "bg-ink" : "bg-orange";
  const waiting = onOrange ? "border-2 border-ink" : "border-2 border-orange";
  const off = onOrange ? "bg-ink/10" : "bg-cream-soft";
  return (
    <div
      role="img" className="grid gap-px sm:gap-1" style={{ gridTemplateColumns: `repeat(${W.days}, minmax(0, 1fr)) minmax(0, 4fr)` }}
      aria-label={tx(
        `One month of the sample employee: ${W.approved.length} approved shifts, two on and two off, one more waiting for approval on the ${W.today}th, payday on the 1st of the next month.`,
        `Месяц сотрудника из примера: ${W.approved.length} подтверждённых смен, две через две, ещё одна ждёт подтверждения ${W.today}-го, зарплата 1-го числа следующего месяца.`,
      )}
    >
      {DAYS.map((day) => (
        <div key={day} className="min-w-0 text-center">
          <div className={`${height} rounded-[2px] ${W.approved.includes(day) ? worked : W.waiting.includes(day) ? waiting : off}`} />
          <span className={`mt-2 block text-caption numbers max-xl:-mx-1 ${LABELLED.includes(day) ? "" : "max-md:invisible lg:max-xl:invisible"} ${onOrange ? "text-ink" : W.approved.includes(day) || W.waiting.includes(day) ? "font-semibold text-ink" : "text-ink-muted"}`}>{day}</span>
        </div>
      ))}
      <div className="min-w-0">
        <div className={`${height} rounded-[2px] ${onOrange ? "bg-canvas" : "bg-ink"}`} />
        <span className="mt-2 block text-center text-caption font-semibold max-sm:sr-only">{tx("Payday", "Зарплата")}</span>
      </div>
    </div>
  );
}

/** The same month as a staircase: every approved shift adds one step to what is earned. */
export function EarnedSteps() {
  const tx = useText();
  const locale = useLocale();
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale).replaceAll(" ", "\u00a0");
  const share = (day: number) => W.approved.filter((item) => item <= day).length / W.approved.length;
  return (
    <figure>
      <div
        role="img" className="relative h-56 border-b border-ink sm:h-64"
        aria-label={tx(
          `Earned pay grows by ${fmt(W.perShift)} with every approved shift, up to ${fmt(W.earned)} on day ${W.today}. Half of it, ${fmt(W.available)}, can be requested.`,
          `Заработок растёт на ${fmt(W.perShift)} с каждой подтверждённой сменой и к ${W.today}-му достигает ${fmt(W.earned)}. Половину, ${fmt(W.available)}, можно запросить.`,
        )}
      >
        <div className="absolute inset-0 flex items-end gap-px sm:gap-0.5">
          {DAYS.filter((day) => day <= W.today).map((day) => (
            <div key={day} className={`flex-1 ${W.approved.includes(day) ? "bg-orange" : "bg-orange/35"}`} style={{ height: `${share(day) * 100}%` }} />
          ))}
        </div>
        <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-ink" />
        <p className="absolute bottom-[calc(50%+8px)] left-0 bg-cream pr-3 text-body font-semibold">{tx("Company limit, 50%", "Лимит компании, 50%")}</p>
      </div>
      <div aria-hidden="true" className="mt-2 flex justify-between text-caption text-ink-muted numbers"><span>{tx("Day 1", "1-е число")}</span><span>{tx(`Day ${W.today}`, `${W.today}-е число`)}</span></div>
      <dl className="mt-6 divide-y divide-border border-y border-border text-[16px]">
        {[
          [tx(`${W.approved.length} approved shifts × ${W.hours} h × ${fmt(W.rate)}`, `${W.approved.length} подтверждённых смен × ${W.hours} ч × ${fmt(W.rate)}`), fmt(W.earned)],
          [tx("Can be requested before payday", "Можно запросить до зарплаты"), fmt(W.available)],
        ].map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-6 py-3">
            <dt className="text-ink-soft">{label}</dt><dd className="whitespace-nowrap font-semibold numbers">{value}</dd>
          </div>
        ))}
      </dl>
    </figure>
  );
}
