"use client";

import { ClipboardCheck, Gauge, Inbox, LockKeyhole, SlidersHorizontal, UsersRound } from "lucide-react";
import { landingFacts } from "@/lib/landingFacts";
import { useText } from "@/lib/language-context";
import { Badge, Pending, PilotLink, PilotNote, ScreenPicture, Title } from "./parts";

export default function EmployerSection() {
  const tx = useText();
  const works = [
    { Icon: UsersRound, title: tx("Employees", "Сотрудники"), text: tx("People, departments and shifts. A manager sees only their own department.", "Люди, отделы и смены. Менеджер видит только свой отдел.") },
    { Icon: Gauge, title: tx("Earned pay and limits", "Заработок и лимиты"), text: tx("What each person has earned so far, and how much of it can be requested.", "Сколько каждый уже заработал и какую часть можно запросить.") },
    { Icon: Inbox, title: tx("Requests", "Запросы"), text: tx("Every early-pay request in one list, with its status.", "Все запросы на досрочную выплату в одном списке, со статусом.") },
    { Icon: ClipboardCheck, title: tx("Approval", "Решения"), text: tx("Approve, or reject with a reason. The log keeps who decided and when.", "Одобрить или отклонить с причиной. Журнал хранит, кто и когда решил.") },
    { Icon: SlidersHorizontal, title: tx("Company rules", "Правила компании"), text: tx("You decide what share of earned pay is available and how often.", "Вы решаете, какая часть заработанного доступна и как часто.") },
    { Icon: LockKeyhole, title: tx("Employee privacy", "Приватность сотрудника"), text: tx("You never see personal spending, budgets, goals or chats.", "Личные траты, бюджеты, цели и чаты вам не видны.") },
  ];
  return (
    <section id="employers" className="land-section border-t border-border bg-canvas">
      <div className="land-wrap">
        <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:gap-14">
          <div>
            <Badge>{tx("For companies", "Для компаний")}</Badge>
            <Title first={tx("You set the rules.", "Правила задаёте вы.")} second={tx("They keep their privacy.", "Личное остаётся личным.")} />
            <p className="land-lead mt-5">{tx(
              "One place to see earned pay, decide on requests and keep the record. Made first for teams that work in shifts.",
              "Одно место, где видно заработанное, принимаются решения и ведётся учёт. В первую очередь для команд, которые работают по сменам.",
            )}</p>
            <PilotLink className="btn-accent mt-8" />
            <PilotNote className="mt-4" />
          </div>
          <figure>
            <div className="overflow-hidden rounded-[24px] border border-border-strong bg-white">
              <ScreenPicture
                desktop="owner" phone="owner-phone" sizes="(min-width: 1024px) 840px, 95vw" className="aspect-[4/5] w-full object-cover object-top md:aspect-[2560/1720]"
                alt={tx("Owner dashboard: requests waiting for a decision, approved requests to pay and active employees.", "Кабинет владельца: запросы, которые ждут решения, одобренные к выплате и активные сотрудники.")}
              />
            </div>
            <figcaption className="land-note mt-3">{tx("The owner's dashboard with a sample company", "Кабинет владельца с компанией-примером")}</figcaption>
          </figure>
        </div>
        <ul className="mt-14 grid gap-x-10 gap-y-9 sm:grid-cols-2 lg:mt-20 lg:grid-cols-3 lg:gap-y-12">
          {works.map(({ Icon, title, text }) => (
            <li key={title} className="flex gap-5">
              <span aria-hidden="true" className="land-icon"><Icon size={24} strokeWidth={1.75} /></span>
              <div><h3 className="land-h3">{title}</h3><p className="land-text mt-1.5 max-w-[36ch]">{text}</p></div>
            </li>
          ))}
        </ul>
        {!landingFacts.contactEmail && <Pending className="mt-8">A mailbox for employers. Set contactEmail in lib/landingFacts.ts.</Pending>}
      </div>
    </section>
  );
}
