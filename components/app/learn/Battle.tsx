"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Heart, RotateCcw, Star, Volume2, VolumeX, X } from "lucide-react";
import { HEARTS, judge, lieOf, newBattle, plan, starsOf, strike, suspects } from "@/lib/battle";
import { playMonth } from "@/lib/course";
import { useText } from "@/lib/language-context";
import { freeAmount, type Idea, type Move, type Situation } from "@/lib/learn";
import Arena, { type Block, CoinRain } from "./Arena";
import { Leopard, Monster, Thing } from "./Creatures";
import { Message, MoveButtons, SplitBar, WISH_ICONS } from "./Card";
import { TONES, useAmount, useIdeas } from "./ideas";
import MonthPlay from "./MonthPlay";
import { play, useSound } from "./sounds";

export type Won = { missed: Idea[]; stars: number };

export function Stars({ count, size = 18, className = "" }: { count: number; size?: number; className?: string }) {
  const tx = useText();
  return (
    <span role="img" aria-label={tx(`${count} of 3 stars`, `Звёзд: ${count} из 3`)} className={`inline-flex gap-0.5 ${className}`}>
      {[1, 2, 3].map((star) => <Star key={star} size={size} aria-hidden="true" className={star <= count ? "fill-tone-amber text-ink" : "fill-canvas text-field-border"} strokeWidth={1.8} />)}
    </span>
  );
}

