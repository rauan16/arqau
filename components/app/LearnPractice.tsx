"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, CircleHelp, X } from "lucide-react";
import { amountError } from "@/lib/appText";
import { useLocale, useText } from "@/lib/language-context";
import { counted, freeAmount, type Idea, IDEAS, leftOut, markIdea, PLANS, readAnswer, type Reading, type Situation, SITUATIONS } from "@/lib/learn";
import { formatMinorAsTenge, parseTenge } from "@/lib/money";
import KeepLanguageLink from "./KeepLanguageLink";
import { FILL, type Tone } from "./tones";
import { ErrorNote, field, labelText, PageHeader, panel, smallButton, smallPrimary } from "./ui";

const TONES: Record<Idea, Tone> = { spent: "stone", bills: "blue", budgets: "amber", goals: "teal", reserve: "green", expected: "stone", paid: "stone" };

/** The names of the ideas, and what to think about when one of them was missed. The hint never gives the amount. */
function useIdeas() {
  const tx = useText();
  const words: Record<Idea, { name: string; hint: string }> = {
    spent: {
      name: tx("Money already spent", "Уже потраченные деньги"),
      hint: tx("Part of the income is already gone. How much of it is still there?", "Часть дохода уже ушла. Сколько от него осталось на самом деле?"),
    },
    bills: {
      name: tx("Bills that are still to come", "Предстоящие счета"),
      hint: tx("A bill that is not paid yet is still in the balance. Whose money is it really?", "Неоплаченный счёт ещё лежит в остатке. Можно ли считать эти деньги свободными?"),
    },
    budgets: {
      name: tx("Everyday costs until the next income", "Повседневные расходы до следующего дохода"),
      hint: tx("Food and transport do not stop today. What will they still need?", "Еда и транспорт сегодня не заканчиваются. Сколько ещё на них понадобится?"),
    },
    goals: {
      name: tx("Money for a goal", "Деньги на цель"),
      hint: tx("There is a plan to save. What happens to it if this money is spent?", "Есть план накопить. Что с ним будет, если потратить эти деньги?"),
    },
    reserve: {
      name: tx("The reserve", "Резерв"),
      hint: tx("A reserve helps only while nobody plans to spend it. Is it free money?", "Резерв помогает, только пока его не планируют тратить. Это свободные деньги?"),
    },
    expected: {
      name: tx("Money that has not arrived", "Деньги, которые ещё не пришли"),
      hint: tx("Some of this money is not here yet. What if it comes late, or has to cover next month?", "Часть этих денег ещё не пришла. А если они задержатся или понадобятся в следующем месяце?"),
    },
    paid: {
      name: tx("Payments already made", "Уже сделанные платежи"),
      hint: tx("One payment was already made. Is it perhaps subtracted twice?", "Один платёж уже сделан. Не вычтен ли он дважды?"),
    },
  };
  return words;
}

function useAmount() {
  const locale = useLocale();
  return (minor: number) => formatMinorAsTenge(minor, locale).replaceAll(" ", "\u00a0");
}

/** Situations where the person answers first. Runs in the browser only: nothing is sent or saved. */
export default function LearnPractice({ next }: { next: string }) {
  const tx = useText();
  const [step, setStep] = useState(0);
  const [firsts, setFirsts] = useState<Reading[]>([]);
  const [started, setStarted] = useState(false);
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => { if (started) top.current?.focus(); }, [step, started]);

  const go = (to: number) => { setStarted(true); setStep(to); };
  const situation = SITUATIONS[step];
  return (
    <div className="space-y-6">
      <PageHeader
        title={tx("Work it out first", "Сначала посчитайте сами")}
        text={tx(
          "How much of this money is really free? Give your answer before ARQAU does. If it is off, you will see what it may have missed, not just that it is wrong.",
          "Сколько из этих денег действительно свободно? Ответьте раньше, чем это сделает ARQAU. Если ответ не сойдётся, вы увидите, что могло быть упущено, а не просто «неверно».",
        )}
      />
      <div ref={top} tabIndex={-1} className="outline-none">
        {situation
          ? <Task key={situation.id} situation={situation} number={step + 1} onFirst={(reading) => setFirsts((all) => [...all, reading])} onNext={() => go(step + 1)} />
          : <Results firsts={firsts} next={next} onRestart={() => { setFirsts([]); go(0); }} />}
      </div>
      <p className="text-caption text-ink-soft">{tx("The people and figures are made up. Your answers stay on this page: they are not sent or saved.", "Люди и цифры вымышлены. Ваши ответы остаются на этой странице: они не отправляются и не сохраняются.")}</p>
    </div>
  );
}

