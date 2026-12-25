"use client";

import { useRef, useState } from "react";
import { api } from "@/lib/api";
import { useText, useTranslation } from "@/lib/language-context";
import KeepLanguageLink from "../KeepLanguageLink";
import { ErrorNote } from "../ui";
import AuthFrame, { heading, lead } from "./AuthFrame";
import { TextField } from "./fields";
import { emailProblem, waitlistError } from "./rules";
import SafeToSpendLedger from "./SafeToSpendLedger";

const rowLink = "inline-flex min-h-11 items-center font-semibold text-orange-dark hover:underline";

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
    <AuthFrame aside={<SafeToSpendLedger />}>
      <h1 className={heading}>{tx("ARQAU is coming soon", "ARQAU скоро откроется")}</h1>
      <p className={lead}>{tx(
        "We are preparing the launch of ARQAU. Account registration is not available yet, but you can leave your email to receive an invitation to early access.",
        "Мы готовим запуск ARQAU. Регистрация аккаунтов пока находится в разработке, но вы уже можете оставить свой email, чтобы получить приглашение на ранний доступ.",
      )}</p>
      <div role="status">
        {saved && <p className="mt-6 rounded-control border border-success-line bg-success-soft p-4 text-body text-success">{tx(
          "Thank you! We received your request and will contact you when early access becomes available.",
          "Спасибо! Мы получили вашу заявку и свяжемся с вами, когда откроем ранний доступ.",
        )}</p>}
      </div>
      {!saved && (
        <form ref={field} noValidate className="mt-6 space-y-5" onSubmit={submit}>
          <ErrorNote text={failure ? waitlistError(failure, tx, locale) : ""} />
          <TextField
            label={tx("Your email", "Ваш email")} name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false}
            required maxLength={254} readOnly={busy} value={email} onChange={setEmail} error={checked ? problem : ""}
            hint={tx("Only for news about early access", "Только для новостей о раннем доступе")}
          />
          <button className="btn-primary w-full" type="submit" disabled={busy}>
            {busy ? tx("Sending…", "Отправляю…") : tx("Join the waitlist", "Оставить заявку")}
          </button>
        </form>
      )}
      <KeepLanguageLink href="/demo" className={`${saved ? "btn-primary mt-6" : "btn-secondary mt-3"} w-full justify-center`}>
        {tx("Explore the product demo", "Посмотреть демо продукта")}
      </KeepLanguageLink>
      <p className="mt-8 flex flex-wrap items-center justify-between gap-x-4 border-y border-border py-1.5 text-body">
        <span className="text-ink-soft">{tx("Already have an account?", "Уже есть аккаунт?")}</span>
        <KeepLanguageLink href="/login" className={rowLink}>{tx("Sign in", "Войти")}</KeepLanguageLink>
      </p>
    </AuthFrame>
  );
}
