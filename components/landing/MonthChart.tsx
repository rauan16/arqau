"use client";

import { useText } from "@/lib/language-context";
import { SAMPLE_WAGES as W } from "@/lib/sampleMonth";

/** The rent of the scene is due on a Thursday and payday is the Friday of the next week. */
const RENT = 22;
const PAYDAY = 30;
const DAYS = 31;
const SHIFTS = [...W.approved, ...W.waiting];
const x = (day: number) => (day / DAYS) * 100;
/** The height of earned pay on a day, from the bottom, in percent of the chart. */
const y = (day: number) => 10 + (SHIFTS.filter((shift) => shift <= day).length / SHIFTS.length) * 62;
const steps = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => `H${x(from + i + 1)}V${100 - y(from + i + 1)}`).join("");

/** A month as one picture: pay grows with every shift, the rent falls due before payday. An example without amounts. */
export default function MonthChart() {
  const tx = useText();
  const label = "absolute whitespace-nowrap text-[13px] font-medium leading-tight sm:text-[15px]";
  return (
    <figure>
      <div
        role="img" className="relative h-[230px] sm:h-[280px]"
        aria-label={tx("Example month: earned pay grows with every shift. The rent is due eight days before payday.", "Пример месяца: заработок растёт с каждой сменой. Аренду нужно заплатить за восемь дней до зарплаты.")}
      >
        <div aria-hidden="true">
          <span className="land-in absolute bottom-0 top-9 bg-[#fbdcc6]" style={{ left: `${x(RENT)}%`, width: `${x(PAYDAY) - x(RENT)}%`, "--order": 8 } as React.CSSProperties} />
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" fill="none" className="land-wipe absolute inset-0 h-full w-full overflow-visible">
            <path d={`M0 100V${100 - y(0)}${steps(0, RENT)}V100Z`} fill="var(--orange)" opacity="0.12" />
            <path d={`M0 ${100 - y(0)}${steps(0, RENT)}`} stroke="var(--orange)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
            <path d={`M${x(RENT)} ${100 - y(RENT)}${steps(RENT, PAYDAY)}`} stroke="var(--orange)" strokeWidth="2" strokeDasharray="4 5" vectorEffect="non-scaling-stroke" />
          </svg>
          <span className={`${label} bottom-[58%] left-0 text-orange-dark`}>{tx("Earned with every shift", "Заработано по сменам")}</span>
          <span className="absolute bottom-0 top-9 w-0.5 bg-orange" style={{ left: `${x(RENT)}%` }} />
          <span className={`${label} top-0 -translate-x-1/2 text-orange-dark`} style={{ left: `${x(RENT)}%` }}>{tx("Rent", "Аренда")}</span>
          <span className="absolute bottom-0 top-9 w-0.5 bg-ink" style={{ left: `${x(PAYDAY)}%` }} />
          <span className={`${label} right-0 top-0`}>{tx("Payday", "Зарплата")}</span>
          <span className={`${label} land-in bottom-3 -translate-x-1/2 text-center`} style={{ left: `${(x(RENT) + x(PAYDAY)) / 2}%`, "--order": 10 } as React.CSSProperties}>{tx("8 days", "8 дней")}</span>
        </div>
      </div>
      <div aria-hidden="true" className="h-0.5 bg-ink" />
      <figcaption className="land-note mt-2">{tx("Example month", "Пример месяца")}</figcaption>
    </figure>
  );
}
