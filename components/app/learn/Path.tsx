"use client";

import { useEffect, useRef } from "react";
import { Flame, Lock, Star } from "lucide-react";
import { CHAPTERS, type Progress, type Stage } from "@/lib/course";
import { useText } from "@/lib/language-context";
import { type Idea, IDEAS } from "@/lib/learn";
import { Stars } from "./Battle";
import { Dragon, Leopard, Monster, Steppe } from "./Creatures";
import { useDragon, useIdeas } from "./ideas";
import Yurt from "./Yurt";

export type Stop = { kind: "before" } | { kind: "story"; index: number } | { kind: "after" } | { kind: "arena" };
const GAP = 178, TOP = 84;
/** Where a stop stands across the path, in percent. */
const ACROSS = [50, 27, 50, 73];

/** The way through the course. One stop is open, the ones behind it can be played again, the ones ahead are still in the dark. */
export default function Path({ progress, stages, days, onOpen, onFinish }: { progress: Progress; stages: Record<Idea, Stage>; days: number; onOpen: (stop: Stop) => void; onFinish: () => void }) {
  const tx = useText();
  const ideas = useIdeas();
  const dragon = useDragon();
  const here = useRef<HTMLLIElement>(null);
  useEffect(() => { here.current?.scrollIntoView?.({ block: "center", behavior: "instant" }); }, []);

  const { checks, before, after, chapters } = progress;
  const over = chapters.length === CHAPTERS.length && (!checks || Boolean(after));
  const stops: { stop: Stop; done: boolean; open: boolean; name: string; note: string; stars?: number }[] = [
    ...(checks ? [{ stop: { kind: "before" } as const, done: Boolean(before), open: !before, name: dragon.name, note: tx("First meeting", "Первая встреча") }] : []),
    ...CHAPTERS.map(({ teaches, title }, index) => ({ stop: { kind: "story", index } as const, done: index < chapters.length, open: index === chapters.length && (!checks || Boolean(before)), name: ideas[teaches].monster, note: tx(...title), stars: chapters[index]?.stars ?? (index < chapters.length ? 1 : 0) })),
    ...(checks ? [{ stop: { kind: "after" } as const, done: Boolean(after), open: chapters.length === CHAPTERS.length && !after, name: dragon.name, note: tx("The last battle", "Последний бой") }] : []),
    { stop: { kind: "arena" }, done: false, open: over, name: tx("Arena", "Арена"), note: tx("A new battle every time", "Каждый раз новый бой") },
  ];
  const lands: { name: string; text: string; from: number }[] = [
    { name: tx("The steppe", "Степь"), text: tx("Money that is already promised", "Деньги, которые уже обещаны"), from: 0 },
    { name: tx("The mountains", "Горы"), text: tx("Money that is not here yet, and money for later", "Деньги, которых ещё нет, и деньги на потом"), from: stops.findIndex(({ stop }) => stop.kind === "story" && stop.index === 3) },
    { name: tx("The pass", "Перевал"), text: tx("Everything at once", "Всё сразу"), from: stops.findIndex(({ stop }) => stop.kind === "story" && stop.index === 5) },
  ];
  const next = stops.findIndex(({ open }) => open);
  const total = chapters.reduce((sum, { stars = 1 }) => sum + stars, 0);

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-12">
      <div className="space-y-5 max-lg:order-2">
        {lands.map((land, place) => {
          const until = lands[place + 1]?.from ?? stops.length;
          const part = stops.slice(land.from, until);
          const x = (index: number) => ACROSS[(land.from + index) % 4];
          const y = (index: number) => TOP + index * GAP;
          return (
            <section key={land.name} aria-label={land.name} className="relative overflow-hidden rounded-[28px] bg-cream">
              <Steppe className="pointer-events-none absolute inset-x-0 bottom-0 h-[260px] w-full" />
              <div className="relative px-5 pt-5 sm:px-7 sm:pt-6"><h2 className="text-title font-bold">{land.name}</h2><p className="text-body text-ink-soft">{land.text}</p></div>
              <ol className="relative mx-auto max-w-[520px]" style={{ height: TOP + part.length * GAP - 44 }}>
                <svg aria-hidden="true" viewBox={`0 0 100 ${TOP + part.length * GAP - 44}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
                  {part.slice(1).map((_, index) => <path key={index} d={`M${x(index)} ${y(index) + 92} C${x(index)} ${y(index) + 122} ${x(index + 1)} ${y(index) + 102} ${x(index + 1)} ${y(index + 1) - 42}`} fill="none" vectorEffect="non-scaling-stroke" stroke={part[index].done ? "var(--orange)" : "var(--border)"} strokeWidth="10" strokeLinecap="round" />)}
                </svg>
                {part.map((item, index) => {
                  const { stop, done, open, name, note, stars } = item;
                  const current = land.from + index === next;
                  const reach = open || (done && stop.kind === "story");
                  const side = x(index) > 50 ? "right-[121px] mr-1" : "left-[121px] ml-1";
                  return (
                    <li key={`${stop.kind}-${index}`} ref={current ? here : undefined} className="absolute flex w-[150px] -translate-x-1/2 flex-col items-center text-center" style={{ left: `${x(index)}%`, top: y(index) - 46 }}>
                      <button
                        type="button" disabled={!reach} onClick={() => onOpen(stop)}
                        aria-label={`${name}. ${note}. ${done ? tx("Done", "Пройдено") : open ? tx("Open", "Открыто") : tx("Locked", "Закрыто")}`}
                        className={`relative grid h-[92px] w-[92px] place-items-center rounded-full border-[3px] border-b-[8px] transition-transform ${current ? "border-orange-dark bg-orange hover:scale-105" : done ? "border-tone-green bg-canvas" : "border-border bg-cream-soft"} ${reach ? "" : "cursor-default"}`}
                      >
                        {stop.kind === "story" && <Monster idea={CHAPTERS[stop.index].teaches} shade={!reach} className="w-[62px]" />}
                        {(stop.kind === "before" || stop.kind === "after") && <Dragon shade={!reach && !done} beaten={stop.kind === "after" && after ? IDEAS.filter((idea) => !after.missed.includes(idea)) : []} className="w-[78px]" />}
                        {stop.kind === "arena" && <Flame size={42} aria-hidden="true" className={reach ? "text-near-black" : "text-field-border"} />}
                        {!reach && !done && <span aria-hidden="true" className="absolute -bottom-2 -right-1 grid h-7 w-7 place-items-center rounded-full border-2 border-border bg-canvas text-ink-soft"><Lock size={14} /></span>}
                      </button>
                      <p className={`mx-auto mt-1 w-fit max-w-[150px] text-label leading-tight ${reach || done ? "text-ink" : "text-ink-soft"}`}><b>{reach || done ? name : "???"}</b><span className="block text-caption text-ink-soft">{note}</span></p>
                      {done && stars ? <Stars count={stars} size={16} className="absolute -top-2 left-1/2 -translate-x-1/2" /> : null}
                      {current && (
                        <div className={`pointer-events-none absolute top-0 flex w-[92px] flex-col items-center ${side}`}>
                          <span className="pop whitespace-nowrap rounded-full bg-near-black px-3 py-1 text-label font-bold text-white">{land.from + index === 0 ? tx("Start here", "Начни тут") : tx("You are here", "Ты здесь")}</span>
                          <Leopard mood={next > 0 ? "happy" : "calm"} className="mt-1 w-[66px]" />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })}
      </div>

      <aside className="space-y-5 lg:sticky lg:top-6">
        <div className="rounded-[24px] border-2 border-border p-4 sm:p-5">
          <p className="text-label text-ink-soft">{over ? tx("The path is done", "Путь пройден") : tx("Now", "Сейчас")}</p>
          <h1 className="text-title font-bold">{next < 0 ? "" : stops[next].name}<span className="font-medium text-ink-soft"> · {stops[next]?.note}</span></h1>
          {next >= 0 && <button type="button" className="play-button play-main mt-3" onClick={() => onOpen(stops[next].stop)}>{next === 0 ? tx("Start", "Начать") : over ? tx("Into the arena", "На арену") : tx("Continue", "Продолжить")}</button>}
          {over && <button type="button" className="play-button mt-2.5 justify-center text-lead font-bold" onClick={onFinish}>{tx("My yurt and certificate", "Моя юрта и сертификат")}</button>}
          <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
            {([[<Star key="i" size={18} aria-hidden="true" className="fill-tone-amber text-ink" />, `${total}/21`, tx("stars", "звёзды")], [null, `${IDEAS.filter((idea) => stages[idea] !== "none").length}/7`, tx("yurt", "юрта")], [<Flame key="i" size={18} aria-hidden="true" className="text-orange-dark" />, String(days), tx("days in a row", "дней подряд")]] as const).map(([icon, value, label]) => (
              <div key={label} className="flex flex-col-reverse justify-end rounded-[14px] bg-cream px-1 py-2.5"><dt className="text-caption text-ink-soft">{label}</dt><dd className="flex items-center justify-center gap-1 text-title font-bold numbers">{icon}{value}</dd></div>
            ))}
          </dl>
        </div>
        <div className="hidden rounded-[24px] border-2 border-border p-5 lg:block">
          <h2 className="text-lead font-bold">{tx("Your yurt", "Твоя юрта")}</h2>
          <p className="mt-0.5 text-label text-ink-soft">{tx("Each monster leaves one part of it.", "Каждый монстр оставляет одну её часть.")}</p>
          <Yurt stages={stages} label={tx("Parts of the yurt earned", "Получено частей юрты")} className="mt-2 w-full" />
        </div>
      </aside>
    </div>
  );
}
