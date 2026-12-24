"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, ApiError, type InvitationPreview } from "@/lib/api";
import { errorText, formatDay, formatDeadline } from "@/lib/appText";
import { useAuth } from "@/lib/auth-context";
import { useText, useTranslation } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import { ErrorNote, panel, Skeleton, smallButton } from "./ui";

const STORED = "arqau-invitation";
const NEXT = encodeURIComponent("/invite");

/** The token from the email link. Kept for this tab only, so signing in or up does not lose it. */
function takeToken(): string {
  const fromLink = window.location.hash.slice(1);
  try {
    if (fromLink) sessionStorage.setItem(STORED, fromLink);
    return fromLink || sessionStorage.getItem(STORED) || "";
  } catch {
    return fromLink; // Storage is blocked: the link still works until the page is left.
  } finally {
    // Out of the address bar and the browser history.
    if (fromLink) window.history.replaceState(null, "", window.location.pathname);
  }
}

function forgetToken() {
  try {
    sessionStorage.removeItem(STORED);
  } catch {}
}

type View =
  | { kind: "loading" }
  | { kind: "no-link" }
  | { kind: "bad-link" }
  | { kind: "error"; error: unknown }
  | { kind: "open"; invitation: InvitationPreview }
  | { kind: "accepted"; company: string }
  | { kind: "declined"; company: string };

