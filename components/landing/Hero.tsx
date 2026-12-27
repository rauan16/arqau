"use client";

import Image from "next/image";
import { useEffect } from "react";
import { ArrowDown, ArrowUpRight, ChartNoAxesColumn, SlidersHorizontal, Target } from "lucide-react";
import { wakeServer } from "@/lib/api";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import { SAMPLE_SAFE_TO_SPEND, SAMPLE_WAGES as W } from "@/lib/sampleMonth";
import { DemoLink } from "./parts";
import { turn } from "./Reveal";

/**
 * reference/landing: the hero with the cup. Three stages in one column, equal in width, joined by the same arrow:
 * earned, safe to spend, what if. The arrows show the order to read them in, not a sum.
 */
export default function Hero() {
  const tx = useText();
  const locale = useLocale();
  // A sleeping server needs most of a minute, so it starts to wake up before anyone presses "Explore the demo".
  useEffect(() => wakeServer(), []);
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale).replaceAll(" ", "\u00a0");
  const stage = "land-rise flex md:max-lg:flex-1 [&>*]:flex-1";
  const icon = "grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#fbdfc4] text-orange-dark md:max-lg:hidden";
  // Phones: the name on the left, the amount on the right. Wider: one under the other.
  const body = "grid min-w-0 flex-1 items-center gap-x-3 max-md:grid-cols-[minmax(0,1fr)_auto]";
  const amount = "whitespace-nowrap text-[22px] font-medium leading-tight tracking-[-0.03em] numbers max-md:col-start-2 max-md:row-span-2 max-md:row-start-1 md:mt-0.5 lg:text-[clamp(24px,1.9vw,30px)]";
  const note = "text-[14px] leading-[1.4] text-ink-soft";
  return (
    <section id="top" className="relative overflow-hidden bg-[#eee5da] lg:h-[clamp(640px,56.28vw,960px)]">
      <div className="absolute inset-x-0 bottom-0 h-[440px] sm:h-[520px] lg:h-full">
        <Image src="/hero-warm-workspace.jpg" alt="" fill preload sizes="(min-width: 1024px) 100vw, 180vw" className="object-cover object-[72%_100%] lg:object-center" />
        <div className="absolute inset-0 bg-[linear-gradient(#eee5da,transparent_32%)] lg:bg-[linear-gradient(90deg,#eee5da_0%,rgb(238_229_218/0.94)_36%,transparent_56%),linear-gradient(rgb(244_238_230/0.8),transparent_15%)]" />
      </div>

      <div className="land-wrap relative flex h-full flex-col pt-28 max-md:pb-[540px] md:max-lg:pb-[500px] lg:justify-center lg:pb-14 lg:pt-24">
        <p className="land-hero-label text-ink !text-[13px] !tracking-[0.18em] sm:!text-[14px] lg:max-w-[36vw]">{tx("AI financial assistant + earned wages", "ИИ-ассистент и доступ к заработанному")}</p>
        <h1 className="land-h1 mt-5 lg:mt-6">
          <span className="block">{tx("Your money,", "Ваши деньги")}</span>{" "}
          <span className="land-accent block">{tx("before payday.", "до зарплаты.")}</span>
        </h1>
        <p className="land-lead mt-6 max-w-[42ch]">{tx(
          "See what is safe to spend this month, and request part of what you have already earned. Your employer approves and pays it.",
          "Узнайте, сколько можно потратить в этом месяце, и запросите часть уже заработанного. Одобряет и платит работодатель.",
        )}</p>
        <div className="mt-8 flex flex-wrap items-center gap-x-10 gap-y-4">
          <DemoLink />
          <a href="#employers" className="inline-flex min-h-11 items-center gap-2.5 text-[17px] font-medium transition-colors hover:text-orange-dark">
            <span className="border-b border-current pb-0.5">{tx("For employers", "Работодателям")}</span><ArrowUpRight size={20} strokeWidth={1.75} aria-hidden="true" />
          </a>
        </div>
        <p className="land-note mt-8 lg:mt-12">{tx("An early version. The demo needs no account.", "Ранняя версия. Для демо аккаунт не нужен.")}</p>
      </div>

      {/* Read in one direction: down on phones and wide screens, to the right on tablets. */}
      <ol className="absolute inset-x-5 bottom-[190px] flex flex-col sm:inset-x-[5vw] md:bottom-[300px] md:flex-row lg:bottom-auto lg:left-auto lg:right-[var(--land-gutter)] lg:top-[calc(50%+32px)] lg:w-[clamp(290px,23vw,360px)] lg:-translate-y-1/2 lg:flex-col">
        <li className={stage} style={turn(0)}>
          <div className="land-hero-card">
            <span className={icon}><ChartNoAxesColumn size={20} aria-hidden="true" /></span>
            <span className={body}>
              <span className="land-hero-label">{tx("Earned", "Заработано")}</span>
              <span className={amount}>{fmt(W.earned)}</span>
              <span className={note}>{tx("so far this month", "с начала месяца")}</span>
            </span>
          </div>
        </li>
        <HeroArrow order={1} />
        <li className={stage} style={turn(2)}>
          <a href="#safe-to-spend" className="land-hero-card">
            <span className={icon}><Target size={20} aria-hidden="true" /></span>
            <span className={body}>
              <span className="land-hero-label">{tx("Safe to spend", "Можно потратить")}</span>
              <span className={amount}>{fmt(SAMPLE_SAFE_TO_SPEND)}</span>
              <span className={note}>{tx("after bills and plans", "после счетов и планов")}</span>
            </span>
          </a>
        </li>
        <HeroArrow order={3} />
        <li className={stage} style={turn(4)}>
          <a href="#what-if" className="land-hero-card">
            <span className={icon}><SlidersHorizontal size={20} aria-hidden="true" /></span>
            <span className="min-w-0 flex-1">
              <span className="land-hero-label block">{tx("What if", "Что если")}</span>
              <span className="mt-1 block text-[15px] leading-[1.4] text-balance text-ink-soft">{tx("Check a purchase before you make it", "Проверьте покупку, прежде чем платить")}</span>
            </span>
          </a>
        </li>
      </ol>
    </section>
  );
}

/** The arrow between two stages: a disc on the edges of both cards, in line with their icons, so it is seen on any part of the photo. */
function HeroArrow({ order }: { order: number }) {
  return (
    <li aria-hidden="true" className="land-rise relative z-10 h-5 shrink-0 md:max-lg:h-auto md:max-lg:w-5" style={turn(order)}>
      <span className="absolute left-[42px] top-1/2 grid h-9 w-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-orange bg-[#fffdfa] text-orange-dark md:max-lg:left-1/2 md:max-lg:-rotate-90">
        <ArrowDown size={18} strokeWidth={2} />
      </span>
    </li>
  );
}
