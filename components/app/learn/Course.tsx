"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check as Tick } from "lucide-react";
import { CHAPTERS, CHECKS, pieces, type Progress, type Stage } from "@/lib/course";
import { useText } from "@/lib/language-context";
import { type Idea, IDEAS, type Situation } from "@/lib/learn";
import { newSituation } from "@/lib/learnMore";
import { FILL } from "../tones";
import { panel, Skeleton, smallButton, smallPrimary } from "../ui";
import Check from "./Check";
import Finish from "./Finish";
import { TONES, useIdeas } from "./ideas";
import Task, { type Outcome } from "./Task";
import { newProgress, useProgress } from "./useProgress";
import Yurt from "./Yurt";

const daysSince = (time: number | null) => (time ? Math.max(0, Math.round((Date.now() - time) / 86_400_000)) : 0);
const seed = () => Math.floor(Math.random() * 2 ** 31);
type Extra = { kind: "extra" | "later"; situation: Situation };

/** A check, seven stories, the same check again. Runs in the browser: the site never receives an answer. */
export default function Course({ next }: { next: string }) {
  const tx = useText();
  const ideas = useIdeas();
  const [progress, save] = useProgress();
  /** The story on the screen. It stays there after it is done, until the learner goes on. */
  const [open, setOpen] = useState<number | null>(null);
  const [extra, setExtra] = useState<Extra | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const moved = useRef(false);

  const step = open ?? progress?.chapters.length ?? 0;
  const screen = progress ? `${step}-${Boolean(progress.before)}-${Boolean(progress.after)}-${extra?.situation.id}` : "start";
  useEffect(() => { if (moved.current) top.current?.focus(); moved.current = progress !== undefined; }, [screen, progress]);

  if (progress === undefined) return <Skeleton />;
  const go = (value: Progress | null) => save(value);
  const stages = progress ? pieces(progress) : (Object.fromEntries(IDEAS.map((idea) => [idea, "none"])) as Record<Idea, Stage>);
  const yurtLabel = tx("Parts of the yurt earned", "Получено частей юрты");

  function content(state: Progress) {
    if (extra?.kind === "later") {
      return <Check key={extra.situation.id} situation={extra.situation} title={tx("Is it still there?", "Осталось ли это в голове?")} text={tx("A new month, no hints. The result is added to your code.", "Новый месяц, без подсказок. Результат добавится в твой код.")} onDone={(result) => { go({ ...state, later: { ...result, days: daysSince(state.finishedAt) } }); setExtra(null); }} />;
    }
    if (extra) {
      return (
        <Task
          key={extra.situation.id} situation={extra.situation} label={tx("A new situation", "Новая ситуация")} nextText={tx("Back to my yurt", "К моей юрте")} onNext={() => setExtra(null)}
          onDone={({ reading }) => {
            const present = IDEAS.filter((idea) => extra.situation.facts.some((fact) => fact.idea === idea));
            go({ ...state, extra: [...state.extra, { ideas: present, missed: reading.kind === "pattern" ? reading.missed : reading.kind === "unknown" ? present : [] }] });
          }}
        />
      );
    }
    if (state.checks && !state.before) {
      return <Check key="before" situation={CHECKS[state.form]} title={tx("First, a look at how you count now", "Сначала посмотрим, как ты считаешь сейчас")} text={tx("No hints and no grade. You will get the same kind of task at the end and see what has changed.", "Без подсказок и без оценки. В конце будет похожее задание, и станет видно, что изменилось.")} onDone={(before) => go({ ...state, before })} />;
    }
    const chapter = CHAPTERS[step];
    if (chapter) {
      const { teaches } = chapter;
      const last = step === CHAPTERS.length - 1;
      return (
        <Task
          key={chapter.id} situation={chapter} label={tx(`Story ${step + 1} of ${CHAPTERS.length}`, `История ${step + 1} из ${CHAPTERS.length}`)}
          nextText={!last ? tx("Next story", "Следующая история") : state.checks ? tx("The last check", "Последняя проверка") : tx("See my yurt", "Посмотреть мою юрту")}
          onDone={({ reading, found }: Outcome) => {
            setOpen(step);
            go({ ...state, chapters: [...state.chapters, { missed: reading.kind === "pattern" ? reading.missed : [], unclear: reading.kind === "unknown", found }], finishedAt: last && !state.checks ? Date.now() : null });
          }}
          onNext={() => setOpen(null)}
          reward={<Reward idea={teaches} stages={stages} label={yurtLabel} />}
        />
      );
    }
    if (state.checks && !state.after) {
      return <Check key="after" situation={CHECKS[1 - state.form]} title={tx("Now without any hints", "Теперь без подсказок")} text={tx("The same kind of task as at the start, with another month. Every idea that is right gets its ornament on the yurt.", "Такое же задание, как в начале, но другой месяц. За каждую верную идею часть юрты получит узор.")} onDone={(after) => go({ ...state, after, finishedAt: Date.now() })} />;
    }
    return (
      <Finish
        progress={state} stages={stages} next={next}
        onExtra={(focus) => setExtra({ kind: "extra", situation: newSituation(focus, seed()) })}
        onLater={() => setExtra({ kind: "later", situation: newSituation(["spent"], seed()) })}
        onRestart={() => { setOpen(null); go(null); }}
      />
    );
  }

  if (!progress) return <div ref={top} tabIndex={-1} className="outline-none"><Start onStart={(age, checks) => go(newProgress(age, checks))} stages={stages} label={yurtLabel} /></div>;
  /** Which story is marked in the list; none while a check is on the screen. */
  const current = extra || (progress.checks && !progress.before) ? -1 : step;
  const finished = progress.chapters.length === CHAPTERS.length && open === null && !extra && (!progress.checks || progress.after);
  return (
    <div className={finished ? "mx-auto max-w-4xl" : "grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-10"}>
      <div ref={top} tabIndex={-1} className="min-w-0 scroll-mt-20 outline-none">{content(progress)}</div>
      {!finished && (
        <aside className="max-lg:order-first lg:sticky lg:top-6" aria-label={yurtLabel}>
          <Yurt stages={stages} label={yurtLabel} className="hidden w-full lg:block" />
          <ol className="flex gap-1.5 lg:mt-3 lg:block lg:space-y-2">
            {CHAPTERS.map(({ id, teaches }, index) => (
              <li key={id} className="max-lg:flex-1 lg:flex lg:items-baseline lg:gap-2.5">
                <span aria-hidden="true" className={`block h-2 rounded-full lg:mt-1 lg:h-2.5 lg:w-2.5 lg:shrink-0 lg:rounded-sm ${stages[teaches] !== "none" ? FILL[TONES[teaches]] : index === current ? "bg-ink" : "border border-field-border"}`} />
                <span className={`text-label max-lg:sr-only ${stages[teaches] !== "none" || index === current ? "text-ink" : "text-ink-soft"} ${index === current ? "font-bold" : ""}`}>
                  {stages[teaches] !== "none" ? ideas[teaches].part : tx(...CHAPTERS[index].title)}
                </span>
              </li>
            ))}
          </ol>
        </aside>
      )}
    </div>
  );
}

