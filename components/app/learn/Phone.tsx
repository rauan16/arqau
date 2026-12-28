"use client";

import { Banknote, Bell, Bus, Clapperboard, Footprints, Gamepad2, Gift, GraduationCap, Headphones, Landmark, type LucideIcon, Music, PiggyBank, ShieldCheck, Smartphone, Swords, Tent, Trophy, UserRound, UsersRound } from "lucide-react";
import { useText } from "@/lib/language-context";
import type { Situation, StoryIcon } from "@/lib/learn";
import { useAmount } from "./ideas";

export const FACT_ICONS: Record<StoryIcon, LucideIcon> = {
  phone: Smartphone, class: UsersRound, bus: Bus, bank: Landmark, friend: UserRound, family: Bell, goal: PiggyBank, shield: ShieldCheck, club: GraduationCap, game: Trophy, job: Banknote, gift: Gift,
};
export const WISH_ICONS: Record<NonNullable<Situation["wish"]>["icon"], LucideIcon> = {
  sneakers: Footprints, cinema: Clapperboard, game: Swords, headphones: Headphones, concert: Music, gamepad: Gamepad2, festival: Tent,
};

/** The story as it reaches a teenager: a balance, something to want, and messages that say what the balance does not. */
export default function Phone({ situation, children, className = "" }: { situation: Situation; children?: React.ReactNode; className?: string }) {
  const tx = useText();
  const fmt = useAmount();
  const { wish, start, facts } = situation;
  const Wish = wish && WISH_ICONS[wish.icon];
  return (
    <div className={`rounded-[32px] border-[7px] border-near-black bg-cream-soft p-2.5 ${className}`}>
      <div className="rounded-[20px] bg-near-black px-5 pb-5 pt-4 text-white">
        <p className="text-label text-white/75">{tx(...start.label)}</p>
        <p className="mt-0.5 text-[34px] font-semibold leading-tight tracking-[-0.035em] numbers">{fmt(start.amount)}</p>
      </div>
      {wish && Wish && (
        <div className="mt-2 flex items-center gap-3 rounded-[16px] bg-orange-soft p-3">
          <span aria-hidden="true" className="grid h-12 w-12 shrink-0 place-items-center rounded-[12px] bg-orange text-near-black"><Wish size={24} strokeWidth={1.8} /></span>
          <p className="min-w-0 flex-1 text-body font-semibold">{tx(...wish.name)}</p>
          <p className="whitespace-nowrap text-lead font-bold numbers">{fmt(wish.price)}</p>
        </div>
      )}
      <ul className="mt-2 space-y-2">
        {facts.map(({ story, amount, text }, index) => {
          const Icon = story && FACT_ICONS[story.icon];
          return (
            <li key={index} className="land-rise flex gap-3 rounded-[16px] bg-canvas p-3" style={{ "--order": index + 1 } as React.CSSProperties}>
              {Icon && <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-tone-stone-soft text-ink"><Icon size={17} strokeWidth={1.8} /></span>}
              <div className="min-w-0 flex-1">
                {story && <p className="flex justify-between gap-3 text-caption text-ink-soft"><span className="font-semibold text-ink">{tx(...story.from)}</span></p>}
                <p className="text-body numbers">{tx(...text(fmt(amount)))}</p>
              </div>
            </li>
          );
        })}
      </ul>
      {children}
    </div>
  );
}
