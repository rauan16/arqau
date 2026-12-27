"use client";

import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { wakeServer, type DemoRole } from "@/lib/api";
import { demoError } from "@/lib/appText";
import { useAuth } from "@/lib/auth-context";
import { DEMO_HOME, demoRoleText } from "@/lib/demo";
import { useText, useTranslation } from "@/lib/language-context";
import KeepLanguageLink from "../KeepLanguageLink";
import { Confirm } from "../company/shared";
import { RoleTile } from "../tones";
import { ErrorNote } from "../ui";
import AuthFrame, { heading, lead } from "./AuthFrame";

/** The manager is one step further, in the bar inside the demo. */
const ENTRIES: ("employee" | "owner")[] = ["employee", "owner"];

/** The way into the public demo: choose a role, no registration. */
export default function DemoStart() {
  const tx = useText();
  const { locale, setLocale } = useTranslation();
  const { state, user, enterDemo } = useAuth();
  const router = useRouter();
  const [opening, setOpening] = useState<DemoRole | null>(null);
  const [asking, setAsking] = useState<DemoRole | null>(null);
  const [slow, setSlow] = useState(false);
  const [ended, setEnded] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    wakeServer();
    void Promise.resolve().then(() => setEnded(new URLSearchParams(window.location.search).has("ended")));
  }, []);
  useEffect(() => {
    if (!opening) return;
    const timer = setTimeout(() => setSlow(true), 4000);
    return () => { clearTimeout(timer); setSlow(false); };
  }, [opening]);

  // "unavailable": there is a session, but the server has not said whose.
  const elsewhere = state === "unavailable" || (state === "authenticated" && !user?.demo);

  async function open(role: DemoRole) {
    setAsking(null);
    setError("");
    setOpening(role);
    try {
      await enterDemo(role, locale);
      if (!localStorage.getItem("arqau-locale")) setLocale(locale);
      router.push(DEMO_HOME[role]);
    } catch (failure) {
      setError(demoError(failure, locale));
      setOpening(null);
    }
  }

  const about = {
    employee: tx("What is safe to spend, What if, the assistant and pay before payday", "Сколько можно тратить, «Что, если», ассистент и зарплата раньше срока"),
    owner: tx("The whole company, its payroll, rules and payments", "Вся компания, фонд зарплаты, правила и выплаты"),
  };
  const steps: [DemoRole, string][] = [
    ["employee", tx("Requests part of the pay already earned", "Запрашивает часть уже заработанного")],
    ["manager", tx("Sees requests from their department", "Видит запросы своего отдела")],
    ["manager", tx("Approves it, or rejects it with a reason", "Одобряет его или отклоняет с причиной")],
    ["owner", tx("Finds it among approved requests to pay", "Находит его среди одобренных, к выплате")],
    ["owner", tx("Marks it as paid", "Отмечает выплату")],
    ["employee", tx("Sees the new status in History", "Видит новый статус в «Истории»")],
  ];

  return (
    <AuthFrame asideOnPhone aside={(
      <>
        <h2 className="text-title font-bold">{tx("Pay before payday, step by step", "Зарплата раньше срока по шагам")}</h2>
        <ol className="mt-4 divide-y divide-border border-y border-border">
          {steps.map(([role, what], index) => (
            <li key={what} className="grid grid-cols-[12px_auto_1fr] items-center gap-x-3 py-3 text-body">
              <span className="font-semibold text-ink-soft numbers">{index + 1}</span>
              <RoleTile role={role} />
              <span><span className="block font-semibold">{demoRoleText(role, tx)}</span><span className="text-ink-soft">{what}</span></span>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-label text-ink-soft">{tx("The bar at the top of the demo changes the role and names the next step.", "Панель вверху демо меняет роль и подсказывает следующий шаг.")}</p>
      </>
    )}>
      <h1 className={heading}>{tx("Look around a sample company", "Посмотрите ARQAU на примере компании")}</h1>
      <p className={lead}>{tx("Choose who you are. You need no account and can change the role at any time.", "Выберите роль. Аккаунт не нужен, роль можно сменить в любой момент.")}</p>
      <div className="mt-5 space-y-3 empty:hidden">
        {ended && !error && !opening && (
          <p className="rounded-control border border-info-line bg-info-soft p-3 text-label text-info">{tx("Your demo has ended. Choose a role to open a new one.", "Ваше демо завершилось. Выберите роль, чтобы открыть новое.")}</p>
        )}
        <ErrorNote text={error} />
      </div>
      <div className="mt-6 divide-y divide-border border-y border-border">
        {ENTRIES.map((role) => (
          <div key={role}>
            <button
              type="button" disabled={!!opening || state === "loading"} onClick={() => (elsewhere ? setAsking(role) : void open(role))}
              className="group flex w-full items-center gap-4 py-4 text-left disabled:opacity-60"
            >
              <RoleTile role={role} />
              <span className="min-w-0 flex-1">
                <span className="block text-lead font-bold group-hover:text-orange-dark">{opening === role ? tx("Opening the demo…", "Открываю демо…") : role === "owner" ? tx("Company owner", "Владелец компании") : demoRoleText(role, tx)}</span>
                <span className="mt-0.5 block text-body text-ink-soft">{about[role]}</span>
              </span>
              <ArrowRight size={18} className="shrink-0 text-orange-dark" />
            </button>
            {asking === role && (
              <div className="pb-4">
                <Confirm
                  title={tx("Sign out and open the demo?", "Выйти из аккаунта и открыть демо?")}
                  text={user
                    ? tx(`You are signed in as ${user.email}. Your records stay as they are.`, `Вы вошли как ${user.email}. Ваши записи останутся без изменений.`)
                    : tx("You are signed in on this device. Your records stay as they are.", "На этом устройстве выполнен вход. Ваши записи останутся без изменений.")}
                  action={tx("Sign out and open", "Выйти и открыть")} busy={!!opening} onConfirm={() => void open(role)} onCancel={() => setAsking(null)}
                />
              </div>
            )}
          </div>
        ))}
      </div>
      <p className="mt-3 text-label text-ink-soft">{tx("The department manager's view is inside: change the role in the bar at the top.", "Кабинет менеджера отдела внутри: смените роль на панели вверху.")}</p>
      <p role="status" className="mt-3 text-label text-ink-soft empty:hidden">{slow && tx("The server is waking up. This can take a minute.", "Сервер просыпается. Это может занять минуту.")}</p>
      <h2 className="mt-8 text-body font-bold">{tx("What to know", "Что важно знать")}</h2>
      <ul className="mt-2 list-disc space-y-1.5 pl-5 text-body text-ink-soft marker:text-ink-muted">
        <li>{tx("The people, salaries and spending are made up.", "Люди, зарплаты и расходы вымышлены.")}</li>
        <li>{tx("The sample company is only yours and works for 24 hours. Its data is deleted later.", "Компания-пример только ваша и перестаёт работать через 24 часа. Её данные удаляются позже.")}</li>
        <li>{tx("ARQAU transfers no money. “Marked as paid” is only a record made by the company.", "ARQAU не переводит деньги. «Отмечен как выплаченный» значит только запись компании.")}</li>
        <li>{tx("No emails are sent, so inviting people is switched off.", "Письма не отправляются, поэтому приглашать людей нельзя.")}</li>
      </ul>
      <p className="mt-6 flex flex-wrap items-center justify-between gap-x-4 border-t border-border pt-1.5 text-body">
        <span className="text-ink-soft">{tx("Public accounts are not open yet, and joining the waitlist does not create one.", "Открытой регистрации пока нет. Заявка не создаёт аккаунт.")}</span>
        <KeepLanguageLink className="inline-flex min-h-11 items-center font-semibold text-orange-dark hover:underline" href="/signup">{tx("Join the waitlist", "Оставить заявку")}</KeepLanguageLink>
      </p>
    </AuthFrame>
  );
}
