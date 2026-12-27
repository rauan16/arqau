"use client";

import { useText } from "@/lib/language-context";
import { Badge, Title } from "./parts";

const SURVEY = "https://demos.kz/opros-bolee-70-kazaxstancev-imeiut-kredity-ili-zaimy-1";
const LABOUR_CODE = "https://adilet.zan.kz/rus/docs/K1500000414";

/** The photo of 02.png inside its arc. The arc is drawn here, the file holds only the photo. */
function ArcPhoto() {
  return (
    <svg aria-hidden="true" viewBox="0 0 736 284" className="block h-auto w-full">
      <defs>
        <clipPath id="arc"><path d="M325 0C222 34 148 128 146 284H736V0Z" /></clipPath>
        <linearGradient id="crescent" x1="0" y1="1" x2="0.7" y2="0"><stop offset="0" stopColor="#ed5c18" stopOpacity="0.02" /><stop offset="1" stopColor="#ed5c18" stopOpacity="0.26" /></linearGradient>
      </defs>
      <path d="M325 0C190 44 78 150 0 284H146C148 128 222 34 325 0Z" fill="url(#crescent)" />
      <image href="/landing/window.webp" width="736" height="284" preserveAspectRatio="xMidYMid slice" clipPath="url(#arc)" />
      <path d="M325 0C222 34 148 128 146 284" fill="none" stroke="var(--orange)" strokeWidth="2" />
    </svg>
  );
}

export default function ProblemSection() {
  const tx = useText();
  return (
    <section id="problem" className="land-section bg-canvas">
      <div className="land-wrap grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] lg:gap-8">
        <div>
          <Badge>{tx("The problem", "Проблема")}</Badge>
          <Title first={tx("Expenses do not wait", "Расходы не ждут")} second={tx("for payday", "дня зарплаты")} />
          <p className="land-lead mt-5">{tx(
            "Rent or a repair can come before the wages, even when the monthly income is enough. What is left is to wait or to borrow.",
            "Аренда или ремонт могут прийти раньше зарплаты, даже если месячного дохода хватает. Остаётся ждать или занимать.",
          )}</p>
        </div>
        <div className="mr-[calc(var(--land-gutter)*-1)]"><ArcPhoto /></div>
      </div>
      <div className="land-wrap mt-14 lg:mt-20">
        <div className="grid gap-x-12 gap-y-10 border-t border-border pt-10 md:grid-cols-2 xl:grid-cols-[1.5fr_1fr_1fr]">
          <div className="flex flex-col gap-x-8 gap-y-4 sm:flex-row md:max-xl:col-span-2">
            <p className="text-[72px] font-semibold leading-[0.85] tracking-[-0.055em] xl:text-[88px]">{tx("17.4%", "17,4%")}</p>
            <div>
              <p className="land-h3 !text-[18px]">{tx("named “not enough money before payday” among their reasons for taking a loan", "назвали нехватку денег до зарплаты среди причин, по которым взяли кредит или заём")}</p>
              <p className="land-note mt-3">
                <a href={SURVEY} target="_blank" rel="noreferrer" className="land-link">{tx("Demoscope, 22 June 2026", "Demoscope, 22 июня 2026 года")}</a>
                {tx(
                  ". Phone survey of 1,100 adults in Kazakhstan, margin of error up to 3%. It does not show that early pay would reduce borrowing.",
                  ". Телефонный опрос 1100 взрослых в Казахстане, погрешность до 3%. Он не доказывает, что досрочные выплаты сократят займы.",
                )}
              </p>
            </div>
          </div>
          <div>
            <h3 className="land-h3 !text-[18px]">{tx("For an employee", "Для сотрудника")}</h3>
            <p className="land-text mt-2">
              {tx("Wages come at least once a month, by the tenth of the next one (", "Зарплату платят не реже раза в месяц, не позже первой декады следующего (")}
              <a href={LABOUR_CODE} target="_blank" rel="noreferrer" className="land-link">{tx("Labour Code, Article 113", "Трудовой кодекс, статья 113")}</a>).
            </p>
          </div>
          <div>
            <h3 className="land-h3 !text-[18px]">{tx("For an employer", "Для работодателя")}</h3>
            <p className="land-text mt-2">{tx(
              "One organisation we interviewed handles urgent requests by hand. Mid-month it is hard to say how much a person has earned.",
              "В одной из организаций, где мы провели интервью, срочные просьбы разбирают вручную. В середине месяца трудно сказать, сколько человек заработал.",
            )}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
