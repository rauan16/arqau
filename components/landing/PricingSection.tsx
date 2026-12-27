"use client";

import { useText } from "@/lib/language-context";
import { AccessLink, Badge, DemoLink, PilotLink, Title } from "./parts";
import Reveal, { turn } from "./Reveal";

/**
 * Three ways in, one panel per audience: light orange is open now, graphite is by agreement, white is not open yet.
 * Every panel answers the same three questions, and from 1024px the answers stand in shared rows. Only what is true today:
 * no price, no date, no promise of a pilot. The demo lives in app/demo, the waitlist in app/signup.
 */
export default function PricingSection() {
  const tx = useText();
  /** A demo answer: what matters in one glance, then the detail. */
  const glance = (main: string, more?: string) => (
    <>
      <span className="block text-[25px] font-bold leading-[1.2] tracking-[-0.03em]">{main}</span>
      {more && <span className="mt-1.5 block font-semibold">{more}</span>}
    </>
  );
  const rows = [tx("You need", "Что нужно"), tx("Price", "Цена"), tx("What happens next", "Что дальше")];
  const ways = [
    {
      who: tx("I want to look first", "Хочу сначала посмотреть"), name: tx("Demo", "Демо"),
      state: tx("Open now", "Открыто сейчас"), dot: "border-near-black bg-near-black",
      answers: [
        glance(tx("Nothing.", "Ничего."), tx("No account. No email.", "Без аккаунта. Без email.")),
        glance(tx("Free.", "Бесплатно.")),
        glance(tx("A sample company for 24 hours.", "Компания-пример на 24 часа."), tx("You see it as the employee, the manager and the owner.", "Вы видите её глазами сотрудника, менеджера и владельца.")),
      ],
      panel: "land-on-orange bg-orange-2 text-near-black", label: "", line: "border-near-black/30",
      action: <DemoLink className="btn-outline w-full !px-4" />,
    },
    {
      who: tx("I represent a company", "Я представляю компанию"), name: tx("Company Pilot", "Пилот для компании"),
      state: tx("In talks with two companies", "Идут переговоры с двумя компаниями"), dot: "border-orange bg-[linear-gradient(90deg,var(--orange)_50%,transparent_50%)]",
      answers: [
        tx("A team to begin with. One location or one department is enough.", "Команда для начала. Хватит одной точки или одного отдела."),
        tx("Agreed in writing, with the length and the legal terms.", "Согласуем письменно, вместе со сроком и юридическими условиями."),
        tx("You write to us. The letter already has five short questions. The limits and the managers are your choice.", "Вы пишете нам. В письме уже есть пять коротких вопросов. Лимиты и менеджеров выбираете вы."),
      ],
      panel: "land-dark bg-near-black", label: "text-white/75", line: "border-white/20",
      action: <PilotLink className="btn-primary w-full !px-4" />,
    },
    {
      who: tx("I am an employee", "Я сотрудник"), name: tx("Employee Early Access", "Ранний доступ для сотрудников"),
      state: tx("Accounts are not open yet", "Регистрация ещё не открыта"), dot: "border-ink-muted",
      answers: [
        tx("Only an email.", "Только email."),
        tx("The waitlist is free.", "Заявка бесплатная."),
        tx("Your email goes on the list. This does not open an account, and we send no automatic emails. Early pay also needs an employer in ARQAU.", "Email попадёт в список. Аккаунт при этом не создаётся, автоматических писем нет. Для досрочных выплат нужен ещё и работодатель в ARQAU."),
      ],
      panel: "bg-white", label: "text-ink-soft", line: "border-border-strong",
      action: <AccessLink className="btn-accent w-full !px-4" />,
    },
  ];
  return (
    <section id="pricing" className="land-section bg-[linear-gradient(120deg,#fdf6ef_30%,#fce8da)]">
      <div className="land-wrap">
        <Badge>{tx("Access and pricing", "Доступ и цены")}</Badge>
        <div className="grid items-end gap-x-16 gap-y-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <Title className="lg:!text-[clamp(40px,4.2vw,64px)]" first={tx("Three ways", "Три способа")} second={tx("to start", "начать")} />
          <p className="land-lead">{tx("Choose the one that fits you. There are no public prices yet.", "Выберите то, что подходит вам. Публичных цен пока нет.")}</p>
        </div>
        <Reveal className="mt-10 grid overflow-hidden rounded-[24px] border border-border lg:mt-14 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,1.12fr)_minmax(0,1fr)] lg:grid-rows-[auto_auto_auto_auto_auto]">
          {ways.map(({ who, name, state, dot, answers, panel, label, line, action }, i) => (
            <article
              key={name} style={turn(i * 2)}
              className={`land-in grid gap-y-8 p-6 sm:p-9 md:max-lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] md:max-lg:gap-x-12 lg:row-span-5 lg:grid-rows-subgrid lg:gap-y-0 lg:p-8 xl:p-10 ${panel}`}
            >
              <div className="flex flex-col lg:pb-10">
                <p className={`text-[17px] font-medium leading-snug ${label}`}>{who}</p>
                <h3 className="mt-2 text-[clamp(32px,2.9vw,46px)] font-semibold leading-[1.06] tracking-[-0.045em] text-balance">{name}</h3>
                <p className="flex items-center gap-3 pt-5 text-[17px] font-semibold leading-snug lg:mt-auto lg:pt-7"><span aria-hidden="true" className={`h-3.5 w-3.5 shrink-0 rounded-full border-2 ${dot}`} />{state}</p>
              </div>
              <dl className="md:max-lg:row-span-2 lg:row-span-3 lg:grid lg:grid-rows-subgrid">
                {rows.map((row, j) => (
                  <div key={row} className={`border-t py-4 lg:py-5 ${line}`}>
                    <dt className={`text-[15px] leading-snug ${label}`}>{row}</dt>
                    <dd className="mt-1 text-[17px] font-medium leading-[1.42] text-pretty">{answers[j]}</dd>
                  </div>
                ))}
              </dl>
              <div className="self-end lg:pt-5">{action}</div>
            </article>
          ))}
        </Reveal>
      </div>
    </section>
  );
}
