"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import { ArrowRight, ArrowUpRight, ChartNoAxesColumn, SlidersHorizontal, Target } from "lucide-react";
import { wakeServer } from "@/lib/api";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import { SAMPLE_SAFE_TO_SPEND, SAMPLE_WAGES as W } from "@/lib/sampleMonth";
import HeroLines from "./HeroLines";
import { DemoLink } from "./parts";

/** Earned pay day by day: it grows with every approved shift of the sample employee. */
const EARNED = Array.from({ length: W.today }, (_, i) => {
  const share = W.approved.filter((day) => day <= i + 1).length / W.approved.length;
  return `${((i / (W.today - 1)) * 200).toFixed(1)},${(38 - share * 32).toFixed(1)}`;
}).join(" ");

/** reference/landing: the hero with the cup. The cards stand at the same share of the picture as there. */
export default function Hero() {
  const tx = useText();
  const locale = useLocale();
  const section = useRef<HTMLElement>(null);
  const whatIf = useRef<HTMLAnchorElement>(null);
  const earned = useRef<HTMLDivElement>(null);
  const safe = useRef<HTMLAnchorElement>(null);
  // A sleeping server needs most of a minute, so it starts to wake up before anyone presses "Explore the demo".
  useEffect(() => wakeServer(), []);
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale).replaceAll(" ", "\u00a0");
  const icon = "grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#fbdfc4] text-orange max-sm:hidden";
  const amount = "mt-1 whitespace-nowrap text-[clamp(20px,1.8vw,28px)] font-medium leading-tight tracking-[-0.03em] numbers";
  return (
    <section ref={section} id="top" className="relative overflow-hidden bg-[#eee5da] lg:h-[clamp(640px,56.28vw,960px)]">
      <div className="absolute inset-x-0 bottom-0 h-[440px] sm:h-[520px] lg:h-full">
        <Image src="/hero-warm-workspace.jpg" alt="" fill preload sizes="(min-width: 1024px) 100vw, 180vw" className="object-cover object-[72%_100%] lg:object-center" />
        <div className="absolute inset-0 bg-[linear-gradient(#eee5da,transparent_32%)] lg:bg-[linear-gradient(90deg,#eee5da_0%,rgb(238_229_218/0.86)_26%,transparent_54%),linear-gradient(rgb(244_238_230/0.8),transparent_15%)]" />
      </div>

      <div className="land-wrap relative flex h-full flex-col pt-28 max-lg:pb-[430px] sm:max-lg:pb-[500px] lg:justify-center lg:pb-14 lg:pt-24">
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

      <HeroLines section={section} whatIf={whatIf} earned={earned} safe={safe} />

      <div className="land-rise absolute inset-x-5 bottom-[276px] grid grid-cols-2 items-stretch gap-3 sm:inset-x-[5vw] sm:bottom-[340px] lg:contents">
        <a ref={whatIf} href="#what-if" className="land-hero-card max-lg:!hidden lg:absolute lg:left-[44%] lg:top-[16.4%] lg:w-[max(19.2%,240px)]">
          <span className={icon}><SlidersHorizontal size={20} aria-hidden="true" /></span>
          <span className="min-w-0 flex-1 pb-1 pr-6">
            <span className="land-hero-label block">{tx("What if", "Что если")}</span>
            <span className="mt-2 block text-[14px] leading-[1.45] text-ink-soft">{tx("Check a purchase before you make it", "Проверьте покупку, прежде чем платить")}</span>
          </span>
          <ArrowRight size={20} strokeWidth={1.75} aria-hidden="true" className="absolute bottom-5 right-5" />
        </a>
        <div ref={earned} className="land-hero-card order-2 lg:absolute lg:left-[74.7%] lg:top-[24.4%] lg:w-[max(19.4%,240px)]">
          <span className={icon}><ChartNoAxesColumn size={20} aria-hidden="true" /></span>
          <span className="min-w-0 flex-1">
            <span className="land-hero-label block">{tx("Earned so far", "Заработано")}</span>
            <span className={`${amount} block`}>{fmt(W.earned)}</span>
            <svg aria-hidden="true" viewBox="0 0 204 42" className="mt-2 block w-full overflow-visible" fill="none">
              <polygon points={`0,42 ${EARNED} 200,42`} fill="var(--orange)" opacity="0.1" />
              <polyline points={EARNED} stroke="var(--orange)" strokeWidth="1.5" strokeLinejoin="round" />
              <circle cx="200" cy="6" r="3" fill="var(--orange)" />
            </svg>
          </span>
        </div>
        <a ref={safe} href="#safe-to-spend" className="land-hero-card lg:absolute lg:left-[74.2%] lg:top-[49.8%] lg:w-[max(19%,240px)]">
          <span className={icon}><Target size={20} aria-hidden="true" /></span>
          <span className="min-w-0 flex-1">
            <span className="land-hero-label block">{tx("Safe to spend", "Можно потратить")}</span>
            <span className={`${amount} block`}>{fmt(SAMPLE_SAFE_TO_SPEND)}</span>
            <span className="mt-1 block text-[14px] text-ink-soft">{tx("this month", "в этом месяце")}</span>
          </span>
          <ArrowRight size={20} strokeWidth={1.75} aria-hidden="true" className="absolute bottom-5 right-5 max-sm:hidden" />
        </a>
      </div>
    </section>
  );
}
