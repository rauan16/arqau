"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { checkResult, type CheckResult, type Sure } from "@/lib/course";
import { useText } from "@/lib/language-context";
import { IDEAS, type Move, type Situation } from "@/lib/learn";
import { PlayBar } from "./Battle";
import { Message, MoveButtons, useSureNames } from "./Card";
import { Dragon, Leopard, Steppe } from "./Creatures";
import { useAmount, useDragon, useIdeas } from "./ideas";
import { play } from "./sounds";

/**
 * The dragon, before the path and after it. This is the check of the course: seven messages, no hints, nothing said about what was right.
 * Only the last fight shows which heads fell, once every answer is in.
 */
export default function Trial({ situation, final = false, title, text, onDone, onNext, onLeave, nextText }: {
  situation: Situation; final?: boolean; title: string; text: string; onDone: (result: CheckResult) => void; onNext: () => void; onLeave: () => void; nextText: string;
}) {
  const tx = useText();
  const fmt = useAmount();
  const ideas = useIdeas();
  const dragon = useDragon();
  const sureNames = useSureNames();
  const [moves, setMoves] = useState<Move[]>([]);
  const [at, setAt] = useState(-1);
  const [result, setResult] = useState<CheckResult | null>(null);
  const talk = useRef<HTMLDivElement>(null);
  const total = situation.facts.length;
  const fact = situation.facts[at];
  const moved = useRef(false);
  useEffect(() => { if (moved.current) { talk.current?.focus({ preventScroll: true }); talk.current?.scrollIntoView?.({ block: "nearest" }); } moved.current = true; }, [at, result]);

  function finish(sure: Sure) {
    const done = checkResult(situation, moves, sure);
    if (final) play("win");
    setResult(done);
    onDone(done);
  }
  const beaten = final && result ? IDEAS.filter((idea) => !result.missed.includes(idea)) : [];

  return (
    <section aria-label={dragon.title}>
      <PlayBar done={result ? total + 1 : Math.max(0, at)} total={total + 1} onLeave={onLeave} />
      <div className="mt-3 grid items-start gap-x-10 gap-y-3 md:mt-5 md:grid-cols-2">
        <div>
          <div className={`relative overflow-hidden rounded-[24px] bg-cream md:h-[380px] ${at < 0 || result ? "h-[200px]" : "h-[136px]"}`}>
            <Steppe className="absolute inset-0 h-full w-full" />
            <Leopard mood={result && final ? "happy" : "calm"} className={`absolute bottom-3 left-3 md:bottom-6 md:left-5 md:w-[120px] ${at < 0 || result ? "w-[84px]" : "w-[66px]"}`} />
            <Dragon beaten={beaten} className={`absolute bottom-2 right-1 md:bottom-5 md:right-2 md:w-[370px] ${at < 0 || result ? "w-[222px]" : "w-[152px]"}`} />
          </div>
          <div className="mt-2.5 flex items-baseline justify-between gap-3 rounded-[20px] bg-near-black px-4 py-2 text-white md:mt-4 md:px-5 md:py-4"><span className="text-body text-white/75">{tx(...situation.start.label)}</span><span className="text-figure font-bold numbers">{fmt(situation.start.amount)}</span></div>
        </div>

        <div ref={talk} tabIndex={-1} className="scroll-my-4 outline-none">
          {at < 0 && (
            <div className="space-y-4">
              <h1 className="text-page font-bold tracking-[-0.025em]">{title}</h1>
              <p className="text-lead">{text}</p>
              <p className="rounded-[16px] bg-orange-soft p-4 text-lead"><b>{tx("Your task:", "Твоя задача:")}</b> {tx("find out how much of this money can be spent today. Seven messages come one by one. Decide what to do with each amount.", "понять, сколько из этих денег можно потратить сегодня. Семь сообщений придут по одному. Реши, что сделать с каждой суммой.")}</p>
              <button type="button" className="play-button play-main" onClick={() => setAt(0)}>{tx("I am ready", "Начнём")} <ArrowRight size={20} aria-hidden="true" /></button>
            </div>
          )}

          {fact && !result && (
            <div className="space-y-2.5 md:space-y-4">
              <p className="flex min-h-11 items-center gap-2 text-label font-semibold text-ink-soft">
                {at > 0 && <button type="button" onClick={() => setAt(at - 1)} className="inline-flex min-h-11 items-center gap-1.5 pr-3 hover:text-ink"><ArrowLeft size={16} aria-hidden="true" /> {tx("Back", "Назад")}</button>}
                <span className="numbers">{tx(`Message ${at + 1} of ${total}`, `Сообщение ${at + 1} из ${total}`)}</span>
              </p>
              <Message key={at} fact={fact} />
              <h1 className="text-title font-bold">{tx(`What do you do with these ${fmt(fact.amount)}?`, `Что сделать с этими ${fmt(fact.amount)}?`)}</h1>
              <MoveButtons label={tx("What to do with the money", "Что сделать с деньгами")} chosen={moves[at] ?? null} onChoose={(move) => { setMoves(situation.facts.map((_, index) => (index === at ? move : moves[index]))); setAt(at + 1); }} />
            </div>
          )}

          {at === total && !result && (
            <div className="space-y-4">
              <button type="button" onClick={() => setAt(at - 1)} className="inline-flex min-h-11 items-center gap-1.5 pr-3 text-label font-semibold text-ink-soft hover:text-ink"><ArrowLeft size={16} aria-hidden="true" /> {tx("Back", "Назад")}</button>
              <h1 id="trial-sure" className="text-figure font-bold tracking-[-0.02em]">{tx("How sure are you that all of it is right?", "Какова твоя уверенность, что всё верно?")}</h1>
              <div role="group" aria-labelledby="trial-sure" className="grid gap-2.5">
                {(Object.keys(sureNames) as Sure[]).map((key) => <button key={key} type="button" className="play-button justify-center text-lead font-bold" onClick={() => finish(key)}>{sureNames[key]}</button>)}
              </div>
            </div>
          )}

          {result && !final && (
            <div className="space-y-4">
              <h1 className="text-page font-bold tracking-[-0.025em]">{tx("The dragon flew off to the pass", "Дракон улетел на перевал")}</h1>
              <p className="text-lead">{tx("He will wait for you at the end of the path. Seven monsters stand on the way. Each of them guards one trick, and each trick you see through helps against one head.", "Он будет ждать тебя в конце пути. По дороге стоят семь монстров. У каждого своя уловка, и каждая разгаданная уловка поможет против одной головы.")}</p>
              <button type="button" className="play-button play-main" onClick={onNext}>{nextText} <ArrowRight size={20} aria-hidden="true" /></button>
            </div>
          )}

          {result && final && (
            <div className="space-y-5">
              <h1 className="text-page font-bold tracking-[-0.025em]">{beaten.length === IDEAS.length ? tx("All seven heads are beaten!", "Все семь голов побеждены!") : tx(`Heads beaten: ${beaten.length} of 7`, `Побеждено голов: ${beaten.length} из 7`)}</h1>
              <ul className="space-y-1.5 text-body">
                {IDEAS.map((idea, index) => (
                  <li key={idea} className="pop flex items-baseline justify-between gap-3 border-b border-border pb-1.5" style={{ "--order": index } as React.CSSProperties}>
                    <span>{ideas[idea].name}</span><b className={result.missed.includes(idea) ? "text-danger" : "text-success"}>{result.missed.includes(idea) ? tx("still standing", "ещё стоит") : tx("beaten", "побеждена")}</b>
                  </li>
                ))}
              </ul>
              {result.missed.length > 0 && <p className="text-lead">{tx("The heads that are left can be beaten in the arena.", "Оставшиеся головы можно победить на арене.")}</p>}
              <button type="button" className="play-button play-main" onClick={onNext}>{nextText} <ArrowRight size={20} aria-hidden="true" /></button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
