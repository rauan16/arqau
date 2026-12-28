"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { CHAPTERS } from "@/lib/course";
import { useText } from "@/lib/language-context";
import { freeAmount } from "@/lib/learn";
import KeepLanguageLink from "../KeepLanguageLink";
import BigWord from "./BigWord";
import { Dragon, Leopard, Monster, Thing } from "./Creatures";
import { useAmount, useIdeas } from "./ideas";
import type { World } from "./world/world";

const [first] = CHAPTERS, [phone, trip] = first.facts;
const ORDER = CHAPTERS.map(({ teaches }) => teaches);
/** How far each screen is scrolled, in screens. The coin takes its time: it has to open. */
const LENGTH = [0.9, 2.1, ...ORDER.map(() => 0.85), 0.9];
const LONG = LENGTH.reduce((sum, length) => sum + length, 0);
const clamp = (value: number, from = 0, to = 1) => Math.min(to, Math.max(from, value));
const ease = (t: number) => t * t * (3 - 2 * t);

/** Ten screens in a row, one colour each: the dragon, the coin that opens, seven monsters, and everything falling down. */
export default function Show() {
  const tx = useText();
  const fmt = useAmount();
  const ideas = useIdeas();
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  /** Without WebGL, or when the reader asked for less motion, the same screens simply follow one another with pictures. */
  const [mode, setMode] = useState<"still" | "loading" | "live">("still");
  const free = freeAmount(first);

  useEffect(() => {
    if (!("matchMedia" in window) || !("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const probe = document.createElement("canvas").getContext("webgl2");
    if (!probe) return;
    probe.getExtension("WEBGL_lose_context")?.loseContext();
    let stop = () => {}, over = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- only the browser knows whether it can draw this
    setMode("loading");
    void import("./world/world").then(({ createWorld }) => {
      if (over || !root.current || !canvas.current) return;
      const part = 1.25 / first.start.amount;
      const world = createWorld(canvas.current, ORDER, [
        { color: ["#1c43c4", "#6b97ff"], thick: Math.max(0.16, phone.amount * part), mark: false, surface: "clay" },
        { color: ["#d11a72", "#ff8cc4"], thick: trip.amount * part, mark: false, surface: "clay" },
        { thick: free * part },
      ]);
      stop = run(root.current, world, () => setMode("live"));
    }).catch(() => setMode("still"));
    return () => { over = true; stop(); };
  }, [free]);

  const screens = [
    {
      block: "hero", word: tx("MONSTERS/EAT YOUR/MONEY", "МОНСТРЫ/ЕДЯТ ТВОИ/ДЕНЬГИ").split("/"),
      picture: <><Dragon first className="w-[min(96%,640px)]" /><Leopard first className="absolute bottom-0 left-[2%] w-[24%] max-w-[150px]" /></>,
      text: (
        <>
          <h1 className="sr-only">{tx("Monsters eat your money. Learn to beat them.", "Твои деньги едят монстры. Научись их побеждать.")}</h1>
          <p className="show-lead">{tx("A free game about money for teenagers. Walk the path, beat seven monsters and learn to see how much you can really spend.", "Бесплатная игра о деньгах для подростков. Пройди путь, победи семь монстров и научись видеть, сколько на самом деле можно потратить.")}</p>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2"><Play /><KeepLanguageLink href="/learn/teachers" className="inline-flex min-h-11 items-center text-body font-bold underline underline-offset-4">{tx("I am a teacher", "Я учитель")}</KeepLanguageLink></div>
        </>
      ),
    },
    {
      block: "coin", word: tx("IS IT/FREE?", "А ОНИ/СВОБОДНЫ?").split("/"),
      picture: <Thing name="coin" className="w-[min(64%,340px)]" />,
      text: (
        <>
          <h2 className="show-title">{tx("The money is there. Is it free?", "Деньги есть. А свободны ли они?")}</h2>
          <dl className="mt-3 space-y-1.5">
            {([[tx(...first.start.label), first.start.amount, "#ffc21a"], [tx(...trip.story!.what), trip.amount, "#ff5ca8"], [tx(...phone.story!.what), phone.amount, "#4f80ff"], [tx("Really free", "Действительно свободно"), free, "#ffc21a"]] as const).map(([name, amount, color], index) => (
              <div key={name} className="show-row flex items-center justify-between gap-4" style={{ "--row": index } as React.CSSProperties}>
                <dt className="flex items-center gap-2.5 text-body"><span aria-hidden="true" className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ background: color }} />{name}</dt>
                <dd className={`whitespace-nowrap font-bold numbers ${index === 3 ? "text-figure" : "text-lead"}`}>{index === 1 || index === 2 ? "−" : ""}{fmt(amount)}</dd>
              </div>
            ))}
          </dl>
        </>
      ),
    },
    ...ORDER.map((idea, index) => ({
      block: idea as string, word: ideas[idea].big,
      picture: <Monster idea={idea} className="w-[min(82%,460px)]" />,
      text: (
        <>
          <p className="text-label font-bold numbers">{tx(`Monster ${index + 1} of 7`, `Монстр ${index + 1} из 7`)}</p>
          <h2 className="show-title">{ideas[idea].monster}</h2>
          <p className="mt-1 text-lead leading-snug">{ideas[idea].habit}</p>
          <p className="show-says">{ideas[idea].lie}</p>
        </>
      ),
    })),
    {
      block: "pile", word: tx("BEAT/THEM ALL", "ПОБЕДИ/ИХ ВСЕХ").split("/"),
      picture: <div className="flex items-end justify-center">{(["spent", "bills", "goals"] as const).map((idea) => <Monster key={idea} idea={idea} className="-mx-[3%] w-[36%]" />)}</div>,
      text: (
        <>
          <h2 className="show-title">{tx("Seven monsters, seven mistakes", "Семь монстров — семь ошибок")}</h2>
          <p className="mt-1 text-lead leading-snug">{tx("Learn the trick of each, and it stops working on you.", "Разгадай уловку каждого, и она перестанет на тебя действовать.")}</p>
          <div className="mt-4"><Play /></div>
        </>
      ),
    },
  ];

  return (
    <div ref={root} className="show" data-mode={mode} style={{ "--long": LONG } as React.CSSProperties}>
      <div className="show-stage">
        {screens.map(({ block, word, picture, text }, index) => (
          <section key={block} data-screen data-block={block} className="show-screen">
            <div data-back className="show-back" style={{ zIndex: index }}><BigWord rows={word} /></div>
            <div className="show-picture" aria-hidden="true">{picture}</div>
            <div data-copy className="show-copy"><div>{text}</div></div>
          </section>
        ))}
        {mode !== "still" && <canvas ref={canvas} aria-hidden="true" className="show-canvas" />}
      </div>
    </div>
  );
}