export default function InvitePage() {
  const tx = useText();
  const { locale, setLocale } = useTranslation();
  const { state, user, logout, refreshUser } = useAuth();
  const [token, setToken] = useState<string | null>(null);
  const [view, setView] = useState<View>({ kind: "loading" });
  const [busy, setBusy] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const read = () => {
      // The email's language, unless this visitor has already chosen one.
      const wanted = new URLSearchParams(window.location.search).get("lang");
      if ((wanted === "ru" || wanted === "en") && !localStorage.getItem("arqau-locale")) setLocale(wanted);
      setToken(takeToken());
    };
    void Promise.resolve().then(read);
    // Another invitation opened in the same tab.
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
    // setLocale is a new function on every render; this runs once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const load = useCallback(async () => {
    if (token === null || state === "loading" || state === "unavailable") return;
    if (!token) return setView({ kind: "no-link" });
    setView({ kind: "loading" });
    try {
      setView({ kind: "open", invitation: await api.invitations.preview(token) });
    } catch (e) {
      const unknown = e instanceof ApiError && (e.status === 404 || e.status === 422);
      setView(unknown ? { kind: "bad-link" } : { kind: "error", error: e });
    }
  }, [token, state]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  async function answer(accept: boolean, company: string) {
    if (!token) return;
    setBusy(true);
    setError("");
    try {
      if (accept) await api.invitations.accept({ token });
      else await api.invitations.decline({ token });
      forgetToken();
      setView({ kind: accept ? "accepted" : "declined", company });
    } catch (e) {
      setError(errorText(e, locale));
      setDeclining(false);
      // It may have expired or been withdrawn while this page was open.
      if (e instanceof ApiError && e.status === 409) {
        try {
          setView({ kind: "open", invitation: await api.invitations.preview(token) });
        } catch {}
      }
    } finally {
      setBusy(false);
    }
  }

  const heading = "text-[28px] font-extrabold leading-tight tracking-[-0.03em] break-words";
  const body = "mt-3 text-[15px] leading-relaxed text-ink-soft";

  function content() {
    if (state === "unavailable") {
      return <ErrorNote text={tx("The server is not responding. Try again in a moment.", "Сервер не отвечает. Повторите чуть позже.")} onRetry={() => void refreshUser()} />;
    }
    if (view.kind === "loading") return <Skeleton />;
    if (view.kind === "error") return <ErrorNote text={errorText(view.error, locale)} onRetry={() => void load()} />;
    if (view.kind === "no-link" || view.kind === "bad-link") {
      return (
        <>
          <h1 className={heading}>{view.kind === "no-link"
            ? tx("Open the link from your email", "Откройте ссылку из письма")
            : tx("This link does not work", "Эта ссылка не работает")}</h1>
          <p className={body}>{tx(
            "Press the button in the invitation email, or copy the whole link. If that does not help, ask the company to send the invitation again.",
            "Нажмите кнопку в письме с приглашением или скопируйте ссылку целиком. Если не поможет, попросите компанию отправить приглашение ещё раз.",
          )}</p>
        </>
      );
    }
    if (view.kind === "accepted") {
      return (
        <div role="status">
          <h1 className={heading}>{tx(`You have joined ${view.company}`, `Вы присоединились к «${view.company}»`)}</h1>
          <p className={body}>{tx("You can now see what you have earned and what your employer allows you to request early.", "Теперь вы видите, сколько уже заработали и что можно запросить досрочно по правилам работодателя.")}</p>
          <Link href="/dashboard" className="btn-primary mt-6">{tx("Open ARQAU", "Открыть ARQAU")}</Link>
        </div>
      );
    }
    if (view.kind === "declined") {
      return (
        <div role="status">
          <h1 className={heading}>{tx("Invitation declined", "Приглашение отклонено")}</h1>
          <p className={body}>{tx(`${view.company} will see that you declined. Nothing else is needed from you.`, `«${view.company}» увидит, что вы отказались. Больше ничего делать не нужно.`)}</p>
        </div>
      );
    }

    const { invitation } = view;
    const company = invitation.employer_name;
    if (invitation.status !== "pending") {
      const [title, text] = {
        expired: [tx("This invitation has expired", "Срок приглашения истёк"), tx(`Ask ${company} to send it again.`, `Попросите «${company}» отправить его ещё раз.`)],
        withdrawn: [tx("This invitation was withdrawn", "Приглашение отозвано"), tx(`${company} no longer offers it. If this is a surprise, ask the company.`, `«${company}» отозвала его. Если это неожиданно, спросите в компании.`)],
        replaced: [tx("There is a newer invitation", "Есть более новое приглашение"), tx(`${company} sent another email after this one. Open the link from the latest email.`, `«${company}» отправила письмо позже этого. Откройте ссылку из последнего письма.`)],
        accepted: [tx("This invitation was already accepted", "Это приглашение уже принято"), tx("A link works once.", "Ссылка действует один раз.")],
        declined: [tx("This invitation was already declined", "Это приглашение уже отклонено"), tx(`If you changed your mind, ask ${company} to send a new one.`, `Если вы передумали, попросите «${company}» отправить новое.`)],
      }[invitation.status];
      return (
        <>
          <h1 className={heading}>{title}</h1>
          <p className={body}>{text}</p>
          <ErrorNote text={error} />
          {state === "authenticated"
            ? <Link href="/dashboard" className="btn-secondary mt-6">{tx("Open ARQAU", "Открыть ARQAU")}</Link>
            : invitation.status === "accepted" && <Link href="/login" className="btn-secondary mt-6">{tx("Sign in", "Войти")}</Link>}
        </>
      );
    }

    const decline = declining ? (
      <div className="mt-5 rounded-control border border-danger-line bg-danger-soft p-4 text-[14px]">
        <p className="font-bold">{tx(`Decline the invitation from ${company}?`, `Отклонить приглашение от «${company}»?`)}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => void answer(false, company)} className={smallButton}>{tx("Yes, decline", "Да, отклонить")}</button>
          <button type="button" disabled={busy} onClick={() => setDeclining(false)} className={smallButton}>{tx("Back", "Назад")}</button>
        </div>
      </div>
    ) : (
      <button type="button" disabled={busy} onClick={() => setDeclining(true)} className={`${smallButton} mt-5`}>{tx("Decline", "Отклонить")}</button>
    );
    const until = <p className="mt-6 text-[13px] text-ink-soft">{tx(`Valid until ${formatDeadline(invitation.expires_at, locale)}.`, `Действует до ${formatDeadline(invitation.expires_at, locale)}.`)}</p>;

    if (invitation.for_you === false) {
      return (
        <>
          <h1 className={heading}>{tx("This invitation is for another email", "Приглашение отправлено на другой адрес")}</h1>
          <p className={body}>
            {tx("It was sent to", "Оно отправлено на")} <b className="text-ink">{invitation.email_hint}</b>.{" "}
            {tx("You are signed in as", "Вы вошли как")} <b className="break-words text-ink">{user?.email}</b>.
          </p>
          <button type="button" disabled={busy} onClick={() => { setBusy(true); void logout().finally(() => setBusy(false)); }} className="btn-primary mt-6">
            {tx("Sign out and use the right account", "Выйти и войти в нужный аккаунт")}
          </button>
        </>
      );
    }

    return (
      <>
        <h1 className={heading}>{tx(`${company} invites you as an employee`, `«${company}» приглашает вас как сотрудника`)}</h1>
        <p className={body}>{tx(
          "In ARQAU you see what you have already earned and can ask your employer to pay part of it before payday.",
          "В ARQAU видно, сколько вы уже заработали. Часть этой суммы можно попросить у работодателя до дня зарплаты.",
        )}</p>
        {invitation.terms ? (
          <>
            <dl className="mt-5 divide-y divide-ink/[0.07] border-y border-ink/[0.07] text-[14px]">
              {([
                [tx("Monthly salary", "Зарплата в месяц"), formatMinorAsTenge(invitation.terms.monthly_salary_amount_minor, locale)],
                [tx("Department", "Отдел"), invitation.terms.department_name],
                [tx("Start date", "Дата начала"), formatDay(invitation.terms.start_date, locale)],
              ] as const).filter(([, value]) => value).map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3 py-2.5"><dt className="text-ink-soft">{label}</dt><dd className="min-w-0 break-words text-right font-semibold">{value}</dd></div>
              ))}
            </dl>
            <p className="mt-4 text-[13px] leading-relaxed text-ink-soft">{tx(
              "If you accept, this employer can see your early-access requests. Your transactions, budgets and chats stay private.",
              "После согласия работодатель будет видеть ваши запросы на досрочную выплату. Операции, бюджеты и переписка остаются личными.",
            )}</p>
            <div className="mt-5"><ErrorNote text={error} /></div>
            {!declining && (
              <button type="button" disabled={busy} onClick={() => void answer(true, company)} className="btn-primary mt-5 w-full justify-center">
                {busy ? tx("Saving…", "Сохраняю…") : tx("Accept the invitation", "Принять приглашение")}
              </button>
            )}
          </>
        ) : (
          <>
            <p className="mt-5 text-[14px] leading-relaxed">
              {tx("To see the terms and accept, use the account with this email:", "Чтобы увидеть условия и принять приглашение, используйте аккаунт с этим адресом:")}{" "}
              <b>{invitation.email_hint}</b>
            </p>
            <div className="mt-4"><ErrorNote text={error} /></div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <Link href={`/signup?next=${NEXT}`} className="btn-primary justify-center">{tx("Create an account", "Создать аккаунт")}</Link>
              <Link href={`/login?next=${NEXT}`} className="btn-secondary justify-center">{tx("I have an account", "У меня есть аккаунт")}</Link>
            </div>
          </>
        )}
        {decline}
        {until}
        <p className="mt-1 text-[13px] leading-relaxed text-ink-soft">{tx(
          "ARQAU has not verified this company. If you do not know it, decline or close this page.",
          "ARQAU не проверяет компании. Если вы её не знаете, отклоните приглашение или закройте страницу.",
        )}</p>
      </>
    );
  }

  return (
    <main data-ui="app" className="min-h-screen bg-canvas px-5 py-8 text-ink sm:py-16">
      <div className="mx-auto max-w-[520px]">
        <div className="mb-6 flex items-center justify-between">
          <Link href="/" className="text-[19px] font-extrabold tracking-[0.08em]">ARQAU</Link>
          <button type="button" lang={locale === "ru" ? "en" : "ru"} onClick={() => setLocale(locale === "ru" ? "en" : "ru")} className={smallButton}>
            {locale === "ru" ? "English" : "Русский"}
          </button>
        </div>
        <section className={`${panel} p-6 sm:p-8`}>{content()}</section>
      </div>
    </main>
  );
}
