"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { readSentTo, type SentTo } from "@/lib/invitationLink";
import { useText, useTranslation } from "@/lib/language-context";
import { safeNext } from "@/lib/nextPath";
import { ErrorNote, Skeleton } from "../ui";
import AuthFrame, { heading } from "./AuthFrame";
import { PasswordField, TextField } from "./fields";
import { authError, emailProblem, newPasswordProblem } from "./rules";
import SafeToSpendLedger from "./SafeToSpendLedger";

export function AuthPage({ mode }: { mode: "login" | "signup" }) {
  const signingUp = mode === "signup";
  const tx = useText();
  const { locale, setLocale } = useTranslation();
  const { state, login, register } = useAuth();
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const sending = useRef(false);
  // Stays on after success, until the next page is there.
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  // Problems appear after the first attempt and follow every change from then on.
  const [checked, setChecked] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  // Kept across the login/sign-up switch so the visitor lands where they started.
  const [from, setFrom] = useState<{ next: string | null; ended: boolean; sentTo: SentTo | null }>({ next: null, ended: false, sentTo: null });

  useEffect(() => {
    void Promise.resolve().then(() => {
      const query = new URLSearchParams(window.location.search);
      setFrom({ next: safeNext(query.get("next")), ended: query.has("ended"), sentTo: readSentTo() });
    });
  }, []);
  const { next } = from;
  const invited = !!next?.startsWith("/invite");
  const withNext = (path: string) => (next ? `${path}?next=${encodeURIComponent(next)}` : path);

  // Somebody already signed in, perhaps in another tab, has nothing to do here.
  const here = state === "authenticated" && !busy;
  useEffect(() => {
    if (here) router.replace(safeNext(new URLSearchParams(window.location.search).get("next")) ?? "/dashboard");
  }, [here, router]);

  const problems = {
    email: emailProblem(email, tx),
    password: signingUp ? newPasswordProblem(password, tx) : password ? "" : tx("Enter your password", "Введите пароль"),
  };
  const focus = (name: string) => (form.current?.elements.namedItem(name) as HTMLElement | null)?.focus();

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (sending.current) return;
    setChecked(true);
    setError(null);
    if (problems.email || problems.password) return focus(problems.email ? "email" : "password");
    sending.current = true;
    setBusy(true);
    try {
      await (signingUp ? register(email.trim(), password, name.trim() || undefined) : login(email.trim(), password));
      // The pages after this one would otherwise go back to their own default.
      if (!localStorage.getItem("arqau-locale")) setLocale(locale);
      // Employers and invited people do not start with their personal finances.
      const elsewhere = next && !next.startsWith("/dashboard");
      router.replace(signingUp && !elsewhere ? "/onboarding" : next ?? "/dashboard");
    } catch (failure) {
      setError(failure);
      sending.current = false;
      setBusy(false);
      focus(authError(failure, signingUp, tx, locale).at ?? "");
    }
  }

  if (here) return <AuthFrame><Skeleton /></AuthFrame>;
  const show = (problem: string) => (checked ? problem : "");
  return (
    <AuthFrame aside={<SafeToSpendLedger />}>
      <h1 className={heading}>{signingUp ? tx("Create an account", "Создайте аккаунт") : tx("Sign in", "Вход")}</h1>
      <div className="mt-5 space-y-3 empty:hidden">
        {invited ? (
          <p className="rounded-control border border-info-line bg-info-soft p-3 text-label text-info">
            {from.sentTo ? (
              <>{tx(`To answer the invitation from ${from.sentTo.company}, use this email:`, `Чтобы ответить на приглашение от «${from.sentTo.company}», используйте адрес`)} <b className="[overflow-wrap:anywhere]">{from.sentTo.email}</b></>
            ) : tx("Next you return to the invitation. Use the email it was sent to.", "После этого вы вернётесь к приглашению. Используйте адрес, на который оно пришло.")}
          </p>
        ) : !signingUp && from.ended && !error && (
          <p className="rounded-control border border-info-line bg-info-soft p-3 text-label text-info">{tx("Your session has ended. Sign in to continue.", "Сеанс завершён. Войдите, чтобы продолжить.")}</p>
        )}
        <ErrorNote text={error ? authError(error, signingUp, tx, locale).text : ""} />
      </div>
      <form ref={form} noValidate className="mt-6 space-y-5" onSubmit={submit}>
        <TextField
          label="Email" name="email" type="email" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required readOnly={busy}
          value={email} onChange={setEmail} error={show(problems.email)}
        />
        <PasswordField
          label={tx("Password", "Пароль")} name="password" autoComplete={signingUp ? "new-password" : "current-password"} required readOnly={busy}
          value={password} onChange={setPassword} error={show(problems.password)} hint={signingUp ? tx("At least 8 characters", "Не меньше 8 символов") : undefined}
        />
        {signingUp && (
          <TextField
            label={tx("Name (optional)", "Имя (необязательно)")} name="name" autoComplete="name" maxLength={120} readOnly={busy}
            value={name} onChange={setName}
          />
        )}
        <button className="btn-primary w-full" type="submit" disabled={busy}>
          {signingUp
            ? busy ? tx("Creating the account…", "Создаю аккаунт…") : tx("Create account", "Создать аккаунт")
            : busy ? tx("Signing in…", "Вхожу…") : tx("Sign in", "Войти")}
        </button>
      </form>
      <p className="mt-3 text-label text-ink-soft">{tx(
        "You stay signed in on this device. If others use it, sign out in Settings.",
        "Вы останетесь в аккаунте на этом устройстве. Если им пользуются другие, выходите через «Настройки».",
      )}</p>
      <div className="mt-8 divide-y divide-border border-y border-border text-body">
        <p className="flex flex-wrap items-center justify-between gap-x-4 py-1.5">
          <span className="text-ink-soft">{signingUp ? tx("Already have an account?", "Уже есть аккаунт?") : tx("New to ARQAU?", "Впервые в ARQAU?")}</span>
          <Link className="inline-flex min-h-11 items-center font-semibold text-orange-dark hover:underline" href={withNext(signingUp ? "/login" : "/signup")}>
            {signingUp ? tx("Sign in", "Войти") : tx("Create an account", "Создать аккаунт")}
          </Link>
        </p>
        {(!next || next.startsWith("/dashboard")) && (
          <p className="flex flex-wrap items-center justify-between gap-x-4 py-1.5">
            <span className="text-ink-soft">{tx("Do you pay salaries?", "Вы платите зарплату?")}</span>
            <Link className="inline-flex min-h-11 items-center font-semibold text-orange-dark hover:underline" href="/signup?next=/business/register" onClick={() => setFrom({ ...from, next: "/business/register" })}>
              {tx("Set up a company", "Подключить компанию")}
            </Link>
          </p>
        )}
        {!invited && (
          <p className="flex flex-wrap items-center justify-between gap-x-4 py-1.5">
            <span className="text-ink-soft">{tx("Just looking around?", "Хотите просто посмотреть?")}</span>
            {/* The demo opens in English by default; whoever comes from here keeps the language. */}
            <Link className="inline-flex min-h-11 items-center font-semibold text-orange-dark hover:underline" href="/demo" onClick={() => setLocale(locale)}>
              {tx("Open the demo", "Открыть демо")}
            </Link>
          </p>
        )}
      </div>
    </AuthFrame>
  );
}