function Task({ situation, number, onFirst, onNext }: { situation: Situation; number: number; onFirst: (reading: Reading) => void; onNext: () => void }) {
  const tx = useText();
  const locale = useLocale();
  const fmt = useAmount();
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [answer, setAnswer] = useState<{ amount: number; reading: Reading } | null>(null);
  const [tried, setTried] = useState(false);
  const [shown, setShown] = useState(false);
  const response = useRef<HTMLDivElement>(null);
  const done = shown || answer?.reading.kind === "right";

  function check() {
    // "Nothing is free" is an answer too, but an amount field elsewhere never takes a zero.
    const amount = /^0+$/.test(value.trim()) ? 0 : parseTenge(value);
    if (amount === null) return setError(amountError(value, locale));
    const reading = readAnswer(situation, amount);
    if (!tried) onFirst(reading);
    setTried(true);
    setError("");
    setAnswer({ amount, reading });
    response.current?.focus();
  }

  return (
    <section className={panel} aria-labelledby="situation">
      <p className="text-label text-ink-soft">{tx(`Situation ${number} of ${SITUATIONS.length}`, `Ситуация ${number} из ${SITUATIONS.length}`)}</p>
      <h2 id="situation" className="mt-1 text-title font-bold">{tx(...situation.title)}</h2>
      <ul className="mt-4 divide-y divide-border border-y border-border text-lead numbers">
        {[situation.start, ...situation.facts].map((fact, index) => <li key={index} className="py-2.5">{tx(...fact.text(fmt(fact.amount)))}</li>)}
      </ul>

      {!done && (
        <form onSubmit={(event) => { event.preventDefault(); check(); }} className="mt-5 grid items-end gap-3 sm:grid-cols-[1fr_auto]">
          <label className={labelText}>{tx("How much can be spent freely, without touching anything that is needed? ₸", "Сколько можно свободно потратить, не трогая того, что понадобится? ₸")}
            <input className={field} inputMode="decimal" autoComplete="off" value={value} onChange={(event) => { setValue(event.target.value); setError(""); setAnswer(null); }} required />
          </label>
          <button className={`${smallPrimary} justify-center py-3`}>{tx("Check my answer", "Проверить ответ")}</button>
        </form>
      )}
      <div className="mt-4 empty:hidden"><ErrorNote text={error} /></div>
      <div ref={response} tabIndex={-1} aria-live="polite" className="outline-none">
        {answer && answer.reading.kind !== "right" && !shown && <Hint amount={answer.amount} reading={answer.reading} situation={situation} />}
        {done && <Explanation situation={situation} right={answer?.reading.kind === "right"} />}
      </div>
      {(done || tried) && (
        <div className="mt-5 flex flex-wrap gap-3">
          {done
            ? <button type="button" onClick={onNext} className={smallPrimary}>{number < SITUATIONS.length ? tx("Next situation", "Следующая ситуация") : tx("See my results", "Посмотреть результаты")} <ArrowRight size={16} /></button>
            : <button type="button" onClick={() => { setShown(true); response.current?.focus(); }} className={smallButton}>{tx("Show the calculation", "Показать расчёт")}</button>}
        </div>
      )}
    </section>
  );
}