function Play() {
  const tx = useText();
  return <KeepLanguageLink href="/learn/course" className="play-button play-main !w-fit !px-7">{tx("Play", "Играть")} <ArrowRight size={20} aria-hidden="true" /></KeepLanguageLink>;
}

/** Ties the scroll and the finger to the world. Returns how to let go. */
function run(root: HTMLElement, world: World, ready: () => void) {
  const stage = root.firstElementChild as HTMLElement;
  const screens = [...root.querySelectorAll<HTMLElement>("[data-screen]")].map((screen) => ({ back: screen.querySelector<HTMLElement>("[data-back]")!, copy: screen.querySelector<HTMLElement>("[data-copy]")! }));
  const pointer = { x: 0, y: 0, live: false };
  let still = 0, frame = 0, seen = true, width = 0, height = 0, shown = -1;
  const measure = () => { width = stage.clientWidth; height = stage.clientHeight; world.resize(width, height); };
  const point = (x: number, y: number) => { const box = stage.getBoundingClientRect(); pointer.x = ((x - box.left) / box.width) * 2 - 1; pointer.y = 1 - ((y - box.top) / box.height) * 2; pointer.live = true; still = performance.now(); };
  const mouse = (event: PointerEvent) => { if (event.pointerType !== "touch") point(event.clientX, event.clientY); };
  // A finger that scrolls takes the coin along.
  const touch = (event: TouchEvent) => { const [finger] = event.touches; if (finger) point(finger.clientX, finger.clientY); };
  const poke = () => world.poke();

  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    if (now - still > 3500) pointer.live = false;
    let left = clamp(-root.getBoundingClientRect().top / height, 0, LONG - 0.001), index = 0;
    while (left >= LENGTH[index]) left -= LENGTH[index++];
    const turn = left / LENGTH[index], hold = index === 1 ? 0.72 : index === 0 ? 0.12 : 0.36, move = index < screens.length - 1 ? clamp((turn - hold) / (1 - hold)) : 0;
    const at = index + move, burst = index === 1 ? clamp((turn - 0.08) / 0.5) : index > 1 ? 1 : 0;
    world.frame(now, { at, turn, burst, pointer });
    root.style.setProperty("--burst", burst.toFixed(3));
    screens.forEach(({ back, copy }, screen) => {
      // The next colour opens like a circle around the figure.
      const open = screen === 0 ? 1 : ease(clamp((at - screen + 0.62) / 0.5)), covered = at > screen + 0.9;
      back.style.visibility = open === 0 || covered ? "hidden" : "visible";
      if (!covered && open > 0) { back.style.clipPath = open === 1 ? "none" : `circle(${(open * Math.hypot(width, height) * 0.62).toFixed(0)}px at 50% 46%)`; back.style.setProperty("--slide", (at - screen).toFixed(3)); }
      const near = clamp(1 - (Math.abs(at - screen) - 0.12) / 0.26);
      copy.style.opacity = near.toFixed(2); copy.style.visibility = near > 0 ? "visible" : "hidden"; copy.style.transform = `translateY(${((screen - at) * 60).toFixed(1)}px)`;
    });
    if (shown < 0) { shown = 0; ready(); }
  }
  const start = () => { if (!frame && seen && !document.hidden) frame = requestAnimationFrame(tick); };
  const stop = () => { cancelAnimationFrame(frame); frame = 0; };
  const watch = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; if (seen) start(); else stop(); });
  const size = new ResizeObserver(measure);
  const hide = () => (document.hidden ? stop() : start());
  measure(); watch.observe(root); size.observe(stage); start();
  stage.addEventListener("pointermove", mouse, { passive: true }); stage.addEventListener("touchmove", touch, { passive: true }); stage.addEventListener("touchstart", touch, { passive: true }); stage.addEventListener("click", poke);
  document.addEventListener("visibilitychange", hide);
  return () => { stop(); watch.disconnect(); size.disconnect(); stage.removeEventListener("pointermove", mouse); stage.removeEventListener("touchmove", touch); stage.removeEventListener("touchstart", touch); stage.removeEventListener("click", poke); document.removeEventListener("visibilitychange", hide); world.dispose(); };
}
