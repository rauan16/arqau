"use client";

import { useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { amountError } from "@/lib/appText";
import { useLocale, useText } from "@/lib/language-context";
import { amountOf, counted, freeAmount, leftOut, type Move, readAnswer, type Reading, readMoves, reconstruct, type Situation } from "@/lib/learn";
import { parseTenge } from "@/lib/money";
import { FILL, type Tone } from "../tones";
import { ErrorNote, field, labelText, panel, smallButton, smallPrimary } from "../ui";
import { TONES, useAmount, useHints, useIdeas } from "./ideas";

export type Sure = "guess" | "fairly" | "certain";
/** The first answer to a situation. Only this one says something about the person: later ones had a hint. */
export type First = { reading: Reading; sure: Sure };

export function useSureNames(): Record<Sure, string> {
  const tx = useText();
  return { guess: tx("A guess", "Наугад"), fairly: tx("Fairly sure", "Скорее верно"), certain: tx("Certain", "Точно верно") };
}

export default function Task({ situation, number, total, onFirst, onNext }: { situation: Situation; number: number; total: number; onFirst: (first: First) => void; onNext: () => void }) {
  const tx = useText();
  const locale = useLocale();
  const fmt = useAmount();
  const sureNames = useSureNames();
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  /** Set once the first answer was wrong: the way it may have been reached, open for changes. */
  const [moves, setMoves] = useState<Move[] | null>(null);
  const [hint, setHint] = useState<{ reading: Reading; amount: number; first: boolean } | null>(null);
  const [done, setDone] = useState<"right" | "shown" | null>(null);
  const response = useRef<HTMLDivElement>(null);
  const sureRow = useRef<HTMLDivElement>(null);

  const amount = /^0+$/.test(value.trim()) ? 0 : parseTenge(value);
  const attend = () => requestAnimationFrame(() => response.current?.focus());

  function answer(sure: Sure) {
    if (amount === null) return setError(value.trim() ? amountError(value, locale) : tx("Enter an amount first.", "Сначала введите сумму."));
    const reading = readAnswer(situation, amount);
    onFirst({ reading, sure });
    setError("");
    if (reading.kind === "right") setDone("right");
    else {
      setMoves(reconstruct(situation, amount) ?? situation.facts.map(() => "leave"));
      setHint({ reading, amount, first: true });
    }
    attend();
  }

  function checkMoves() {
    if (!moves) return;
    const reading = readMoves(situation, moves);
    if (reading.kind === "right") setDone("right");
    else setHint({ reading, amount: amountOf(situation, moves), first: false });
    attend();
  }

  const sorting = moves && !done;
  return (
    <section className={panel} aria-labelledby="situation">
      <p className="text-label text-ink-soft">{tx(`Situation ${number} of ${total}`, `Ситуация ${number} из ${total}`)}</p>
      <h2 id="situation" className="mt-1 text-title font-bold">{tx(...situation.title)}</h2>

      {!sorting && (
        <ul className="mt-4 divide-y divide-border border-y border-border text-lead numbers">
          {[situation.start, ...situation.facts].map((fact, index) => <li key={index} className="py-2.5">{tx(...fact.text(fmt(fact.amount)))}</li>)}
        </ul>
      )}

      {!moves && !done && (
        <form noValidate className="mt-5 space-y-4" onSubmit={(event) => {
          event.preventDefault();
          if (amount === null) return setError(value.trim() ? amountError(value, locale) : tx("Enter an amount first.", "Сначала введите сумму."));
          sureRow.current?.querySelector("button")?.focus();
        }}>
          <label className={labelText}>{tx("How much can be spent freely, without touching anything that is needed? ₸", "Сколько можно свободно потратить, не трогая того, что понадобится? ₸")}
            <input className={field} inputMode="decimal" autoComplete="off" value={value} onChange={(event) => { setValue(event.target.value); setError(""); }} />
          </label>
          <div>
            <p id="sure" className="text-label font-semibold">{tx("How sure are you? Your choice checks the answer.", "Насколько вы уверены? Выбор сразу проверит ответ.")}</p>
            <div ref={sureRow} role="group" aria-labelledby="sure" className="mt-2 flex flex-wrap gap-2">
              {(Object.keys(sureNames) as Sure[]).map((sure) => <button key={sure} type="button" onClick={() => answer(sure)} className={`${smallButton} min-h-11 flex-1 justify-center`}>{sureNames[sure]}</button>)}
            </div>
          </div>
          <ErrorNote text={error} />
        </form>
      )}

      <div ref={response} tabIndex={-1} aria-live="polite" className="scroll-mt-20 outline-none">
        {hint && !done && <Hint situation={situation} {...hint} />}
        {done && <Explanation situation={situation} right={done === "right"} />}
      </div>

      {sorting && <Sorting situation={situation} moves={moves} onChange={setMoves} />}
      {(sorting || done) && (
        <div className="mt-5 flex flex-wrap gap-3">
          {done
            ? <button type="button" onClick={onNext} className={smallPrimary}>{number < total ? tx("Next situation", "Следующая ситуация") : tx("See my results", "Посмотреть результаты")} <ArrowRight size={16} /></button>
            : (
              <>
                <button type="button" onClick={checkMoves} className={smallPrimary}>{tx("Check again", "Проверить снова")}</button>
                <button type="button" onClick={() => { setDone("shown"); attend(); }} className={smallButton}>{tx("Show the calculation", "Показать расчёт")}</button>
              </>
            )}
        </div>
      )}
    </section>
  );
}

/** Names the idea that may be missing and asks a question about it. Never the amount. */
function Hint({ situation, reading, amount, first }: { situation: Situation; reading: Reading; amount: number; first: boolean }) {
  const tx = useText();
  const fmt = useAmount();
  const hints = useHints(situation, reading.kind === "pattern" ? reading.missed : []);
  return (
    <div className="mt-4 rounded-control border border-warning-line bg-warning-soft p-4">
      <p className="text-body font-bold text-warning">
        {reading.kind === "unknown"
          ? tx(`${fmt(amount)} is ${reading.tooHigh ? "more" : "less"} than what is free.`, `${fmt(amount)} — это ${reading.tooHigh ? "больше" : "меньше"}, чем свободно на самом деле.`)
          : first
            ? tx(`Your ${fmt(amount)} comes out if the facts are counted like this.`, `Ваши ${fmt(amount)} получаются, если посчитать факты так.`)
            : tx("Not yet. Think about this:", "Пока нет. Подумайте вот о чём:")}
      </p>
      {reading.kind === "unknown"
        ? <p className="mt-2 text-body">{tx("We do not recognise this number, so we will not guess. Show how you count: what should be done with each fact?", "Это число нам незнакомо, поэтому гадать не будем. Покажите, как вы считаете: что нужно сделать с каждым фактом?")}</p>
        : <ul className="mt-2 space-y-2 text-body">{hints.map(({ name, hint }) => <li key={name}><b>{name}.</b> {hint}</li>)}</ul>}
      {first && reading.kind === "pattern" && <p className="mt-3 text-label text-ink-soft">{tx("Did you count differently? Change it below. Then change what you would do now.", "Считали иначе? Поправьте ниже. Затем измените то, что сделали бы по-другому.")}</p>}
    </div>
  );
}

/** Every fact with what is done to it. The sum follows along, so the thinking is about the facts and not the arithmetic. */
function Sorting({ situation, moves, onChange }: { situation: Situation; moves: Move[]; onChange: (moves: Move[]) => void }) {
  const tx = useText();
  const fmt = useAmount();
  const left = amountOf(situation, moves);
  const names: Record<Move, string> = { take: tx("Take away", "Вычесть"), leave: tx("Leave out", "Не считать"), add: tx("Add", "Прибавить") };
  const taken = situation.facts.filter((_, index) => moves[index] === "take");
  return (
    <div className="mt-4">
      <ul className="divide-y divide-border border-y border-border">
        <li className="flex justify-between gap-3 py-3 text-body numbers"><span>{tx(...situation.start.text(fmt(situation.start.amount)))}</span></li>
        {situation.facts.map((fact, index) => {
          const text = tx(...fact.text(fmt(fact.amount)));
          return (
            <li key={index} className="grid items-center gap-x-5 gap-y-2 py-3 text-body numbers sm:grid-cols-[1fr_auto]">
              <span className="flex items-baseline gap-2"><Swatch tone={moves[index] === "take" ? TONES[fact.idea] : null} />{text}</span>
              <div role="group" aria-label={text} className="ui-segments">
                {(Object.keys(names) as Move[]).map((move) => (
                  <button key={move} type="button" aria-pressed={moves[index] === move} onClick={() => onChange(moves.map((old, at) => (at === index ? move : old)))} className="pointer-coarse:min-h-11 max-sm:px-1.5">{names[move]}</button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
      <SplitBar parts={taken.map(({ idea, amount }) => ({ amount, tone: TONES[idea] }))} free={left} />
      <p className="mt-3 flex items-baseline justify-between gap-3 text-body"><span>{left < 0 ? tx("Not enough by", "Не хватает") : tx("Counted this way, free to spend", "Если считать так, свободно")}</span><output className={`text-figure font-bold numbers ${left < 0 ? "text-danger" : ""}`}>{fmt(Math.abs(left))}</output></p>
    </div>
  );
}

function SplitBar({ parts, free }: { parts: { amount: number; tone: Tone }[]; free: number }) {
  return (
    <div aria-hidden="true" className="mt-5 flex h-5 gap-0.5 overflow-hidden rounded-control">
      {parts.map(({ amount, tone }, index) => <span key={index} className={`min-w-1 transition-[flex] duration-300 ${FILL[tone]}`} style={{ flex: `${amount} 1 0%` }} />)}
      {free > 0 && <span className="min-w-1 bg-orange transition-[flex] duration-300" style={{ flex: `${free} 1 0%` }} />}
    </div>
  );
}

/** Empty while the fact is not taken away. */
function Swatch({ tone }: { tone: Tone | null }) {
  return <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-sm ${tone ? FILL[tone] : "border border-field-border"}`} />;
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
      <SplitBar parts={needed.map(({ idea, amount }) => ({ amount, tone: TONES[idea] }))} free={free} />
      <dl className="space-y-1.5 text-body">
        <div className="flex justify-between gap-3"><dt>{tx(...situation.start.label)}</dt><dd className="whitespace-nowrap numbers">{fmt(situation.start.amount)}</dd></div>
        {needed.map(({ idea, amount }, index) => <div key={index} className="flex justify-between gap-3"><dt className="flex items-baseline gap-2"><Swatch tone={TONES[idea]} />{ideas[idea].name}</dt><dd className="whitespace-nowrap numbers">−{fmt(amount)}</dd></div>)}
        <div className="flex justify-between gap-3 border-t border-border pt-1.5 font-bold"><dt className="flex items-baseline gap-2"><Swatch tone="orange" />{tx("Free to spend", "Свободно")}</dt><dd className="whitespace-nowrap numbers">{fmt(free)}</dd></div>
      </dl>
      {leftOut(situation).length > 0 && (
        <div className="text-body">
          <p className="font-semibold">{tx("Rightly left out", "Что считать не нужно")}</p>
          <ul className="mt-1 space-y-1 text-ink-soft">
            {leftOut(situation).map(({ idea, amount, why }, index) => (
              <li key={index}>{idea === "paid"
                ? tx(`${fmt(amount)}: already paid, so it is gone from what is left. Subtracting it again would count it twice.`, `${fmt(amount)}: уже оплачено и в остаток не входит. Вычесть ещё раз — значит посчитать дважды.`)
                : tx(`${fmt(amount)}: ${why?.[0] ?? "it has not arrived, so it cannot be relied on yet."}`, `${fmt(amount)}: ${why?.[1] ?? "ещё не пришло, поэтому рассчитывать на эти деньги рано."}`)}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