/** Reads the wrong answer aloud: which way of counting gives exactly this number, and a question to go on with. */
function Hint({ amount, reading, situation }: { amount: number; reading: Exclude<Reading, { kind: "right" }>; situation: Situation }) {
  const tx = useText();
  const fmt = useAmount();
  const ideas = useIdeas();
  const missed = reading.kind === "pattern" ? reading.missed : [];
  const plans = PLANS.filter((idea) => situation.facts.some((fact) => fact.idea === idea));
  const allPlans = plans.every((idea) => missed.includes(idea));
  // With every plan missing, one thought explains them all better than four hints.
  const separate = allPlans ? missed.filter((idea) => !plans.some((plan) => plan === idea)) : missed;

  return (
    <div className="mt-5 rounded-control border border-warning-line bg-warning-soft p-4">
      <p className="text-body font-bold text-warning">
        {reading.kind === "unknown"
          ? tx(`${fmt(amount)} is ${reading.tooHigh ? "more" : "less"} than what is free.`, `${fmt(amount)} — это ${reading.tooHigh ? "больше" : "меньше"}, чем свободно на самом деле.`)
          : tx(`Here is how ${fmt(amount)} may have come out.`, `Вот как могло получиться ${fmt(amount)}.`)}
      </p>
      {reading.kind === "unknown" ? (
        <p className="mt-2 text-body">{tx("This number does not match a mistake we know, so we will not guess. Go through the facts one by one: is this money here, and does it already have a purpose?", "Это число не совпадает ни с одной известной нам ошибкой, поэтому гадать не будем. Пройдите по фактам: эти деньги уже есть? У них уже есть назначение?")}</p>
      ) : (
        <ul className="mt-2 space-y-2 text-body">
          {allPlans && <li><b>{tx("Money with a purpose.", "Деньги с назначением.")}</b> {tx("This is what is left, not what is free. Which part of it is already promised to something?", "Это то, что осталось, а не то, что свободно. Какая часть уже кому-то или чему-то обещана?")}</li>}
          {separate.map((idea) => <li key={idea}><b>{ideas[idea].name}.</b> {ideas[idea].hint}</li>)}
        </ul>
      )}
      <p className="mt-3 text-label text-ink-soft">{tx("Change your answer and check again, or look at the calculation.", "Измените ответ и проверьте снова или посмотрите расчёт.")}</p>
    </div>
  );
}