/** The part that was just earned, or how it can still be earned. */
function Reward({ idea, stages, label }: { idea: Idea; stages: Record<Idea, Stage>; label: string }) {
  const tx = useText();
  const { name, part, rule } = useIdeas()[idea];
  const earned = stages[idea] !== "none";
  return (
    <div className={`mt-6 grid items-center gap-x-6 gap-y-3 rounded-control p-4 sm:grid-cols-[200px_1fr] sm:p-5 ${earned ? "bg-orange-soft" : "bg-cream"}`}>
      <Yurt stages={stages} fresh={idea} label={label} className="w-full max-sm:mx-auto max-sm:max-w-[260px]" />
      <div>
        <p className="text-label font-semibold text-orange-dark">{earned ? tx("You earned a part of your yurt", "Твоя юрта получила новую часть") : tx("This part is still open", "Эта часть пока не получена")}</p>
        <p className="mt-0.5 text-title font-bold">{part}</p>
        <p className="mt-1.5 text-body">{rule}</p>
        <p className="mt-1.5 text-label text-ink-soft">{earned ? `${tx("Idea", "Идея")}: ${name.toLowerCase()}.` : tx("Use the idea in a later story, and the part is yours.", "Примени эту идею в одной из следующих историй, и часть станет твоей.")}</p>
      </div>
    </div>
  );
}

function Start({ onStart, stages, label }: { onStart: (age: Progress["age"], checks: boolean) => void; stages: Record<Idea, Stage>; label: string }) {
  const tx = useText();
  const [age, setAge] = useState<Progress["age"]>(0);
  const ages: [Progress["age"], string][] = [[1, tx("Under 14", "До 14")], [2, "14–17"], [3, tx("18 or more", "18 и больше")], [0, tx("Rather not say", "Не скажу")]];
  const plan = [
    tx("A short check of how you count now.", "Короткая проверка: как ты считаешь сейчас."),
    tx("Seven stories. You answer, the month plays out, and you see what was missed.", "Семь историй. Ты отвечаешь, месяц идёт дальше, и видно, что было упущено."),
    tx("The same kind of check again, and your finished yurt.", "Похожая проверка ещё раз и твоя готовая юрта."),
  ];
  return (
    <section className={`${panel} mx-auto grid max-w-5xl items-center gap-x-10 gap-y-6 md:grid-cols-[1fr_minmax(0,380px)]`} aria-labelledby="start">
      <div>
        <h1 id="start" className="text-page font-bold tracking-[-0.025em]">{tx("Seven stories, one yurt", "Семь историй, одна юрта")}</h1>
        <ol className="mt-5 space-y-3 text-lead">
          {plan.map((line) => <li key={line} className="flex gap-3"><Tick size={20} strokeWidth={2.4} aria-hidden="true" className="mt-0.5 shrink-0 text-orange-dark" />{line}</li>)}
        </ol>
        <p id="age" className="mt-7 text-label font-semibold">{tx("How old are you? It only helps to compare groups.", "Сколько тебе лет? Нужно только для сравнения групп.")}</p>
        <div role="group" aria-labelledby="age" className="ui-segments mt-2 max-w-md max-sm:grid max-sm:grid-cols-2">
          {ages.map(([key, name]) => <button key={key} type="button" aria-pressed={age === key} onClick={() => setAge(key)} className="pointer-coarse:min-h-11">{name}</button>)}
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" onClick={() => onStart(age, true)} className={smallPrimary}>{tx("Start", "Начать")} <ArrowRight size={16} /></button>
          <button type="button" onClick={() => onStart(age, false)} className={smallButton}>{tx("Only the stories", "Только истории")}</button>
        </div>
        <p className="mt-4 max-w-[56ch] text-label text-ink-soft">{tx("About 15 minutes. No account and no name. Your answers stay in this browser, so you can stop and come back.", "Примерно 15 минут. Без аккаунта и имени. Ответы остаются в этом браузере, поэтому можно прерваться и вернуться.")}</p>
      </div>
      <Yurt stages={stages} label={label} className="w-full" />
    </section>
  );
}
