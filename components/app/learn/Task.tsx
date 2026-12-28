"use client";

import { useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { amountError } from "@/lib/appText";
import { playMonth, type Sure } from "@/lib/course";
import { useLocale, useText } from "@/lib/language-context";
import { amountOf, counted, freeAmount, leftOut, type Move, readAnswer, type Reading, readMoves, reconstruct, type Situation } from "@/lib/learn";
import { parseTenge } from "@/lib/money";
import { ErrorNote, field, labelText, panel, smallButton, smallPrimary } from "../ui";
import { useSureNames } from "./Check";
import { TONES, useAmount, useHints, useIdeas } from "./ideas";
import MonthPlay from "./MonthPlay";
import Phone from "./Phone";
import Sorting, { SplitBar, Swatch } from "./Sorting";

/** The first answer to a situation, and whether the way was then found without seeing the calculation. */
export type Outcome = { reading: Reading; sure: Sure; found: boolean };

export default function Task({ situation, label, nextText, onDone, onNext, reward }: {
  situation: Situation; label: string; nextText: string; onDone: (outcome: Outcome) => void; onNext: () => void; reward?: React.ReactNode;
}) {
  const tx = useText();
  const locale = useLocale();
  const fmt = useAmount();
  const sureNames = useSureNames();
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [first, setFirst] = useState<{ reading: Reading; sure: Sure; amount: number } | null>(null);
  /** Set once the first answer was wrong: the way it may have been reached, open for changes. */
  const [moves, setMoves] = useState<Move[] | null>(null);
  const [hint, setHint] = useState<{ reading: Reading; amount: number; first: boolean } | null>(null);
  const [done, setDone] = useState<"right" | "shown" | null>(null);
  const response = useRef<HTMLDivElement>(null);
  const sureRow = useRef<HTMLDivElement>(null);

  const amount = /^0+$/.test(value.trim()) ? 0 : parseTenge(value);
  const attend = () => requestAnimationFrame(() => response.current?.focus());
  const complain = () => setError(value.trim() ? amountError(value, locale) : tx("Enter an amount first.", "Сначала введи сумму."));

  function finish(how: "right" | "shown", reading: Reading, sure: Sure) {
    setDone(how);
    onDone({ reading, sure, found: how === "right" });
    attend();
  }

  function answer(sure: Sure) {
    if (amount === null) return complain();
    const reading = readAnswer(situation, amount);
    setFirst({ reading, sure, amount });
    setError("");
    if (reading.kind === "right") return finish("right", reading, sure);
    setMoves(reconstruct(situation, amount) ?? situation.facts.map(() => "leave"));
    setHint({ reading, amount, first: true });
    attend();
  }

  function checkMoves() {
    if (!moves || !first) return;
    const reading = readMoves(situation, moves);
    if (reading.kind === "right") return finish("right", first.reading, first.sure);
    setHint({ reading, amount: amountOf(situation, moves), first: false });
    attend();
  }

  const sorting = moves && !done;
  const told = situation.facts.some(({ story }) => story);
  return (
    <section className={panel} aria-labelledby="situation">
      <p className="text-label text-ink-soft">{label}</p>
      <h1 id="situation" className="mt-1 text-figure font-bold tracking-[-0.02em]">{tx(...situation.title)}</h1>
      {situation.wish && !done && !moves && <p className="mt-2 max-w-[56ch] text-lead text-ink-soft">{tx(...situation.wish.scene)}</p>}

      {!sorting && !done && (told
        ? (
          <div className="mt-5 grid items-start gap-x-8 gap-y-6 md:grid-cols-[minmax(0,340px)_1fr]">
            <Phone situation={situation} />
            {form()}
          </div>
        )
        : (
          <>
            <ul className="mt-4 divide-y divide-border border-y border-border text-lead numbers">
              {[situation.start, ...situation.facts].map((fact, index) => <li key={index} className="py-2.5">{tx(...fact.text(fmt(fact.amount)))}</li>)}
            </ul>
            <div className="mt-5">{form()}</div>
          </>
        ))}

      <div ref={response} tabIndex={-1} className="scroll-mt-20 outline-none">
        {first && told && hint?.first !== false && (
          <div className="mt-5 rounded-control bg-cream p-4 sm:p-5">
            <p className="mb-4 text-title font-bold">{tx(`You spend ${fmt(first.amount)}. The month goes on.`, `Ты тратишь ${fmt(first.amount)}. Месяц идёт дальше.`)}</p>
            <MonthPlay lines={playMonth(situation, first.amount)} />
          </div>
        )}
        <div aria-live="polite">
          {hint && !done && <Hint situation={situation} {...hint} />}
          {done && <Explanation situation={situation} right={done === "right"} />}
        </div>
      </div>

      {sorting && <Sorting situation={situation} moves={moves} onChange={(next) => setMoves(next as Move[])} />}
      {done && reward}
      {(sorting || done) && (
        <div className="mt-6 flex flex-wrap gap-3">
          {done
            ? <button type="button" onClick={onNext} className={smallPrimary}>{nextText} <ArrowRight size={16} /></button>
            : (
              <>
                <button type="button" onClick={checkMoves} className={smallPrimary}>{tx("Check again", "Проверить снова")}</button>
                <button type="button" onClick={() => first && finish("shown", first.reading, first.sure)} className={smallButton}>{tx("Show the calculation", "Показать расчёт")}</button>
              </>
            )}
        </div>
      )}
    </section>
  );

  function form() {
    return (
      <form noValidate className="space-y-5" onSubmit={(event) => {
        event.preventDefault();
        if (amount === null) return complain();
        sureRow.current?.querySelector("button")?.focus();
      }}>
        <label className={labelText}>
          <span className="mb-2 block text-title font-bold leading-snug">{tx("How much can you spend today without touching anything you will need?", "Сколько можно потратить сегодня, не трогая того, что понадобится?")}</span>
          <span className="flex items-center gap-2"><input className={`${field} max-w-[220px] !text-title font-bold numbers`} inputMode="decimal" autoComplete="off" value={value} onChange={(event) => { setValue(event.target.value); setError(""); }} /><span aria-hidden="true" className="text-title font-bold">₸</span></span>
        </label>
        <div>
          <p id="sure" className="text-body font-semibold">{tx("How sure are you? Choose, and the month plays out.", "Какова твоя уверенность? Выбери, и месяц пойдёт дальше.")}</p>
          <div ref={sureRow} role="group" aria-labelledby="sure" className="mt-2 flex flex-wrap gap-2">
            {(Object.keys(sureNames) as Sure[]).map((sure) => <button key={sure} type="button" onClick={() => answer(sure)} className={`${smallButton} min-h-11 flex-1 justify-center`}>{sureNames[sure]}</button>)}
          </div>
        </div>
        <ErrorNote text={error} />
      </form>
    );
  }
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
            ? tx(`Your ${fmt(amount)} comes out if the facts are counted like this.`, `Твои ${fmt(amount)} получаются, если посчитать так.`)
            : tx("Not yet. Think about this:", "Пока нет. Подумай вот о чём:")}
      </p>
      {reading.kind === "unknown"
        ? <p className="mt-2 text-body">{tx("We do not recognise this number, so we will not guess. Show how you count: what should be done with each line?", "Это число нам незнакомо, поэтому гадать не будем. Покажи, как ты считаешь: что сделать с каждой строкой?")}</p>
        : <ul className="mt-2 space-y-2 text-body">{hints.map(({ name, hint }) => <li key={name}><b>{name}.</b> {hint}</li>)}</ul>}
      {first && reading.kind === "pattern" && <p className="mt-3 text-label text-ink-soft">{tx("Did you count differently? Change it below. Then change what you would do now.", "Счёт был другим? Поправь ниже. Затем измени то, что теперь кажется неверным.")}</p>}
    </div>
  );
}

