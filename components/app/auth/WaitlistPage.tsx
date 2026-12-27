"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { api } from "@/lib/api";
import { useText, useTranslation } from "@/lib/language-context";
import KeepLanguageLink from "../KeepLanguageLink";
import { ErrorNote } from "../ui";
import { AuthHeader } from "./AuthFrame";
import { TextField } from "./fields";
import { emailProblem, waitlistError } from "./rules";

/** Early Access: collects an email until accounts open to the public. */
export default function WaitlistPage() {
  const tx = useText();
  const { locale } = useTranslation();
  const field = useRef<HTMLFormElement>(null);
  const sending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [checked, setChecked] = useState(false);
  const [email, setEmail] = useState("");
  const [failure, setFailure] = useState<unknown>(null);
  const problem = emailProblem(email, tx);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (sending.current) return;
    setChecked(true);
    setFailure(null);
    if (problem) return (field.current?.elements.namedItem("email") as HTMLElement | null)?.focus();
    sending.current = true;
    setBusy(true);
    try {
      await api.waitlist.join(email.trim(), locale);
      setSaved(true);
    } catch (error) {
      setFailure(error);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <div data-ui="app" className="flex min-h-dvh flex-col bg-canvas text-ink">
      <AuthHeader />
      <main className="grid flex-1 max-lg:grid-rows-[auto_minmax(220px,1fr)] lg:grid-cols-2">
        <div className="flex flex-col justify-center px-5 py-10 sm:px-8 sm:py-16 lg:px-12">
          <div className="mx-auto w-full max-w-[460px]">
            <span aria-hidden="true" className="block h-1 w-12 bg-orange" />
            <h1 className="mt-6 text-page font-bold tracking-[-0.03em] text-balance sm:text-display">{tx("The demo is open. Early access is not open yet.", "Демо уже открыто. Ранний доступ ещё закрыт.")}</h1>
            <p className="mt-4 text-lead text-ink-soft">{tx(
              "ARQAU is not open to everyone yet. Leave your email to join the Early Access waitlist. Joining does not give access right away.",
              "ARQAU пока открыт не для всех. Оставьте email, чтобы попасть в список раннего доступа. Сама заявка доступа ещё не даёт.",
            )}</p>
            <div role="status">
              {saved && <p className="mt-8 rounded-control border border-success-line bg-success-soft p-4 text-body text-success">{tx(
                "Thank you! We received your request, and your email is on the waitlist. This does not open an account, and we send no automatic emails.",
                "Спасибо! Мы получили вашу заявку, ваш email в списке. Аккаунт при этом не создаётся, автоматических писем мы не отправляем.",
              )}</p>}
            </div>
            {!saved && (
              <form ref={field} noValidate className="mt-8 space-y-4" onSubmit={submit}>
                <ErrorNote text={failure ? waitlistError(failure, tx, locale) : ""} />
                <TextField
                  label="Email" name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false}
                  required maxLength={254} readOnly={busy} value={email} onChange={setEmail} error={checked ? problem : ""}
                />
                <button className="btn-primary !min-h-12 w-full" type="submit" disabled={busy}>
                  {busy ? tx("Sending…", "Отправляю…") : tx("Join the waitlist", "Оставить заявку")}
                </button>
                <p className="text-label text-ink-soft">
                  {tx("We use your email only for Early Access and send no automatic emails. ", "Email нужен только для раннего доступа. Автоматических писем мы не отправляем. ")}
                  <KeepLanguageLink href="/privacy" className="font-semibold text-ink underline underline-offset-4">{tx("Privacy policy", "Политика конфиденциальности")}</KeepLanguageLink>
                </p>
              </form>
            )}
            <KeepLanguageLink href="/demo" className={`${saved ? "btn-primary mt-6" : "btn-secondary mt-3"} !min-h-12 w-full justify-center`}>
              {tx("Explore the product demo", "Посмотреть демо продукта")}
            </KeepLanguageLink>
          </div>
        </div>
        {/* The scene of the landing page's first screen. */}
        <div aria-hidden="true" className="relative overflow-hidden border-orange max-lg:border-t-4 lg:border-l-4">
          <Image src="/hero-warm-workspace.jpg" alt="" fill priority sizes="100vw" className="object-cover object-[68%_60%]" />
        </div>
      </main>
    </div>
  );
}
