"use client";

import { ArchiveRestore, Banknote, Bell, Bus, CircleSlash2, Clapperboard, Footprints, Gamepad2, Gift, GraduationCap, Headphones, Landmark, type LucideIcon, Mail, Music, PiggyBank, Plus, ShieldCheck, Smartphone, Swords, Tent, Trophy, UserRound, UsersRound } from "lucide-react";
import type { Sure } from "@/lib/course";
import { useText } from "@/lib/language-context";
import type { Fact, Move, Situation, StoryIcon } from "@/lib/learn";
import { FILL, type Tone } from "../tones";
import { useAmount } from "./ideas";

const FACT_ICONS: Record<StoryIcon, LucideIcon> = {
  phone: Smartphone, class: UsersRound, bus: Bus, bank: Landmark, friend: UserRound, family: Bell, goal: PiggyBank, shield: ShieldCheck, club: GraduationCap, game: Trophy, job: Banknote, gift: Gift,
};
export const WISH_ICONS: Record<NonNullable<Situation["wish"]>["icon"], LucideIcon> = {
  sneakers: Footprints, cinema: Clapperboard, game: Swords, headphones: Headphones, concert: Music, gamepad: Gamepad2, festival: Tent,
};

export function useSureNames(): Record<Sure, string> {
  const tx = useText();
  return { guess: tx("A guess", "Наугад"), fairly: tx("Fairly sure", "Скорее верно"), certain: tx("Certain", "Точно верно") };
}

/** The three things that can be done with an amount, and what each of them means. The same words in every battle and in both checks. */
export function useMoves(): { move: Move; name: string; text: string; icon: LucideIcon }[] {
  const tx = useText();
  return [
    { move: "take", name: tx("Put aside", "Отложить"), text: tx("I will need this money", "Эти деньги понадобятся"), icon: ArchiveRestore },
    { move: "leave", name: tx("Do not count", "Не считать"), text: tx("It changes nothing on the card now", "Сейчас на карте ничего не меняется"), icon: CircleSlash2 },
    { move: "add", name: tx("Add", "Прибавить"), text: tx("I can already spend it", "Их уже можно тратить"), icon: Plus },
  ];
}

/** One message. The learner decides about one amount at a time. */
export function Message({ fact }: { fact: Fact }) {
  const tx = useText();
  const fmt = useAmount();
  const Icon = fact.story ? FACT_ICONS[fact.story.icon] : Mail;
  return (
    <div className="land-rise flex gap-3.5 rounded-[20px] border-2 border-border bg-canvas px-4 py-3 md:py-4">
      <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-tone-stone-soft text-ink"><Icon size={21} strokeWidth={1.8} /></span>
      <div className="min-w-0 flex-1">
        <p className="text-label font-semibold text-ink-soft">{fact.story ? tx(...fact.story.from) : tx("Message", "Сообщение")}</p>
        <p className="mt-0.5 text-title font-semibold leading-snug numbers">{tx(...fact.text(fmt(fact.amount)))}</p>
      </div>
    </div>
  );
}

export function MoveButtons({ label, chosen, onChoose }: { label: string; chosen?: Move | null; onChoose: (move: Move) => void }) {
  const moves = useMoves();
  return (
    <div role="group" aria-label={label} className="grid gap-2 md:gap-2.5">
      {moves.map(({ move, name, text, icon: Icon }) => (
        <button key={move} type="button" className="play-button" aria-pressed={chosen === undefined ? undefined : chosen === move} onClick={() => onChoose(move)}>
          <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-orange-soft text-orange-dark"><Icon size={19} strokeWidth={2.2} /></span>
          <span><b className="block text-lead leading-tight">{name}</b><span className="text-label text-ink-soft">{text}</span></span>
        </button>
      ))}
    </div>
  );
}

/** One sum and what has been put aside from it. Orange is what still looks free. */
export function SplitBar({ parts, free, className = "" }: { parts: { amount: number; tone: Tone }[]; free: number; className?: string }) {
  return (
    <div aria-hidden="true" className={`flex h-4 gap-0.5 overflow-hidden rounded-full ${className}`}>
      {parts.map(({ amount, tone }, index) => <span key={index} className={`min-w-1 transition-[flex] duration-500 ${FILL[tone]}`} style={{ flex: `${amount} 1 0%` }} />)}
      {free > 0 && <span className="min-w-1 bg-orange transition-[flex] duration-500" style={{ flex: `${free} 1 0%` }} />}
    </div>
  );
}