function Explanation({ situation, right }: { situation: Situation; right: boolean }) {
  const tx = useText();
  const fmt = useAmount();
  const ideas = useIdeas();
  const free = freeAmount(situation);
  const needed = counted(situation);
  const { wish } = situation;
  return (
    <div className="mt-5 space-y-5">
      <div>
        <p className={`text-label font-semibold ${right ? "text-success" : "text-ink-soft"}`}>{right ? tx("That is right", "Верно") : tx("The calculation", "Расчёт")}</p>
        <p className="mt-1 text-title font-bold numbers">{tx(`${fmt(free)} is free to spend.`, `Свободно можно потратить ${fmt(free)}.`)}</p>
        {wish && (
          <p className="mt-1 text-body numbers">
            {tx(...wish.name)}: {fmt(wish.price)}. <b>{wish.price <= free
              ? tx(`Yes, this month it fits, and ${fmt(free - wish.price)} is still free.`, `Да, в этом месяце можно, и ещё ${fmt(free - wish.price)} останется.`)
              : tx(`Not this month: ${fmt(wish.price - free)} short.`, `Не в этом месяце: не хватает ${fmt(wish.price - free)}.`)}</b>
          </p>
        )}
      </div>
      <SplitBar parts={needed.map(({ idea, amount }) => ({ amount, tone: TONES[idea] }))} free={free} />
      <dl className="space-y-1.5 text-body">
        <div className="flex justify-between gap-3"><dt>{tx(...situation.start.label)}</dt><dd className="whitespace-nowrap numbers">{fmt(situation.start.amount)}</dd></div>
        {needed.map(({ idea, amount, story }, index) => <div key={index} className="flex justify-between gap-3"><dt className="flex items-baseline gap-2"><Swatch tone={TONES[idea]} />{idea === "bills" && story ? tx(...story.what) : ideas[idea].name}</dt><dd className="whitespace-nowrap numbers">−{fmt(amount)}</dd></div>)}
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
