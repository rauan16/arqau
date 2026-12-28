"use client";

import { useState } from "react";
import { ArrowRight, Check, Copy, Printer, Share2, X } from "lucide-react";
import type { CheckResult, Progress, Stage } from "@/lib/course";
import { useLocale, useText } from "@/lib/language-context";
import { type Idea, IDEAS } from "@/lib/learn";
import { encodeResult, resultOf, score } from "@/lib/resultCode";
import KeepLanguageLink from "../KeepLanguageLink";
import { field, labelText, panel, smallButton, smallPrimary } from "../ui";
import { useSureNames } from "./Card";
import { useIdeas } from "./ideas";
import Yurt from "./Yurt";

/** What the learner takes away: the yurt with a certificate, what changed between the checks, and a code to pass on. */
export default function Finish({ progress, stages, next, onExtra, onMap, onLater, onRestart }: {
  progress: Progress; stages: Record<Idea, Stage>; next: string; onExtra: (focus: Idea[]) => void; onMap: () => void; onLater: () => void; onRestart: () => void;
}) {
  const tx = useText();
  const locale = useLocale();
  const ideas = useIdeas();
  const [name, setName] = useState("");
  const { before, after, later } = progress;
  const earned = IDEAS.filter((idea) => stages[idea] !== "none");
  const plain = IDEAS.filter((idea) => stages[idea] !== "gold");
  const day = progress.finishedAt && new Date(progress.finishedAt).toLocaleDateString(locale === "ru" ? "ru-RU" : "en-GB", { day: "numeric", month: "long", year: "numeric" });

  return (
    <div className="space-y-6">
      <section className="certificate rounded-panel border-2 border-orange bg-canvas p-5 text-center sm:p-8" aria-labelledby="yurt-done">
        <p className="text-label font-semibold text-orange-dark">ARQAU Practice</p>
        <h1 id="yurt-done" className="mt-1 text-figure font-bold tracking-[-0.02em] sm:text-page">{earned.length === IDEAS.length ? tx("Your yurt is standing", "Твоя юрта стоит") : tx(`Your yurt has ${earned.length} of 7 parts`, `В твоей юрте ${earned.length} из 7 частей`)}</h1>
        <Yurt stages={stages} label={tx("Parts of the yurt earned", "Получено частей юрты")} className="mx-auto mt-3 w-full max-w-[520px]" />
        {name.trim() && <p className="mt-3 break-words text-figure font-bold">{name.trim()}</p>}
        <p className="mx-auto mt-2 max-w-[52ch] text-body text-ink-soft">
          {tx("Beat seven monsters and learned to tell free money from promised money.", "Побеждены семь монстров, пройден путь о том, как отличить свободные деньги от обещанных.")}
          {before && after && <> <b className="text-ink">{tx(`Ideas right without hints: ${score(before)} of 7 before, ${score(after)} of 7 after.`, `Верных идей без подсказок: до — ${score(before)} из 7, после — ${score(after)} из 7.`)}</b></>}
        </p>
        {day && <p className="mt-1.5 text-label text-ink-soft">{day}</p>}
        <div className="mx-auto mt-5 flex max-w-md flex-wrap items-end justify-center gap-3 print:hidden">
          <label className={`${labelText} min-w-[180px] flex-1 text-left`}>{tx("Your name for the certificate", "Имя для сертификата")}
            <input className={field} maxLength={60} autoComplete="off" value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <button type="button" onClick={() => window.print()} className={smallButton}><Printer size={16} /> {tx("Print or save as PDF", "Распечатать или PDF")}</button>
        </div>
        <p className="mt-2 text-caption text-ink-soft print:hidden">{tx("The name stays on this screen and is not saved.", "Имя остаётся только на этом экране и не сохраняется.")}</p>
      </section>

      <div className="space-y-6 print:hidden">
        {before && after && <Change before={before} after={after} />}

        <section className={panel} aria-labelledby="more">
          <h2 id="more" className="text-title font-bold">{plain.length ? tx("Finish the ornaments", "Собери все узоры") : tx("Every part has its ornament", "У каждой части есть узор")}</h2>
          <p className="mt-1.5 max-w-[62ch] text-body">
            {plain.length
              ? <>{tx("Still without one:", "Пока без узора:")} <b>{plain.map((idea) => ideas[idea].name.toLowerCase()).join(", ")}</b>. {tx("Win a battle in the arena without a mistake in the idea.", "Победи на арене, не ошибившись в этой идее.")}</>
              : tx("The arena never ends, if you want to keep the skill.", "Арена не заканчивается, если хочется сохранить навык.")}
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" onClick={() => onExtra(plain)} className={smallPrimary}>{tx("Into the arena", "На арену")} <ArrowRight size={16} /></button>
            <button type="button" onClick={onMap} className={smallButton}>{tx("Back to the map", "К карте")}</button>
            <KeepLanguageLink href={next} className={smallButton}>{tx("See a whole month in ARQAU", "Посмотреть целый месяц в ARQAU")}</KeepLanguageLink>
            <button type="button" onClick={onRestart} className={smallButton}>{tx("Start again", "Начать заново")}</button>
          </div>
        </section>

        <Code progress={progress} />
        {before && after && (
          <section className={panel} aria-labelledby="later">
            <h2 id="later" className="text-title font-bold">{tx("Come back in a week", "Возвращайся через неделю")}</h2>
            <p className="mt-1.5 max-w-[62ch] text-body">{later
              ? tx(`Your last fight: ${score(later)} of 7, ${later.days} days after the course. It is already in your code.`, `Последний бой: ${score(later)} из 7, дней после курса: ${later.days}. Он уже есть в твоём коде.`)
              : tx("Remembering today is easy. One more fight in a week shows what has really stayed.", "Сегодня помнить легко. Ещё один бой через неделю покажет, что осталось на самом деле.")}</p>
            <button type="button" onClick={onLater} className={`${smallButton} mt-4`}>{tx("Fight the dragon again", "Сразиться с драконом ещё раз")}</button>
          </section>
        )}
      </div>
    </div>
  );
}

