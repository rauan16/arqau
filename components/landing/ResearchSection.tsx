"use client";

import { landingFacts } from "@/lib/landingFacts";
import { useText } from "@/lib/language-context";
import { Badge, Pending, Title } from "./parts";
import Reveal, { turn } from "./Reveal";

/**
 * From what specialists told us to the first pilot. Source of the four entries: the notes of 26 November 2026 (N, with
 * the chapter). People and organizations are named by role only, and nobody is quoted: there is no written consent for either.
 * The entries are not a survey: never add them to the number of survey participants. The survey gets its own place above
 * them once `survey` in lib/landingFacts.ts is confirmed. What is not proven yet stands as the questions of the pilot.
 */
export default function ResearchSection() {
  const tx = useText();
  const { pilots, survey } = landingFacts;
  const contacts: [who: string, evidence: string, finding: string][] = [
    // N 4.1
    [tx("HR, organization of about 80 people", "HR, организация около 80 человек"), tx("Interview", "Интервью"), tx("Requests are rare and are handled manually.", "Просьбы редкие, их обрабатывают вручную.")],
    // N 4.2
    [tx("Specialist", "Специалист"), tx("Interview", "Интервью"), tx("Early wage access can lead to another financial shortage later.", "Ранняя выплата может позже привести к новой нехватке денег.")],
    // N 4.3: a public institution. Its name would read as an endorsement.
    [tx("Financial-sector specialist", "Специалист финансового сектора"), tx("Conversation", "Разговор"), tx("Where salaries are paid twice a month, the need for early access may be less frequent.", "Там, где зарплату платят дважды в месяц, ранняя выплата может быть нужна реже.")],
    // N 5.1
    [tx("HR specialist", "HR-специалист"), tx("Written response", "Письменный ответ"), tx("Demand may be higher in cafe and retail chains.", "В сетях кафе и магазинов спрос может быть выше.")],
  ];
  const questions = [
    tx("Do people use it?", "Пользуются ли люди сервисом?"),
    tx("Do the explanations help?", "Помогают ли объяснения?"),
    tx("Will employers pay for it?", "Готовы ли работодатели платить?"),
  ];
  const head = "text-[clamp(26px,2.5vw,38px)] font-semibold leading-[1.15] tracking-[-0.035em] text-balance";
  return (
    <section id="research" className="land-section bg-[#f7f3ee]">
      <div className="land-wrap">
        <Badge>{tx("From research to pilot", "От исследования к пилоту")}</Badge>
        <Title className="lg:!text-[clamp(40px,4.2vw,64px)]" first={tx("We asked. We listened.", "Спросили. Услышали.")} second={tx("Now we test.", "Теперь проверяем.")} />
        {!survey && <Pending className="mt-6">The survey about AI and personal finance. Needed: the export of the form without names, emails or phone numbers. Set survey in lib/landingFacts.ts after the audit.</Pending>}

        <div id="research-log" className="mt-12 lg:mt-16">
          <h3 className={head}>{tx("What specialists told us", "Что рассказали специалисты")}</h3>
          <Reveal className="mt-6 border-t border-ink lg:mt-8">
            <ul>
              {contacts.map(([who, evidence, finding], i) => (
                <li key={who} className="land-in grid gap-x-10 gap-y-1 border-b border-border-strong py-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.6fr)_minmax(0,1.9fr)] lg:items-baseline lg:py-7" style={turn(i)}>
                  <p className="text-[17px] font-semibold leading-[1.35] tracking-[-0.01em]">{who}</p>{" "}
                  <p className="text-[15px] font-medium leading-[1.35] text-orange-dark">{evidence}</p>{" "}
                  <p className="text-[clamp(19px,1.6vw,24px)] font-medium leading-[1.35] tracking-[-0.02em] text-pretty max-lg:mt-2">{finding}</p>
                </li>
              ))}
            </ul>
          </Reveal>
          <p className="land-note mt-4 max-w-[88ch]">{tx(
            "Named by role. This is a part of our notes as of 26 November 2026, not a total.",
            "Названы по роли. Это часть наших записей на 26 ноября 2026 года, а не итог.",
          )}</p>
        </div>

        <Reveal className="mt-14 lg:mt-20">
          <div id="pilot-partners" className="land-dark rounded-[24px] bg-near-black p-6 sm:p-10 lg:p-14">
            <div className="grid gap-x-16 gap-y-4 lg:grid-cols-2 lg:items-end">
              <h3 className={head}>{tx("Prospective pilot partners", "Возможные партнёры пилота")}</h3>
              <p className="land-lead">{tx(
                "We are in talks with Navat and Del Cappuccino about a first pilot. It has not started yet.",
                "Мы ведём переговоры с Navat и Del Cappuccino о первом пилоте. Он ещё не начался.",
              )}</p>
            </div>
            <ul className="mt-8 grid border-y border-white/20 sm:grid-cols-2 lg:mt-12">
              {pilots.map((name, i) => (
                <li key={name} className={`land-in flex items-center py-7 text-[clamp(32px,4.4vw,66px)] font-semibold leading-none tracking-[-0.05em] sm:py-10 lg:py-14 ${i ? "border-white/20 max-sm:border-t sm:border-l sm:pl-8 lg:pl-14" : ""}`} style={turn(i * 2)}>{name}</li>
              ))}
            </ul>
            <p className="mt-8 text-[16px] font-medium text-[var(--orange-light)] lg:mt-12">{tx("The pilot should answer what questions cannot", "Пилот должен ответить на то, чего не покажут вопросы")}</p>
            <ol className="mt-4 grid gap-x-10 gap-y-4 lg:grid-cols-3">
              {questions.map((question, i) => <li key={question} className="land-in border-t-2 border-orange pt-4 text-[clamp(20px,1.7vw,25px)] font-semibold leading-[1.3] tracking-[-0.025em] text-balance" style={turn(i * 2 + 3)}>{question}</li>)}
            </ol>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
