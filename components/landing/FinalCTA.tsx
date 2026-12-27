"use client";

import Image from "next/image";
import { useText } from "@/lib/language-context";
import { AccessLink, DemoLink, PilotLink, Title } from "./parts";

/** The banner of 05.png: Almaty at sunset, fading into black under the words. Below it the three ways in, named as in PricingSection. */
export default function FinalCTA() {
  const tx = useText();
  const ways = [
    { who: tx("I want to look first", "Хочу сначала посмотреть"), name: tx("Demo", "Демо"), action: <DemoLink className="btn-primary w-full !px-3 lg:!px-4" /> },
    { who: tx("I represent a company", "Я представляю компанию"), name: tx("Company Pilot", "Пилот для компании"), action: <PilotLink className="btn-light w-full !px-3 lg:!px-4" /> },
    { who: tx("I am an employee", "Я сотрудник"), name: tx("Employee Early Access", "Ранний доступ для сотрудников"), action: <AccessLink className="btn-light w-full !px-3 lg:!px-4" /> },
  ];
  return (
    <section id="start" className="bg-canvas">
      <div className="land-dark relative overflow-hidden rounded-[24px] bg-near-black">
        {/* On phones the photo closes the banner, under the buttons. From 1024px it stands beside the words. */}
        <div className="lg:relative">
          <div className="absolute inset-x-0 bottom-0 h-[220px] lg:inset-y-0 lg:left-auto lg:h-auto lg:w-[62%]">
            <Image src="/landing/almaty.webp" alt="" fill sizes="(min-width: 1024px) 62vw, 100vw" className="object-cover object-[100%_50%]" />
            <div className="absolute inset-0 bg-[linear-gradient(var(--near-black),transparent_60%)] lg:bg-[linear-gradient(90deg,var(--near-black),rgb(14_12_10/0.55)_30%,transparent_60%)]" />
          </div>
          <div className="land-wrap relative pt-14 lg:py-20">
            <Title className="max-w-[15ch] lg:!text-[clamp(40px,3.7vw,58px)]" first={tx("Know your month", "Знайте свой месяц")} second={tx("before payday", "до\u00a0зарплаты")} />
            <p className="land-lead mt-5 max-w-[42ch]">{tx("Look at it as an employee and as an owner, or talk to us about your team.", "Посмотрите на него глазами сотрудника и владельца или обсудите с нами вашу команду.")}</p>
          </div>
        </div>
        <div className="land-wrap relative grid gap-x-8 gap-y-7 pb-[250px] pt-10 md:grid-cols-3 lg:gap-x-12 lg:pb-12 lg:pt-9">
          {ways.map(({ who, name, action }) => (
            <article key={name} className="flex flex-col border-t border-white/20 pt-5">
              <p className="text-[15px] leading-snug text-white/75">{who}</p>
              <h3 className="mb-5 mt-1 text-[21px] font-semibold leading-[1.2] tracking-[-0.025em] lg:text-[24px]">{name}</h3>
              <div className="mt-auto">{action}</div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
