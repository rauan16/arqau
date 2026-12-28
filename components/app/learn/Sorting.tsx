"use client";

import { useText } from "@/lib/language-context";
import { amountOf, type Move, type Situation } from "@/lib/learn";
import { FILL, type Tone } from "../tones";
import { TONES, useAmount } from "./ideas";

export function SplitBar({ parts, free }: { parts: { amount: number; tone: Tone }[]; free: number }) {
  return (
    <div aria-hidden="true" className="mt-5 flex h-5 gap-0.5 overflow-hidden rounded-control">
      {parts.map(({ amount, tone }, index) => <span key={index} className={`min-w-1 transition-[flex] duration-300 ${FILL[tone]}`} style={{ flex: `${amount} 1 0%` }} />)}
      {free > 0 && <span className="min-w-1 bg-orange transition-[flex] duration-300" style={{ flex: `${free} 1 0%` }} />}
    </div>
  );
}

/** Empty while the fact is not taken away. */
export function Swatch({ tone }: { tone: Tone | null }) {
  return <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-sm ${tone ? FILL[tone] : "border border-field-border"}`} />;
}

/** Every fact with what is done to it. In a story the sum follows along; in a check it does not, and nothing is chosen in advance. */
export default function Sorting({ situation, moves, onChange, plain = false }: { situation: Situation; moves: (Move | null)[]; onChange: (moves: (Move | null)[]) => void; plain?: boolean }) {
  const tx = useText();
  const fmt = useAmount();
  const names: Record<Move, string> = { take: tx("Take away", "Вычесть"), leave: tx("Leave out", "Не считать"), add: tx("Add", "Прибавить") };
  const taken = situation.facts.filter((_, index) => moves[index] === "take");
  const left = amountOf(situation, moves.map((move) => move ?? "leave"));
  return (
    <div className="mt-4">
      <ul className="divide-y divide-border border-y border-border">
        <li className="py-3 text-body font-semibold numbers">{tx(...situation.start.text(fmt(situation.start.amount)))}</li>
        {situation.facts.map((fact, index) => {
          const text = tx(...fact.text(fmt(fact.amount)));
          return (
            <li key={index} className="grid items-center gap-x-5 gap-y-2 py-3 text-body numbers sm:grid-cols-[1fr_auto]">
              <span className="flex items-baseline gap-2">{!plain && <Swatch tone={moves[index] === "take" ? TONES[fact.idea] : null} />}{text}</span>
              <div role="group" aria-label={text} className="ui-segments">
                {(Object.keys(names) as Move[]).map((move) => (
                  <button key={move} type="button" aria-pressed={moves[index] === move} onClick={() => onChange(moves.map((old, at) => (at === index ? move : old)))} className="pointer-coarse:min-h-11 max-sm:px-1.5">{names[move]}</button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
      {!plain && (
        <>
          <SplitBar parts={taken.map(({ idea, amount }) => ({ amount, tone: TONES[idea] }))} free={left} />
          <p className="mt-3 flex items-baseline justify-between gap-3 text-body"><span>{left < 0 ? tx("Not enough by", "Не хватает") : tx("Counted this way, free to spend", "Если считать так, свободно")}</span><output className={`text-figure font-bold numbers ${left < 0 ? "text-danger" : ""}`}>{fmt(Math.abs(left))}</output></p>
        </>
      )}
    </div>
  );
}