/** The frame of everything that is played: a way out, how far it is, and the sound. */
export function PlayBar({ block, done, total, onLeave, children }: { block: Block; done: number; total: number; onLeave: () => void; children?: React.ReactNode }) {
  const tx = useText();
  const [sound, toggleSound] = useSound();
  const Icon = sound ? Volume2 : VolumeX;
  return (
    <div data-play={block} data-block={block} className="play-bar flex items-center gap-2 md:gap-3">
      <button type="button" onClick={onLeave} aria-label={tx("Back to the map", "Назад к карте")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-black/10"><X size={26} strokeWidth={2.6} /></button>
      <div role="progressbar" aria-label={tx("Progress", "Ход боя")} aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} className="h-4 flex-1 overflow-hidden rounded-full bg-black/20"><div className="h-full rounded-full bg-white transition-[width] duration-500" style={{ width: `${Math.max(4, (done / total) * 100)}%` }} /></div>
      {children}
      <button type="button" onClick={toggleSound} aria-pressed={sound} aria-label={tx("Sound", "Звук")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-black/10"><Icon size={20} /></button>
    </div>
  );
}

export default function Battle({ situation, idea, onWon, onLeave, onNext, reward, nextText }: {
  situation: Situation; idea: Idea; onWon: (won: Won) => void; onLeave: () => void; onNext: () => void; reward?: React.ReactNode; nextText: string;
}) {
  const tx = useText();
  const fmt = useAmount();
  const ideas = useIdeas();
  const { monster, big, lie: says, rule, name } = ideas[idea];
  const [battle, setBattle] = useState(() => newBattle(situation, idea));
  const [phase, setPhase] = useState<"intro" | "play" | "won" | "lost">("intro");
  /** The answer that was just given. The battle goes on when it has been read. */
  const [said, setSaid] = useState<{ right: boolean; text: string; note?: string; month?: "buy" | "wait"; put?: number } | null>(null);
  /** Ideas missed in the first attempt. A battle that is fought again does not change them. */
  const first = useRef<Idea[] | null>(null);
  const talk = useRef<HTMLDivElement>(null);
  const total = plan(situation, idea).length;
  const [blow] = battle.queue;
  const lie = lieOf(situation, idea);
  const { wish } = situation;
  const free = freeAmount(situation);
  const looksFree = situation.start.amount - battle.aside.reduce((sum, index) => sum + situation.facts[index].amount, 0);
  const step = `${phase}-${battle.queue.length}-${battle.hearts}-${Boolean(said)}`;
  const moved = useRef(false);
  useEffect(() => { if (moved.current) { talk.current?.focus({ preventScroll: true }); talk.current?.scrollIntoView?.({ block: "nearest" }); } moved.current = true; }, [step]);

  function answer(right: boolean, reply: { text: string; note?: string; month?: "buy" | "wait"; put?: number }) {
    play(right ? "hit" : "bite");
    setSaid({ right, ...reply });
  }

  function choose(move: Move) {
    if (blow.kind !== "card") return;
    const fact = situation.facts[blow.index];
    const right = judge(fact, move);
    const { hint, why } = ideas[fact.idea];
    // The second time the reason is said straight away: a question that did not help once will not help twice.
    const again = battle.seen.includes(blow.index);
    answer(right, right
      ? { text: fact.why ? tx(...fact.why).replace(/^./, (letter) => letter.toUpperCase()) : why, put: move === "take" ? fact.amount : undefined }
      : { text: again ? why : hint, note: tx("This message will come back.", "Это сообщение ещё вернётся.") });
  }

  function goOn() {
    if (!said) return;
    const next = strike(battle, situation, said.right);
    setBattle(next);
    setSaid(null);
    if (next.hearts === 0) {
      first.current ??= next.missed;
      setPhase("lost");
    } else if (!next.queue.length) {
      play("win");
      setPhase("won");
      onWon({ missed: first.current ?? next.missed, stars: starsOf(next) });
    }
  }

  const Wish = wish && WISH_ICONS[wish.icon];
  const mood = phase === "won" ? "happy" : phase === "lost" || said?.right === false ? "hurt" : said ? "happy" : "calm";
  const strip = phase === "play" && blow?.kind !== "wish";
  return (
    <section aria-label={monster}>
      <PlayBar block={idea} done={total - battle.queue.length + (said?.right ? 1 : 0)} total={total} onLeave={onLeave}>
        <span role="img" aria-label={tx(`Hearts left: ${battle.hearts}`, `Осталось сердец: ${battle.hearts}`)} className="flex gap-0.5">
          {Array.from({ length: HEARTS }, (_, index) => <Heart key={index} size={22} strokeWidth={2} aria-hidden="true" className={index < battle.hearts - (said?.right === false ? 1 : 0) ? "fill-[#ff2e4d] text-white" : "opacity-40"} />)}
        </span>
      </PlayBar>

      <div className="play-field">
        <div>
          <Arena block={idea} word={said ? (said.right ? tx("POW!", "БАЦ!") : tx("CHOMP!", "КУСЬ!")).split("/") : phase === "won" ? tx("VIC/TORY!", "ПОБЕ/ДА!").split("/") : big} className={`play-arena ${phase === "play" ? "" : "play-arena-tall"} ${said?.right === false ? "arena-shake" : ""}`}>
            <div className="play-hero"><div key={`hero-${step}`} className={said ? (said.right ? "hero-hop" : "hero-hurt") : phase === "won" ? "hero-joy" : ""}><Leopard first mood={mood} className="w-full" /></div></div>
            {phase !== "won" && <div className="play-beast"><div key={`beast-${step}`} className={said ? (said.right ? (battle.queue.length === 1 ? "beast-gone" : "beast-hit") : "beast-bite") : "beast"}><Monster first idea={idea} mood={said ? (said.right ? "hurt" : "bite") : "calm"} className="w-full" /></div></div>}
            {said?.right && <div aria-hidden="true" key={`shot-${step}`} className="shot"><Thing name="coin" className="w-full" /></div>}
            {said?.right && <Sparks key={`sparks-${step}`} />}
            {phase === "won" && <CoinRain />}
            {situation.wish && phase === "intro" && <p className="absolute left-0 right-0 top-3 text-center text-label font-bold md:top-5 md:text-lead">{tx(...situation.title)}</p>}
            {said?.put && <p aria-hidden="true" className="coin absolute left-1/2 top-[30%] z-10 -translate-x-1/2 rounded-full bg-white px-3 py-1 text-body font-bold text-near-black numbers">−{fmt(said.put)}</p>}
            {battle.row >= 3 && phase === "play" && !said && <p className="pop absolute left-[4%] top-[6%] z-10 whitespace-nowrap rounded-full bg-near-black px-3 py-1 text-label font-bold text-white">{tx(`${battle.row} in a row!`, `${battle.row} подряд!`)}</p>}
          </Arena>
          {strip && (
            <div className="relative z-10 rounded-[20px] bg-near-black px-4 py-2.5 text-white md:px-6 md:py-5">
              <p className="flex items-baseline justify-between gap-3 text-label text-white/75"><span>{tx(...situation.start.label)}</span><span className="numbers">{fmt(situation.start.amount)}</span></p>
              <SplitBar className="mt-1.5 max-md:h-3" parts={battle.aside.map((index) => ({ amount: situation.facts[index].amount, tone: TONES[situation.facts[index].idea] }))} free={looksFree} />
              <p className="mt-1 flex items-baseline justify-between gap-3 md:mt-2"><span className="text-body font-semibold">{blow?.kind === "card" ? tx("Looks free", "Кажется свободным") : tx("Free to spend", "Можно потратить")}</span><output className="text-figure font-bold tracking-[-0.02em] text-[var(--orange-light)] numbers">{fmt(looksFree)}</output></p>
            </div>
          )}
        </div>

        <div ref={talk} tabIndex={-1} className="play-sheet scroll-my-4 outline-none">
          {phase === "intro" && (
            <div className="space-y-4">
              <Speech>{says}</Speech>
              <div>
                <h1 className="text-figure font-bold tracking-[-0.02em]">{wish ? tx(...wish.scene) : tx(...situation.title)}</h1>
                <p className="mt-2 text-lead text-ink-soft">{tx(`${monster}: ${ideas[idea].habit.toLowerCase()}`, `${monster}: ${ideas[idea].habit.toLowerCase()}`)}</p>
              </div>
              <p className="rounded-[16px] bg-orange-soft p-4 text-lead"><b>{tx("Your task:", "Твоя задача:")}</b> {tx("messages come one by one. Decide what to do with the money in each.", "сообщения приходят по одному. Реши, что сделать с деньгами в каждом.")}</p>
              <button type="button" className="play-button play-main" onClick={() => setPhase("play")}>{tx("Fight", "В бой")} <ArrowRight size={20} aria-hidden="true" /></button>
            </div>
          )}

          {phase === "play" && blow?.kind === "card" && (
            <div className="space-y-3 md:space-y-4">
              <Message key={`${blow.index}-${battle.queue.length}`} fact={situation.facts[blow.index]} />
              {said ? feedback() : (
                <>
                  <h1 className="text-title font-bold">{tx(`What do you do with these ${fmt(situation.facts[blow.index].amount)}?`, `Что сделать с этими ${fmt(situation.facts[blow.index].amount)}?`)}</h1>
                  <MoveButtons label={tx("What to do with the money", "Что сделать с деньгами")} onChoose={choose} />
                </>
              )}
            </div>
          )}

          {phase === "play" && blow?.kind === "lie" && lie && (
            <div className="space-y-4">
              <Speech>{tx(`You can spend ${fmt(lie.amount)}!`, `Можно потратить ${fmt(lie.amount)}!`)}</Speech>
              {said ? feedback() : (
                <>
                  <h1 className="text-title font-bold">{idea === "expected"
                    ? tx("A lie! Which money did the monster add?", "Это обман! Какие деньги монстр приписал?")
                    : idea === "paid"
                      ? tx("A lie! What did the monster take away twice?", "Это обман! Что монстр вычел второй раз?")
                      : tx("A lie! What did the monster hide?", "Это обман! Что монстр спрятал?")}</h1>
                  <p className="text-body text-ink-soft">{tx(`Compare: really free is ${fmt(free)}, the monster says ${fmt(lie.amount)}.`, `Сравни: на самом деле свободно ${fmt(free)}, а монстр говорит ${fmt(lie.amount)}.`)}</p>
                  <div role="group" aria-label={tx("What is wrong", "В чём обман")} className="grid gap-2.5">
                    {suspects(situation, lie.index).map((index) => { const fact = situation.facts[index]; return (
                      <button key={index} type="button" className="play-button justify-between" onClick={() => answer(index === lie.index, index === lie.index
                        ? { text: tx(`The difference is exactly ${fmt(fact.amount)}. Every trick leaves its own number.`, `Разница ровно ${fmt(fact.amount)}. Каждый обман оставляет своё число.`) }
                        : { text: tx("Not this one. How much do the two numbers differ by?", "Не это. На сколько отличаются два числа?") })}>
                        <span className="text-body font-semibold">{fact.story ? tx(...fact.story.what) : tx(...fact.text(fmt(fact.amount)))}</span>{fact.story && <span className="whitespace-nowrap text-body font-bold numbers">{fmt(fact.amount)}</span>}
                      </button>
                    ); })}
                  </div>
                </>
              )}
            </div>
          )}

          {phase === "play" && blow?.kind === "wish" && wish && Wish && (
            <div className="space-y-4">
              <div className="land-rise flex items-center gap-4 rounded-[20px] bg-orange-soft p-4">
                <span aria-hidden="true" className="grid h-14 w-14 shrink-0 place-items-center rounded-[14px] bg-orange text-near-black"><Wish size={28} strokeWidth={1.8} /></span>
                <p className="flex-1 text-title font-bold">{tx(...wish.name)}</p><p className="text-title font-bold numbers">{fmt(wish.price)}</p>
              </div>
              {said ? feedback() : (
                <>
                  <h1 className="text-title font-bold">{tx("Last blow. Do you buy it today?", "Последний удар. Покупаем сегодня?")}</h1>
                  <p className="text-body text-ink-soft">{tx("Remember how much is really free.", "Вспомни, сколько на самом деле свободно.")}</p>
                  <div className="grid grid-cols-2 gap-2.5">
                    {(["buy", "wait"] as const).map((choice) => (
                      <button key={choice} type="button" className="play-button justify-center text-lead font-bold" onClick={() => {
                        const fits = wish.price <= free;
                        answer(choice === "wait" || fits, { month: choice, text: choice === "buy"
                          ? (fits ? tx(`It fits: ${fmt(free)} was free.`, `Хватает: свободно было ${fmt(free)}.`) : tx(`Only ${fmt(free)} was free. ${fmt(wish.price - free)} came out of money that was already promised.`, `Свободно было только ${fmt(free)}. Ещё ${fmt(wish.price - free)} взято из уже обещанных денег.`))
                          : (fits ? tx(`Safe. But you could have bought it: ${fmt(free)} was free.`, `Спокойно. Но можно было и купить: свободно было ${fmt(free)}.`) : tx(`Right: ${fmt(free)} is free, and that is ${fmt(wish.price - free)} short. Nothing that was promised is touched.`, `Верно: свободно ${fmt(free)}, не хватает ${fmt(wish.price - free)}. Обещанные деньги целы.`)) });
                      }}>{choice === "buy" ? tx("Buy", "Купить") : tx("Not today", "Не сегодня")}</button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {phase === "won" && (
            <div className="space-y-5">
              <div className="text-center md:text-left">
                <span className="pop inline-block"><Stars count={starsOf(battle)} size={44} /></span>
                <h1 className="mt-2 text-page font-bold tracking-[-0.025em]">{tx(`Victory! ${monster} runs away`, `Победа! ${monster} сбегает`)}</h1>
                <p className="mt-2 text-lead">{rule}</p>
              </div>
              {reward}
              <button type="button" className="play-button play-main" onClick={onNext}>{nextText} <ArrowRight size={20} aria-hidden="true" /></button>
            </div>
          )}

          {phase === "lost" && (
            <div className="space-y-4">
              <h1 className="text-page font-bold tracking-[-0.025em]">{tx("The monster got away this time", "В этот раз монстр отбился")}</h1>
              <p className="text-lead">{tx("Its trick:", "Его уловка:")} <b>{name.toLowerCase()}</b>. {ideas[idea].why}</p>
              <button type="button" className="play-button play-main" onClick={() => { setBattle(newBattle(situation, idea)); setPhase("play"); }}><RotateCcw size={19} aria-hidden="true" /> {tx("Fight again", "Ещё один бой")}</button>
            </div>
          )}
        </div>
      </div>
    </section>
  );

  function feedback() {
    if (!said) return null;
    return (
      <div role="status" className={`land-rise rounded-[20px] p-4 sm:p-5 ${said.right ? "bg-success-soft" : "bg-danger-soft"}`}>
        <p className={`text-title font-bold ${said.right ? "text-success" : "text-danger"}`}>{said.right ? tx("A hit!", "Точно в цель!") : tx("The monster bites!", "Монстр кусается!")}</p>
        <p className="mt-1.5 text-lead">{said.text}</p>
        {said.month && wish && <MonthPlay className="mt-4 rounded-[14px] bg-canvas p-4" spend={tx(...wish.name)} lines={said.month === "buy" ? playMonth(situation, wish.price) : playMonth(situation, 0).filter(({ kind }) => kind !== "spend")} />}
        {said.note && <p className="mt-1.5 text-label text-ink-soft">{said.note}</p>}
        <button type="button" className="play-button play-main sticky bottom-3 mt-4" onClick={goOn}>{said.right ? tx("Go on", "Дальше") : blow.kind === "card" ? tx("Got it", "Понятно") : tx("Try again", "Попробовать ещё")} <ArrowRight size={20} aria-hidden="true" /></button>
      </div>
    );
  }
}

/** What flies off when a blow lands. */
function Sparks() {
  return <div aria-hidden="true" className="sparks">{Array.from({ length: 10 }, (_, index) => <i key={index} style={{ "--turn": `${index * 36 + 9}deg`, "--far": 60 + (index % 3) * 26 } as React.CSSProperties} />)}</div>;
}

function Speech({ children }: { children: React.ReactNode }) {
  return <p className="land-rise relative rounded-[20px] border-2 border-ink bg-canvas px-5 py-4 text-title font-bold leading-snug before:absolute before:-top-[11px] before:right-14 before:h-5 before:w-5 before:rotate-45 before:border-l-2 before:border-t-2 before:border-ink before:bg-canvas md:before:-left-[11px] md:before:right-auto md:before:top-6 md:before:-rotate-45">{children}</p>;
}
