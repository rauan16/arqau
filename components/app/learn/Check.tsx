"use client";

import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { checkResult, type CheckResult, type Sure } from "@/lib/course";
import { useText } from "@/lib/language-context";
import type { Move, Situation } from "@/lib/learn";
import { ErrorNote, panel, smallPrimary } from "../ui";
import Sorting from "./Sorting";

export function useSureNames(): Record<Sure, string> {
  const tx = useText();
  return { guess: tx("A guess", "Наугад"), fairly: tx("Fairly sure", "Скорее верно"), certain: tx("Certain", "Точно верно") };
}

/** The same task before and after the stories. It never says what was right: that would teach the answer. */
export default function Check({ situation, title, text, onDone }: { situation: Situation; title: string; text: string; onDone: (result: CheckResult) => void }) {
  const tx = useText();
  const sureNames = useSureNames();
  const [moves, setMoves] = useState<(Move | null)[]>(situation.facts.map(() => null));
  const [sure, setSure] = useState<Sure | null>(null);
  const [error, setError] = useState("");
  const open = moves.filter((move) => move === null).length;

  function finish() {
    if (open) return setError(tx(`Choose for every line. Still open: ${open}.`, `Выбери для каждой строки. Осталось: ${open}.`));
    if (!sure) return setError(tx("Say how sure you are.", "Отметь свою уверенность."));
    onDone(checkResult(situation, moves as Move[], sure));
  }

  return (
    <section className={panel} aria-labelledby="check">
      <h1 id="check" className="text-figure font-bold tracking-[-0.02em]">{title}</h1>
      <p className="mt-2 max-w-[60ch] text-lead text-ink-soft">{text}</p>
      <h2 className="mt-6 text-title font-bold">{tx(...situation.title)}</h2>
      <p className="mt-1 text-body">{tx("How much is free to spend today? Decide what to do with each line to find out.", "Сколько можно свободно потратить сегодня? Реши, что для этого сделать с каждой строкой.")}</p>
      <Sorting plain situation={situation} moves={moves} onChange={(next) => { setMoves(next); setError(""); }} />
      <p id="check-sure" className="mt-6 text-label font-semibold">{tx("How sure are you that all of it is right?", "Какова твоя уверенность, что всё верно?")}</p>
      <div role="group" aria-labelledby="check-sure" className="ui-segments mt-2 max-w-md">
        {(Object.keys(sureNames) as Sure[]).map((key) => <button key={key} type="button" aria-pressed={sure === key} onClick={() => { setSure(key); setError(""); }} className="pointer-coarse:min-h-11">{sureNames[key]}</button>)}
      </div>
      <div className="mt-5 space-y-4">
        <ErrorNote text={error} />
        <button type="button" onClick={finish} className={smallPrimary}>{tx("Done", "Готово")} <ArrowRight size={16} /></button>
      </div>
    </section>
  );
}
