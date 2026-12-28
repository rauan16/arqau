"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { streak } from "@/lib/battle";
import { CHAPTERS, CHECKS, pieces, type Progress, type Stage } from "@/lib/course";
import { useText } from "@/lib/language-context";
import { type Idea, IDEAS, type Situation } from "@/lib/learn";
import { newSituation } from "@/lib/learnMore";
import { Skeleton } from "../ui";
import Battle, { type Won } from "./Battle";
import Arena from "./Arena";
import { Dragon, Leopard } from "./Creatures";
import Finish from "./Finish";
import { useIdeas } from "./ideas";
import Path, { type Stop } from "./Path";
import Trial from "./Trial";
import { newProgress, useProgress } from "./useProgress";
import Yurt from "./Yurt";

const daysSince = (time: number | null) => (time ? Math.max(0, Math.round((Date.now() - time) / 86_400_000)) : 0);
const seed = () => Math.floor(Math.random() * 2 ** 31);
/** The day where the learner is, not in Greenwich. */
const today = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`; };
const played = (state: Progress): Progress => ({ ...state, days: [...new Set([...(state.days ?? []), today()])].slice(-60) });

type View = { kind: "map" } | { kind: "finish" } | { kind: "before" } | { kind: "after" } | { kind: "story"; index: number } | { kind: "arena"; situation: Situation; idea: Idea } | { kind: "later"; situation: Situation };

/** A path on a map: the dragon, seven monsters, the dragon again. Runs in the browser: the site never receives an answer. */
export default function Course({ next }: { next: string }) {
  const tx = useText();
  const [progress, save] = useProgress();
  const [view, setView] = useState<View>({ kind: "map" });
  const top = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  const screen = `${Boolean(progress)}-${view.kind}-${"index" in view ? view.index : "situation" in view ? view.situation.id : ""}`;
  useEffect(() => {
    if (moved.current) { top.current?.focus({ preventScroll: view.kind === "map" }); if (view.kind !== "map") window.scrollTo?.({ top: 0, behavior: "instant" }); }
    moved.current = progress !== undefined;
  // Only a new screen takes the focus, not every answer.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen]);

  if (progress === undefined) return <Skeleton />;
  if (!progress) return <div ref={top} tabIndex={-1} className="outline-none"><Start onStart={(age, checks, quick) => { save(newProgress(age, checks)); setView(quick ? { kind: "story", index: 0 } : { kind: "map" }); }} /></div>;

  const state = progress;
  const stages = pieces(state);
  const toMap = () => setView({ kind: "map" });

  function open(stop: Stop) {
    if (stop.kind === "arena") return arena(IDEAS.filter((idea) => stages[idea] !== "gold"));
    setView(stop);
  }
  function arena(weak: Idea[]) {
    const from = weak.length ? weak : IDEAS;
    const idea = from[seed() % from.length];
    setView({ kind: "arena", idea, situation: newSituation([idea], seed()) });
  }

  function wonStory(index: number, { missed, stars }: Won) {
    const chapters = [...state.chapters];
    // Fought again, a battle can only gain stars. What was missed at first stays as it was.
    if (chapters[index]) chapters[index] = { ...chapters[index], found: true, stars: Math.max(chapters[index].stars ?? 1, stars) };
    else chapters.push({ missed, unclear: false, found: true, stars });
    save(played({ ...state, chapters, finishedAt: state.finishedAt ?? (!state.checks && chapters.length === CHAPTERS.length ? Date.now() : null) }));
  }

  function content() {
    switch (view.kind) {
      case "before":
        return <Trial situation={CHECKS[state.form]} title={tx("The dragon Aidahar", "Дракон Айдахар")} text={tx("He lives on money that people thought was free. Try your strength against him right now, without hints. Nobody wins the first time, and there is no grade.", "Он питается деньгами, которые люди считали свободными. Попробуй свои силы прямо сейчас, без подсказок. С первого раза его не побеждают, и оценки здесь нет.")} onDone={(before) => save(played({ ...state, before }))} onNext={toMap} onLeave={toMap} nextText={tx("Go on along the path", "Отправиться в путь")} />;
      case "after":
        return <Trial final situation={CHECKS[1 - state.form]} title={tx("The last battle", "Последний бой")} text={tx("The dragon is back. Seven heads, seven tricks, and you have seen them all. No hints now.", "Дракон вернулся. Семь голов, семь уловок, и все они тебе уже знакомы. Теперь без подсказок.")} onDone={(after) => save(played({ ...state, after, finishedAt: Date.now() }))} onNext={() => setView({ kind: "finish" })} onLeave={toMap} nextText={tx("See my yurt", "Посмотреть мою юрту")} />;
      case "later":
        return <Trial final situation={view.situation} title={tx("The dragon is back", "Дракон вернулся")} text={tx("A new month, no hints. The result is added to your code.", "Новый месяц, без подсказок. Результат добавится в твой код.")} onDone={(later) => save(played({ ...state, later: { ...later, days: daysSince(state.finishedAt) } }))} onNext={() => setView({ kind: "finish" })} onLeave={() => setView({ kind: "finish" })} nextText={tx("Back to my yurt", "К моей юрте")} />;
      case "story": {
        const chapter = CHAPTERS[view.index];
        return <Battle situation={chapter} idea={chapter.teaches} onWon={(won) => wonStory(view.index, won)} onLeave={toMap} onNext={toMap} nextText={tx("Back to the path", "Дальше по пути")} reward={<Reward idea={chapter.teaches} stages={stages} />} />;
      }
      case "arena": {
        const { situation, idea } = view;
        return <Battle situation={situation} idea={idea} onLeave={toMap} onNext={toMap} nextText={tx("Back to the map", "К карте")} onWon={({ missed }) => save(played({ ...state, extra: [...state.extra, { ideas: IDEAS.filter((item) => situation.facts.some((fact) => fact.idea === item)), missed }] }))} />;
      }
      case "finish":
        return <Finish progress={state} stages={stages} next={next} onExtra={arena} onMap={toMap} onLater={() => setView({ kind: "later", situation: newSituation(["spent"], seed()) })} onRestart={() => { setView({ kind: "map" }); save(null); }} />;
      default:
        return <Path progress={state} stages={stages} days={streak(state.days ?? [], today())} onOpen={open} onFinish={() => setView({ kind: "finish" })} />;
    }
  }
  return <div key={screen} ref={top} tabIndex={-1} className={`outline-none ${view.kind === "finish" ? "mx-auto max-w-4xl" : ""}`}>{content()}</div>;
}

/** The part of the yurt a monster leaves behind. */
function Reward({ idea, stages }: { idea: Idea; stages: Record<Idea, Stage> }) {
  const tx = useText();
  const { part } = useIdeas()[idea];
  return (
    <div className="grid grid-cols-[130px_1fr] items-center gap-4 rounded-[20px] bg-orange-soft p-4">
      <Yurt stages={stages} fresh={idea} label={tx("Parts of the yurt earned", "Получено частей юрты")} className="w-full" />
      <div><p className="text-label font-semibold text-orange-dark">{tx("A part of your yurt", "Часть твоей юрты")}</p><p className="text-title font-bold leading-snug">{part}</p></div>
    </div>
  );
}

function Start({ onStart }: { onStart: (age: Progress["age"], checks: boolean, quick?: boolean) => void }) {
  const tx = useText();
  const [age, setAge] = useState<Progress["age"]>(0);
  const ages: [Progress["age"], string][] = [[1, tx("Under 14", "До 14")], [2, "14–17"], [3, tx("18 or more", "18 и больше")], [0, tx("Rather not say", "Не скажу")]];
  const steps = [tx("Meet the dragon and try your strength.", "Встреть дракона и попробуй свои силы."), tx("Beat seven monsters. Each one guards a trick with money.", "Победи семь монстров. У каждого своя уловка с деньгами."), tx("Come back and beat the dragon.", "Вернись и победи дракона.")];
  return (
    <section className="grid items-center gap-x-12 gap-y-6 md:grid-cols-[1.15fr_1fr]" aria-labelledby="start">
      <Arena block="hero" word={tx("YOUR/PATH", "ТВОЙ/ПУТЬ").split("/")} className="h-[300px] rounded-[32px] md:h-[600px]">
        <Dragon alive first className="absolute bottom-[4%] left-1/2 w-[112%] max-w-[400px] -translate-x-1/2 md:max-w-[620px]" />
        <Leopard first className="absolute bottom-[3%] left-[3%] w-[25%] max-w-[170px]" />
      </Arena>
      <div>
        <h1 id="start" className="text-page font-bold tracking-[-0.025em]">{tx("Your path is ready", "Твой путь готов")}</h1>
        <ol className="mt-4 space-y-3 text-lead">{steps.map((text, index) => <li key={text} className="flex gap-3"><b aria-hidden="true" className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-orange text-body text-near-black">{index + 1}</b>{text}</li>)}</ol>
        <p id="age" className="mt-6 text-label font-semibold">{tx("How old are you? It only helps to compare groups.", "Сколько тебе лет? Нужно только для сравнения групп.")}</p>
        <div role="group" aria-labelledby="age" className="ui-segments mt-2 max-w-md max-sm:grid max-sm:grid-cols-2">
          {ages.map(([key, name]) => <button key={key} type="button" aria-pressed={age === key} onClick={() => setAge(key)} className="pointer-coarse:min-h-11">{name}</button>)}
        </div>
        <button type="button" onClick={() => onStart(age, true)} className="play-button play-main mt-6">{tx("Open the map", "Открыть карту")} <ArrowRight size={20} aria-hidden="true" /></button>
        <p className="mt-4 text-label text-ink-soft">{tx("About 15 minutes. No account and no name. Your path stays in this browser, so you can stop and come back.", "Примерно 15 минут. Без аккаунта и имени. Путь хранится в этом браузере, поэтому можно прерваться и вернуться.")}</p>
        {/* Pupils told us that they had no time for the whole path. One battle already teaches one idea. */}
        <button type="button" onClick={() => onStart(age, false, true)} className="play-button mt-4 justify-center font-bold">{tx("Only a few minutes? Fight one monster", "Есть пара минут? Один бой")}</button>
        <button type="button" onClick={() => onStart(age, false)} className="land-link mt-1 min-h-11 text-label">{tx("Skip the dragon, only the monsters", "Без дракона, сразу к монстрам")}</button>
      </div>
    </section>
  );
}
