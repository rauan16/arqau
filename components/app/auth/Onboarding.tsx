"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, ApiError, type FinanceSummary } from "@/lib/api";
import { amountError, errorText, todayInKazakhstan } from "@/lib/appText";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge, parseTenge } from "@/lib/money";
import { monthFigures } from "@/lib/month";
import { ErrorNote, Skeleton } from "../ui";
import AuthFrame, { heading, lead } from "./AuthFrame";
import { TextField } from "./fields";
import SafeToSpendLedger from "./SafeToSpendLedger";

/** From an empty account to the first real figure. Everything can be skipped. */
export default function Onboarding() {
  const tx = useText();
  const locale = useLocale();
  const router = useRouter();
  const [step, setStep] = useState<"checking" | "how" | "income" | "result">("checking");
  const [amount, setAmount] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const sending = useRef(false);

  useEffect(() => {
    let active = true;
    api.finance.getSummary().then(
      (found) => {
        if (!active) return;
        // Somebody with records has been here before.
        if (found.transaction_count > 0) router.replace("/dashboard");
        else setStep("how");
      },
      () => { if (active) setStep("how"); },
    );
    return () => { active = false; };
  }, [router]);

  const go = (to: "how" | "income" | "result") => {
    setStep(to);
    setError(null);
    window.scrollTo(0, 0);
    // The step is announced, and the keyboard continues from its start.
    requestAnimationFrame(() => title.current?.focus());
  };

  async function showResult() {
    setError(null);
    try {
      setSummary(await api.finance.getSummary());
    } catch (failure) {
      setError(failure);
    }
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (sending.current) return;
    const minor = parseTenge(amount);
    if (minor === null) {
      setProblem(amountError(amount, locale));
      return (event.currentTarget as HTMLFormElement).querySelector("input")?.focus();
    }
    sending.current = true;
    setBusy(true);
    setError(null);
    try {
      await api.finance.createTransaction({ type: "income", amount_minor: minor, category: tx("Income", "Доход"), date: todayInKazakhstan() });
      go("result");
      await showResult();
    } catch (failure) {
      // The answer may have been lost after saving. Sending it again would record it twice.
      const unsure = !(failure instanceof ApiError) || failure.status >= 500;
      const found = unsure ? await api.finance.getSummary().catch(() => null) : null;
      if (found && found.transaction_count > 0) {
        go("result");
        setSummary(found);
      } else setError(failure);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  if (step === "checking") return <AuthFrame><Skeleton /></AuthFrame>;

  const skip = <Link href="/dashboard" replace className="inline-flex min-h-11 items-center px-2 text-body font-semibold text-ink-soft hover:text-ink hover:underline">{tx("Skip", "Пропустить")}</Link>;
  const count = (number: number) => <p className="mb-2 text-label text-ink-soft numbers">{tx(`Step ${number} of 2`, `Шаг ${number} из 2`)}</p>;
  const h1 = (text: React.ReactNode) => <h1 ref={title} tabIndex={-1} className={heading}>{text}</h1>;
  const safe = summary?.safe_to_spend_minor;

  return (
    <AuthFrame aside={<SafeToSpendLedger summary={step === "result" && summary ? summary : undefined} />} asideOnPhone={step === "how" || (step === "result" && !!summary)}>
      {step === "how" && (
        <>
          {count(1)}
          {h1(tx("One figure to rely on before you spend", "Одна сумма, на которую можно опираться"))}
          <p className={lead}>{tx(
            "ARQAU takes what you received this month and subtracts everything that already has a purpose. What is left is safe to spend.",
            "ARQAU берёт то, что вы получили за месяц, и вычитает всё, что уже нужно на другое. Остаток можно спокойно тратить.",
          )}</p>
          <p className={lead}>{tx("You enter the figures yourself. ARQAU does not connect to your bank.", "Суммы вы вносите сами. К банку ARQAU не подключается.")}</p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => go("income")} className="btn-primary">{tx("Continue", "Продолжить")}</button>
            {skip}
          </div>
        </>
      )}
      {step === "income" && (
        <form noValidate onSubmit={save}>
          {count(2)}
          {h1(tx("How much have you received this month?", "Сколько вы получили в этом месяце?"))}
          <p className={lead}>{tx("Salary and other income together. You can split or correct it later in Finance.", "Зарплата и другие доходы вместе. Позже это можно разделить или исправить в разделе «Финансы».")}</p>
          <div className="mt-6">
            <TextField
              label={tx("Amount, ₸", "Сумма, ₸")} name="amount" inputMode="decimal" autoComplete="off" placeholder="250 000" className="numbers" readOnly={busy}
              value={amount} onChange={(value) => { setAmount(value); setProblem(""); }} error={problem}
              hint={tx("Nothing received yet? Skip this step.", "Ещё ничего не пришло? Пропустите этот шаг.")}
            />
          </div>
          <div className="mt-4 empty:hidden"><ErrorNote text={error ? errorText(error, locale) : ""} /></div>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button type="submit" disabled={busy} className="btn-primary">{busy ? tx("Saving…", "Сохраняю…") : tx("Save", "Сохранить")}</button>
            <button type="button" disabled={busy} onClick={() => go("how")} className="btn-secondary">{tx("Back", "Назад")}</button>
            {skip}
          </div>
        </form>
      )}
      {step === "result" && (
        <>
          {h1(safe == null ? tx("Your income is saved", "Доход сохранён") : <>{tx("You can spend", "Можно потратить")} <span className="whitespace-nowrap numbers">{formatMinorAsTenge(safe, locale)}</span></>)}
          {summary ? (
            <p className={lead}>{safe ? <>{tx(
              `About ${formatMinorAsTenge(monthFigures(summary).perDay, locale)} a day until the end of the month.`,
              `Около ${formatMinorAsTenge(monthFigures(summary).perDay, locale)} в день до конца месяца.`,
            )}{" "}</> : null}{tx(
              "Bills and expenses are not counted until you add them, so the real figure is probably lower.",
              "Счета и расходы пока не учтены. Когда вы их добавите, сумма, скорее всего, станет меньше.",
            )}</p>
          ) : <div className="mt-5">{error ? <ErrorNote text={errorText(error, locale)} onRetry={() => void showResult()} /> : <Skeleton />}</div>}
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link href="/dashboard/finance#plans" replace className="btn-primary">{tx("Add bills", "Добавить счета")}</Link>
            <Link href="/dashboard" replace className="btn-secondary">{tx("Open the dashboard", "Открыть главную")}</Link>
          </div>
        </>
      )}
    </AuthFrame>
  );
}
