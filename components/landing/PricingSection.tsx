"use client";

import { Building2, Check, Mail, MonitorPlay } from "lucide-react";
import { useText } from "@/lib/language-context";
import { AccessLink, Badge, DemoLink, PilotLink, Title } from "./parts";

const LINES = Array.from({ length: 14 }, (_, i) => i * 9);

/** The orange wave of 04.png, drawn as two hills under thin contour lines. */
function Wave() {
  return (
    <svg aria-hidden="true" viewBox="0 0 560 300" preserveAspectRatio="none" className="pointer-events-none absolute bottom-0 left-0 h-[190px] w-[min(560px,100%)] lg:h-[300px] lg:w-[38%]">
      <defs>
        <linearGradient id="hill" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ed5c18" /><stop offset="1" stopColor="#fbc9ac" /></linearGradient>
        <linearGradient id="hill-back" x1="0" y1="0" x2="1" y2="0.6"><stop offset="0" stopColor="#f58a55" stopOpacity="0.75" /><stop offset="1" stopColor="#fbd9c4" stopOpacity="0.3" /></linearGradient>
        <clipPath id="hill-clip"><path d="M0 72C90 92 120 190 250 300H0Z" /></clipPath>
      </defs>
      <path d="M0 40C110 90 130 176 230 158S400 100 560 300H0Z" fill="url(#hill-back)" />
      <path d="M0 72C90 92 120 190 250 300H0Z" fill="url(#hill)" />
      <g clipPath="url(#hill-clip)" fill="none" stroke="#ffffff" strokeOpacity="0.32" strokeWidth="0.8">{LINES.map((y) => <path key={y} d={`M0 ${84 + y}C80 ${100 + y} 120 ${200 + y} 250 ${312 + y}`} />)}</g>
    </svg>
  );
}

export default function PricingSection() {
  const tx = useText();
  const ways = [
    {
      Icon: MonitorPlay, name: tx("Demo", "Демо"), who: tx("For everyone", "Для всех"), terms: tx("Open now", "Уже открыто"),
      items: [tx("The employee, the manager and the owner", "Сотрудник, менеджер и владелец"), tx("No account, no email", "Без аккаунта и email"), tx("Deleted after 24 hours", "Удаляется через 24 часа")],
      action: <DemoLink className="btn-outline w-full !px-4" />,
    },
    {
      Icon: Building2, name: tx("Company Pilot", "Пилот для компании"), who: tx("Looking for the first employer", "Ищем первого работодателя"), terms: tx("By agreement", "По договорённости"), dark: true,
      items: [tx("One location or department is enough", "Хватит одной точки или отдела"), tx("Your limits and your managers", "Ваши лимиты и менеджеры"), tx("Length, price and legal terms in writing", "Срок, цена и условия письменно")],
      action: <PilotLink className="btn-primary w-full !px-4" />,
    },
    {
      Icon: Mail, name: tx("Employee Early Access", "Ранний доступ для сотрудников"), who: tx("When accounts open", "Когда откроется регистрация"), terms: tx("Leave an email", "Оставьте email"),
      items: [tx("We write when accounts open", "Напишем, когда откроется регистрация"), tx("Safe to spend, What if, the assistant", "«Можно потратить», «Что если», ассистент"), tx("Early pay needs an employer in ARQAU", "Для выплат нужен работодатель в ARQAU")],
      action: <AccessLink className="btn-outline w-full !px-4" />,
    },
  ];
  return (
    <section id="pricing" className="land-section relative overflow-hidden bg-[linear-gradient(120deg,#fdf6ef_30%,#fce8da)] max-xl:!pb-[230px]">
      <Wave />
      <div className="land-wrap relative grid gap-10 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,3fr)] xl:gap-12">
        <div className="xl:pt-4">
          <Badge>{tx("Access and pricing", "Доступ и цены")}</Badge>
          <Title first={tx("Three ways", "Три способа")} second={tx("to start", "начать")} />
          <p className="land-lead mt-4">{tx("There are no public prices yet. Pilot terms are agreed with each company.", "Публичных цен пока нет. Условия пилота согласуем с каждой компанией.")}</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {ways.map(({ Icon, name, who, terms, items, action, dark }) => (
            <article key={name} className={`flex flex-col rounded-[24px] p-7 md:max-lg:last:col-span-2 ${dark ? "land-dark land-ember" : "border border-border bg-[#fffdfb]"}`}>
              <div className="flex items-start justify-between gap-3 lg:min-h-[84px]">
                <div><h3 className="text-[23px] font-semibold leading-tight tracking-[-0.025em]">{name}</h3><p className="land-text mt-1 !text-[15px]">{who}</p></div>
                <span aria-hidden="true" className={`land-icon !h-11 !w-11 !rounded-full ${dark ? "!bg-white/15 !text-white" : ""}`}><Icon size={20} strokeWidth={1.75} /></span>
              </div>
              <p className="mt-6 text-[clamp(22px,1.65vw,28px)] font-semibold leading-tight tracking-[-0.035em]">{terms}</p>
              <ul className="mb-8 mt-6 flex-1 space-y-3 text-[16px] leading-[1.45]">
                {items.map((item) => <li key={item} className="flex gap-3"><Check size={19} strokeWidth={2.25} aria-hidden="true" className="mt-0.5 shrink-0 text-orange" />{item}</li>)}
              </ul>
              {action}
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