function Change({ before, after }: { before: CheckResult; after: CheckResult }) {
  const tx = useText();
  const ideas = useIdeas();
  const sureNames = useSureNames();
  const mark = (right: boolean) => (
    <span className={`inline-flex items-center gap-1.5 font-semibold ${right ? "text-success" : "text-danger"}`}>{right ? <Check size={16} aria-hidden="true" /> : <X size={16} aria-hidden="true" />}{right ? tx("Right", "Верно") : tx("Missed", "Упущено")}</span>
  );
  return (
    <section className={panel} aria-labelledby="change">
      <h2 id="change" className="text-title font-bold">{tx("What changed", "Что изменилось")}</h2>
      <p className="mt-2 text-display font-bold tracking-[-0.03em] numbers">{score(before)} → {score(after)} <span className="text-title font-semibold tracking-normal text-ink-soft">{tx("of 7 ideas", "из 7 идей")}</span></p>
      <table className="ui-table mt-4">
        <thead><tr><th scope="col">{tx("Idea", "Идея")}</th><th scope="col">{tx("Before", "До")}</th><th scope="col">{tx("After", "После")}</th></tr></thead>
        <tbody>
          {IDEAS.map((idea) => <tr key={idea}><td>{ideas[idea].name}</td><td>{mark(!before.missed.includes(idea))}</td><td>{mark(!after.missed.includes(idea))}</td></tr>)}
          <tr><td>{tx("How sure you were", "Твоя уверенность")}</td><td>{sureNames[before.sure]}</td><td>{sureNames[after.sure]}</td></tr>
        </tbody>
      </table>
      <p className="mt-3 text-label text-ink-soft">{tx("This is practice, not a test of financial literacy. A second try is often a little better by itself.", "Это практика, а не проверка финансовой грамотности. Вторая попытка часто чуть лучше сама по себе.")}</p>
    </section>
  );
}

function Code({ progress }: { progress: Progress }) {
  const tx = useText();
  const locale = useLocale();
  const [copied, setCopied] = useState(false);
  const result = resultOf(progress, locale === "ru");
  if (!result) return null;
  const code = encodeResult(result);
  const message = `ARQAU Practice: ${score(result.before)} → ${score(result.after)} / 7. ${code}`;
  const canShare = typeof navigator !== "undefined" && "share" in navigator;
  return (
    <section className={panel} aria-labelledby="code">
      <h2 id="code" className="text-title font-bold">{tx("Your result as a code", "Твой результат в виде кода")}</h2>
      <p className="mt-1.5 max-w-[62ch] text-body">{tx("Doing this with a class or for a study? Send the code to your teacher. The site does not send it anywhere by itself.", "Проходишь с классом или для исследования? Отправь код учителю. Сам сайт его никуда не отправляет.")}</p>
      <p className="mt-4 break-all rounded-control bg-cream p-4 text-center text-title font-bold tracking-[0.04em] numbers">{code}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" className={smallPrimary} onClick={async () => { try { await navigator.clipboard.writeText(message); setCopied(true); } catch { setCopied(false); } }}><Copy size={16} /> {copied ? tx("Copied", "Скопировано") : tx("Copy my result", "Скопировать результат")}</button>
        {canShare && <button type="button" className={smallButton} onClick={() => navigator.share({ text: message }).catch(() => {})}><Share2 size={16} /> {tx("Share", "Поделиться")}</button>}
      </div>
      <p className="mt-3 max-w-[62ch] text-label text-ink-soft">{tx("Inside: which heads of the dragon were beaten, how sure you were, your age group and a random number. No name, no device, no place.", "Внутри: какие головы дракона побеждены, твоя уверенность, возрастная группа и случайное число. Без имени, устройства и места.")}</p>
    </section>
  );
}
