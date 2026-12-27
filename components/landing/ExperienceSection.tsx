"use client";

import { ArrowRight, ArrowUpRight, Building2, UserRound } from "lucide-react";
import KeepLanguageLink from "@/components/app/KeepLanguageLink";
import { useText } from "@/lib/language-context";
import { Badge, ScreenPicture, Title } from "./parts";

/** The way into the living product. Not a video: everything here opens the demo. */
export default function ExperienceSection() {
  const tx = useText();
  const roles = [
    { Icon: UserRound, name: tx("As an employee", "Как сотрудник"), text: tx("See what is safe to spend, check a purchase, request part of your earned pay.", "Узнайте, сколько можно потратить, проверьте покупку, запросите часть заработанного.") },
    { Icon: Building2, name: tx("As a company owner", "Как владелец компании"), text: tx("See the team, set the limits, decide on requests.", "Посмотрите команду, задайте лимиты, решите по запросам.") },
  ];
  return (
    <section id="experience" className="land-section bg-canvas">
      <div className="land-wrap">
        <Badge>{tx("Experience ARQAU", "Попробуйте ARQAU")}</Badge>
        <Title className="lg:!text-[clamp(40px,4.2vw,64px)]" first={tx("Do not take our word for it.", "Не верьте на слово.")} second={tx("Open it.", "Откройте сами.")} />
        <p className="land-lead mt-4">{tx("A working product with a sample company. No account, no email.", "Работающий продукт с компанией-примером. Без аккаунта и email.")}</p>
        <div className="mt-10 grid items-stretch gap-6 lg:mt-14 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)] lg:gap-10">
          <KeepLanguageLink href="/demo" aria-label={tx("Open the live demo", "Открыть живое демо")} className="group relative block overflow-hidden rounded-[24px] bg-orange pl-6 pt-6 sm:pl-10 sm:pt-10">
            <ScreenPicture
              desktop="what-if" phone="what-if-phone" sizes="(min-width: 1024px) 860px, 95vw"
              className="aspect-[4/5] w-full rounded-tl-[16px] object-cover object-left-top md:aspect-[16/11] lg:h-full"
              alt=""
            />
            <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-2/5 bg-[linear-gradient(to_top,var(--orange)_18%,transparent)]" />
            <span aria-hidden="true" className="btn-outline absolute bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap group-hover:!bg-[#33302d] sm:bottom-10">{tx("Open the live demo", "Открыть живое демо")} <ArrowUpRight size={20} strokeWidth={1.75} /></span>
          </KeepLanguageLink>
          <div className="flex flex-col gap-4">
            {roles.map(({ Icon, name, text }) => (
              <KeepLanguageLink key={name} href="/demo" className="land-card group flex flex-1 flex-col transition-colors hover:!border-orange sm:!p-8">
                <span className="flex items-center justify-between"><span aria-hidden="true" className="land-icon"><Icon size={24} strokeWidth={1.75} /></span><ArrowRight size={22} strokeWidth={1.75} aria-hidden="true" className="text-orange-dark transition-transform group-hover:translate-x-1 motion-reduce:transform-none" /></span>
                <span className="mt-8 text-[24px] font-semibold leading-tight tracking-[-0.025em] lg:mt-auto lg:pt-8">{name}</span>
                <span className="land-text mt-2">{text}</span>
              </KeepLanguageLink>
            ))}
            <p className="land-note">{tx("People and figures are made up. Your copy stops working after 24 hours. Its data is deleted later.", "Люди и цифры вымышлены. Ваша копия перестаёт работать через 24 часа, а её данные удаляются позже.")}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
