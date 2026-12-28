"use client";

import { useEffect, useRef } from "react";
import { Flame, Lock, Star } from "lucide-react";
import { CHAPTERS, type Progress, type Stage } from "@/lib/course";
import { useText } from "@/lib/language-context";
import { type Idea, IDEAS } from "@/lib/learn";
import { Stars } from "./Battle";
import BigWord from "./BigWord";
import { Dragon, Leopard, Monster, Thing, type ThingName } from "./Creatures";
import { useDragon, useIdeas } from "./ideas";
import Yurt from "./Yurt";

export type Stop = { kind: "before" } | { kind: "story"; index: number } | { kind: "after" } | { kind: "arena" };
const GAP = 218, TOP = 150;
/** Where a stop stands across the path, in percent. */
const ACROSS = [50, 25, 50, 75];
/** What stands by the way in each land: the thing, how far across and down (in percent), and how wide it is. */
const SCENERY: [ThingName, number, number, number][][] = [
  [["yurt", 80, 9, 34], ["fir", 6, 33, 15], ["bush", 88, 40, 20], ["balbal", 88, 62, 11], ["fir", 92, 82, 17], ["bush", 9, 78, 22], ["cloud", 12, 14, 26]],
  [["peaks", 12, 19, 52], ["cloud", 84, 22, 32], ["fir-blue", 92, 62, 16], ["fir-blue", 5, 56, 14], ["cloud", 84, 84, 30]],
  [["peaks-red", 86, 7, 56], ["balbal", 7, 30, 11], ["cloud", 90, 48, 26], ["peaks-red", 8, 70, 48], ["coin", 88, 80, 15], ["coin", 78, 88, 9]],
];
const LANDS = ["reserve", "paid", "pile"] as const;
/** Points along the bend from one stop to the next, in percent across and pixels down. */
const bend = (x0: number, y0: number, x1: number, y1: number) => [0.14, 0.32, 0.5, 0.68, 0.86].map((t) => { const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t, mid = (y0 + y1) / 2; return [a * x0 + b * x0 + c * x1 + d * x1, a * y0 + b * mid + c * mid + d * y1]; });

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
  const lands: { name: string; big: string[]; text: string; from: number }[] = [
    { name: tx("The steppe", "Степь"), big: [tx("STEPPE", "СТЕПЬ")], text: tx("Money that is already promised", "Деньги, которые уже обещаны"), from: 0 },
    { name: tx("The mountains", "Горы"), big: [tx("PEAKS", "ГОРЫ")], text: tx("Money that is not here yet, and money for later", "Деньги, которых ещё нет, и деньги на потом"), from: stops.findIndex(({ stop }) => stop.kind === "story" && stop.index === 3) },
    { name: tx("The pass", "Перевал"), big: [tx("PASS", "ПЕРЕВАЛ")], text: tx("Everything at once", "Всё сразу"), from: stops.findIndex(({ stop }) => stop.kind === "story" && stop.index === 5) },
  ];
  const next = stops.findIndex(({ open }) => open);
  const total = chapters.reduce((sum, { stars = 1 }) => sum + stars, 0);

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-8">
      <div className="max-lg:order-2 max-lg:-mx-4 sm:max-lg:-mx-8">
        {lands.map((land, place) => {
          const until = lands[place + 1]?.from ?? stops.length;
          const part = stops.slice(land.from, until);
          const x = (index: number) => ACROSS[(land.from + index) % 4];
          const y = (index: number) => TOP + index * GAP;
          return (
            <section key={land.name} aria-label={land.name} data-block={LANDS[place]} className="land-of">
              <BigWord rows={land.big} tall={2.2} />
              <div aria-hidden="true" className="absolute inset-0">{SCENERY[place].map(([name, left, top, width], index) => <div key={index} className="scenery" style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, "--deep": (index % 3) + 1 } as React.CSSProperties}><Thing name={name} className="w-full" /></div>)}</div>
              <div className="relative z-10 px-5 pt-5 sm:px-8 sm:pt-7"><h2 className="text-title font-extrabold">{land.name}</h2><p className="max-w-[32ch] text-body font-semibold">{land.text}</p></div>
              <ol className="relative mx-auto max-w-[540px]" style={{ height: TOP + (part.length - 1) * GAP + 158 }}>
                {part.slice(1).flatMap((_, index) => bend(x(index), y(index) + 62, x(index + 1), y(index + 1) - 44).map(([left, top], dot) => <li key={`dot-${index}-${dot}`} aria-hidden="true" className="absolute w-[34px] -translate-x-1/2 -translate-y-1/2" style={{ left: `${left}%`, top }}>{part[index].done ? <Thing name="coin" className="mx-auto w-[26px]" /> : <Thing name="pebble" className="w-full" />}</li>))}
                {part.map((item, index) => {
                  const { stop, done, open, name, note, stars } = item;
                  const current = land.from + index === next;
                  const reach = open || (done && stop.kind === "story");
                  const side = x(index) > 50 ? "right-[96%]" : "left-[96%]";
                  return (
                    <li key={`${stop.kind}-${index}`} ref={current ? here : undefined} className="stop absolute w-[168px] -translate-x-1/2 text-center" style={{ left: `${x(index)}%`, top: y(index) - 128 }}>
                      <button
                        type="button" disabled={!reach} onClick={() => onOpen(stop)}
                        aria-label={`${name}. ${note}. ${done ? tx("Done", "Пройдено") : open ? tx("Open", "Открыто") : tx("Locked", "Закрыто")}`}
                        className={`stop-button ${current ? "stop-now" : ""}`}
                      >
                        <Thing name={current ? "step-now" : done ? "step-done" : "step"} className="absolute inset-x-0 bottom-0 w-full" />
                        <span className="stop-figure">
                          {stop.kind === "story" && <Monster idea={CHAPTERS[stop.index].teaches} mood={done ? "hurt" : "calm"} shade={!reach} className="mx-auto w-[128px]" />}
                          {(stop.kind === "before" || stop.kind === "after") && <Dragon shade={!reach && !done} beaten={stop.kind === "after" && after ? IDEAS.filter((idea) => !after.missed.includes(idea)) : []} className="mx-auto w-[164px]" />}
                          {stop.kind === "arena" && <span className={`mx-auto flex w-[112px] items-end justify-center ${reach ? "" : "opacity-40 grayscale"}`}><Thing name="coin" className="-mr-5 w-[70px]" /><Thing name="coin" className="mb-6 w-[62px]" /></span>}
                        </span>
                        {!reach && !done && <span aria-hidden="true" className="absolute bottom-[26px] left-1/2 grid h-9 w-9 -translate-x-1/2 place-items-center rounded-full bg-near-black text-white"><Lock size={16} strokeWidth={2.6} /></span>}
                      </button>
                      <p className="relative z-10 mx-auto -mt-2 w-fit max-w-[168px] rounded-[14px] bg-white px-3 py-1.5 text-label leading-tight text-ink"><b>{reach || done ? name : "???"}</b><span className="block text-caption text-ink-soft">{note}</span></p>
                      {done && stars ? <Stars count={stars} size={20} className="absolute -top-1 left-1/2 -translate-x-1/2" /> : null}
                      {current && (
                        <div className={`pointer-events-none absolute top-[6px] z-10 flex w-[96px] flex-col items-center ${side}`}>
                          <span className="pop whitespace-nowrap rounded-full bg-near-black px-3 py-1.5 text-label font-bold text-white">{land.from + index === 0 ? tx("Start here", "Начни тут") : tx("You are here", "Ты здесь")}</span>
                          <Leopard mood={next > 0 ? "happy" : "calm"} className="hero-joy mt-1 w-[92px]" />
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