function Swatch({ tone }: { tone: Tone }) {
  return <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-sm ${FILL[tone]}`} />;
}

function Explanation({ situation, right }: { situation: Situation; right: boolean }) {
  const tx = useText();
  const fmt = useAmount();
  const ideas = useIdeas();
  const free = freeAmount(situation);
  const needed = counted(situation);
  return (
    <div className="mt-5 space-y-5">
      <div>
        <p className={`text-label font-semibold ${right ? "text-success" : "text-ink-soft"}`}>{right ? tx("That is right", "Верно") : tx("The calculation", "Расчёт")}</p>
        <p className="mt-1 text-title font-bold numbers">{tx(`${fmt(free)} is free to spend.`, `Свободно можно потратить ${fmt(free)}.`)}</p>
      </div>
      {/* The whole sum, split. The same parts are listed below it with their amounts. */}
      <div aria-hidden="true" className="flex h-4 gap-0.5 overflow-hidden rounded-control">
        {needed.map(({ idea, amount }) => <span key={idea} className={`min-w-1 ${FILL[TONES[idea]]}`} style={{ flex: `${amount} 1 0%` }} />)}
        <span className="min-w-1 bg-orange" style={{ flex: `${free} 1 0%` }} />
      </div>
      <dl className="space-y-1.5 text-body">
        <div className="flex justify-between gap-3"><dt>{tx(...situation.start.label)}</dt><dd className="whitespace-nowrap numbers">{fmt(situation.start.amount)}</dd></div>
        {needed.map(({ idea, amount }) => <div key={idea} className="flex justify-between gap-3"><dt className="flex items-baseline gap-2"><Swatch tone={TONES[idea]} />{ideas[idea].name}</dt><dd className="whitespace-nowrap numbers">−{fmt(amount)}</dd></div>)}
        <div className="flex justify-between gap-3 border-t border-border pt-1.5 font-bold"><dt className="flex items-baseline gap-2"><Swatch tone="orange" />{tx("Free to spend", "Свободно")}</dt><dd className="whitespace-nowrap numbers">{fmt(free)}</dd></div>
      </dl>
      {leftOut(situation).length > 0 && (
        <div className="text-body">
          <p className="font-semibold">{tx("Rightly left out", "Что считать не нужно")}</p>
          <ul className="mt-1 space-y-1 text-ink-soft">
            {leftOut(situation).map(({ idea, amount, why }) => (
              <li key={amount}>{idea === "paid"
                ? tx(`${fmt(amount)}: already paid, so it is gone from what is left. Subtracting it again would count it twice.`, `${fmt(amount)}: уже оплачено и в остаток не входит. Вычесть ещё раз — значит посчитать дважды.`)
                : tx(`${fmt(amount)}: ${why?.[0] ?? "it has not arrived, so it cannot be relied on yet."}`, `${fmt(amount)}: ${why?.[1] ?? "ещё не пришло, поэтому рассчитывать на эти деньги рано."}`)}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** What the first answers showed, idea by idea. It describes these answers, not the person. */
function Results({ firsts, next, onRestart }: { firsts: Reading[]; next: string; onRestart: () => void }) {
  const tx = useText();
  const ideas = useIdeas();
  const right = firsts.filter(({ kind }) => kind === "right").length;
  const rows = IDEAS.map((idea) => ({ idea, marks: SITUATIONS.map((situation, index) => markIdea(situation, firsts[index], idea)) }));
  const last = (marks: string[]) => marks.filter((mark) => mark !== "absent").at(-1);
  const again = rows.filter(({ marks }) => last(marks) === "missed");
  const caught = rows.filter(({ marks }) => marks.includes("missed") && last(marks) === "used");
  const unclear = firsts.some(({ kind }) => kind === "unknown");
  const text = { used: tx("Right", "Верно"), missed: tx("Missed", "Упущено"), unclear: tx("Unclear", "Неясно") };
  const look = { used: "text-success", missed: "text-danger", unclear: "text-ink-soft" };
  const icons = { used: Check, missed: X, unclear: CircleHelp };

  return (
    <section className={panel} aria-labelledby="results">
      <h2 id="results" className="text-title font-bold">{tx(`Right on the first try: ${right} of ${SITUATIONS.length}`, `Верно с первого раза: ${right} из ${SITUATIONS.length}`)}</h2>
      <div className="mt-2 space-y-1 text-body">
        {caught.length > 0 && <p>{tx("Missed at first, right in a later situation:", "Сначала упущено, но позже уже верно:")} <b>{caught.map(({ idea }) => ideas[idea].name).join(", ")}</b>.</p>}
        {again.length > 0 && <p>{tx("Worth another look:", "К этому стоит вернуться:")} <b>{again.map(({ idea }) => ideas[idea].name).join(", ")}</b>.</p>}
        {right === SITUATIONS.length && <p>{tx("You separated free money from promised money every time.", "Вы каждый раз отделили свободные деньги от обещанных.")}</p>}
      </div>
      <div className="mt-4 overflow-x-auto">
        <table className="ui-table">
          <thead>
            <tr>
              <th scope="col">{tx("In your first answer", "В вашем первом ответе")}</th>
              {SITUATIONS.map(({ id }, index) => <th key={id} scope="col"><span className="sr-only">{tx("Situation", "Ситуация")} </span>{index + 1}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ idea, marks }) => (
              <tr key={idea}>
                <td>{ideas[idea].name}</td>
                {marks.map((mark, index) => {
                  if (mark === "absent") return <td key={index} className="text-ink-soft"><span aria-hidden="true">—</span><span className="sr-only">{tx("Not in this situation", "Не было в этой ситуации")}</span></td>;
                  const Icon = icons[mark];
                  return <td key={index}><span className={`inline-flex items-center gap-1.5 font-semibold ${look[mark]}`}><Icon size={15} aria-hidden="true" /><span className="max-sm:sr-only">{text[mark]}</span></span></td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-label text-ink-soft">
        {tx("Only the first answer to each situation is counted, because later ones had a hint.", "Учитывается только первый ответ в каждой ситуации: дальше были подсказки.")}{" "}
        {unclear && tx("“Unclear” means the number did not match a known mistake.", "«Неясно» значит, что число не совпало с известной ошибкой.")}{" "}
        {tx("Three situations are practice, not a test of financial literacy.", "Три ситуации — это практика, а не проверка финансовой грамотности.")}
      </p>
      <div className="mt-5 flex flex-wrap gap-3">
        <KeepLanguageLink href={next} className={smallPrimary}>{tx("Try it on a sample account", "Попробовать на примере счёта")} <ArrowRight size={16} /></KeepLanguageLink>
        <button type="button" onClick={onRestart} className={smallButton}>{tx("Start again", "Начать заново")}</button>
      </div>
    </section>
  );
}
