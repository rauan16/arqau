"use client";

import Image from "next/image";
import { useText } from "@/lib/language-context";
import { DemoLink, PilotLink, Title } from "./parts";

/** The banner of 05.png: Almaty at sunset, fading into black under the words. */
export default function FinalCTA() {
  const tx = useText();
  return (
    <section id="start" className="bg-canvas">
      <div className="land-dark relative overflow-hidden rounded-[24px] bg-near-black">
        <div className="absolute inset-x-0 bottom-0 h-[220px] lg:inset-y-0 lg:left-auto lg:h-auto lg:w-[62%]">
          <Image src="/landing/almaty.webp" alt="" fill sizes="(min-width: 1024px) 62vw, 100vw" className="object-cover object-[100%_50%]" />
          <div className="absolute inset-0 bg-[linear-gradient(var(--near-black),transparent_60%)] lg:bg-[linear-gradient(90deg,var(--near-black),rgb(14_12_10/0.55)_30%,transparent_60%)]" />
        </div>
        <div aria-hidden="true" className="absolute bottom-0 left-0 hidden h-1/2 w-1/2 bg-[radial-gradient(80%_100%_at_0%_100%,rgb(237_92_24/0.42),transparent_75%)] lg:block" />
        <div className="land-wrap relative pb-[250px] pt-14 lg:py-16">
          <Title className="max-w-[15ch] lg:!text-[clamp(40px,3.7vw,58px)]" first={tx("Know your month", "Знайте свой месяц")} second={tx("before payday", "до\u00a0зарплаты")} />
          <p className="land-lead mt-5 max-w-[42ch]">{tx("Look at it as an employee and as an owner, or talk to us about your team.", "Посмотрите на него глазами сотрудника и владельца или обсудите с нами вашу команду.")}</p>
          <div className="mt-8 flex flex-wrap gap-4"><DemoLink /><PilotLink className="btn-light" /></div>
        </div>
      </div>
    </section>
  );
}
