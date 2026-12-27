"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { LogOut } from "lucide-react";
import { api, ApiError, type EWAResultResponse, type Transaction, type WageAccessRequest, type WithdrawalAnalysis } from "@/lib/api";
import { amountError, errorText, formatDay, hoursText, reasonText, requestStatusText } from "@/lib/appText";
import { useAuth } from "@/lib/auth-context";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge, parseTenge } from "@/lib/money";
import { Confirm } from "./company/shared";
import EmailPreferences from "./EmailPreferences";
import Invitations from "./Invitations";
import MyShifts from "./MyShifts";
import PurchaseScenario from "./PurchaseScenario";
import { usePersonLabel } from "./samplePeople";
import { CategoryTile, LeadBlock, PartsBar } from "./tones";
import { EmptyNote, ErrorNote, field, labelText, PageHeader, panel, RefreshButton, Skeleton, smallButton, smallPrimary, StatusBadge, SuccessNote } from "./ui";

export function WhatIfPage() {
  const tx = useText();
  const [mode, setMode] = useState<"purchase" | "wages">("purchase");
  const tab = (value: typeof mode, text: string) => (
    <button type="button" aria-pressed={mode === value} onClick={() => setMode(value)}>{text}</button>
  );
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title={tx("What if?", "Что, если?")} text={tx("Try a decision before you make it. Nothing is sent, reserved or saved.", "Проверьте решение заранее. Ничего не отправляется, не резервируется и не сохраняется.")} />
      <div role="group" aria-label={tx("What to try", "Что проверить")} className="ui-segments">
        {tab("purchase", tx("I buy something", "Куплю что-то"))}
        {tab("wages", tx("I take wages early", "Возьму зарплату раньше"))}
      </div>
      {mode === "purchase" ? <PurchaseScenario /> : <WagesScenario />}
    </div>
  );
}

export function Rows({ rows }: { rows: [label: string, before: string, after: string][] }) {
  const tx = useText();
  return (
    <table className="ui-table">
      <thead>
        <tr>
          <th scope="col"><span className="sr-only">{tx("Figure", "Показатель")}</span></th>
          <th scope="col">{tx("Now", "Сейчас")}</th>
          <th scope="col">{tx("After", "После")}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([label, before, after]) => (
          <tr key={label}>
            <td>{label}</td>
            <td>{before}</td>
            <td className="font-bold">{after}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function WagesScenario() {
  const tx = useText();
  const locale = useLocale();
  const [amount, setAmount] = useState("");
  const [result, setResult] = useState<WithdrawalAnalysis | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const fmt = (minor: number | null | undefined) => (minor == null ? "—" : formatMinorAsTenge(minor, locale));

  async function check(event: React.FormEvent) {
    event.preventDefault();
    const minor = parseTenge(amount);
    if (minor === null) return setError(amountError(amount, locale));
    setLoading(true);
    setError("");
    try {
      setResult(await api.financial.analyzeScenario(minor));
    } catch (e) {
      setResult(null);
      setError(errorText(e, locale));
    } finally {
      setLoading(false);
    }
  }

  const possible = result?.requestability.requestable;
  const reasons = result
    ? [...new Set((result.requestability.authoritative_eligibility_reasons.length
        ? result.requestability.authoritative_eligibility_reasons
        : result.requestability.blocking_reasons
      ).map((code) => reasonText(code, locale)))]
    : [];
  return (
    <section className={panel}>
      <form onSubmit={check} className="flex flex-wrap items-end gap-3">
        <label className={`${labelText} min-w-[200px] flex-1`}>{tx("Amount, ₸", "Сумма, ₸")}
          <input className={field} inputMode="decimal" value={amount} onChange={(e) => { setAmount(e.target.value); setResult(null); setError(""); }} disabled={loading} placeholder="30 000" required />
        </label>
        <button className={`${smallPrimary} justify-center py-3`} disabled={loading}>{loading ? tx("Checking…", "Считаю…") : tx("Check", "Проверить")}</button>
      </form>
      <div className="mt-4"><ErrorNote text={error} /></div>
      {result && (
        <div className="mt-2 space-y-4">
          <p className={`text-title font-bold ${possible ? "text-success" : "text-orange-dark"}`}>
            {possible
              ? tx("You could request this amount.", "Эту сумму можно запросить.")
              : tx("You cannot request this amount now.", "Сейчас эту сумму запросить нельзя.")}
          </p>
          {!possible && <p className="text-body">{reasons.join(" ")}</p>}
          {possible && (
            <>
              <Rows rows={[
                [tx("Available early", "Доступно досрочно"), fmt(result.current_state.available_amount_minor), fmt(result.impact.remaining_available_amount_minor)],
                [tx("Taken early this period", "Взято досрочно за период"), fmt(result.impact.exposure_before_minor), fmt(result.impact.exposure_after_minor)],
              ]} />
              <p className="text-body">{tx(`Your next payday would be ${fmt(result.requested_amount_minor)} smaller.`, `Выплата в день зарплаты уменьшится на ${fmt(result.requested_amount_minor)}.`)}</p>
              <Link href="/dashboard/get-money" className={smallButton}>{tx("Go to requests", "Перейти к запросу")}</Link>
            </>
          )}
        </div>
      )}
    </section>
  );
}

export function GetMoneyPage() {
  const tx = useText();
  const locale = useLocale();
  const [calc, setCalc] = useState<EWAResultResponse | null>(null);
  const [requests, setRequests] = useState<WageAccessRequest[]>([]);
  const [amount, setAmount] = useState("");
  const [confirming, setConfirming] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  // One key per intended request. It is reused after a lost connection, so a
  // retry can never create a second request.
  const key = useRef<{ amount: number; value: string } | null>(null);
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale);
  const employed = !calc?.eligibility_reasons.includes("NO_EMPLOYMENT");

  const load = useCallback(async () => {
    try {
      const [nextCalc, nextRequests] = await Promise.all([api.ewa.getCalculation(), api.ewa.getRequests()]);
      setCalc(nextCalc);
      setRequests(nextRequests);
      setLoadError("");
    } catch (e) {
      setLoadError(errorText(e, locale));
    } finally {
      setLoading(false);
    }
  }, [locale]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  function review(event: React.FormEvent) {
    event.preventDefault();
    setMessage("");
    const minor = parseTenge(amount);
    if (!calc) return;
    if (minor === null) return setError(amountError(amount, locale));
    if (calc.minimum_withdrawal_minor && minor < calc.minimum_withdrawal_minor) {
      return setError(tx(`The minimum is ${fmt(calc.minimum_withdrawal_minor)}.`, `Минимальная сумма — ${fmt(calc.minimum_withdrawal_minor)}.`));
    }
    if (minor > calc.max_requestable_amount_minor) {
      return setError(tx(`You can request up to ${fmt(calc.max_requestable_amount_minor)} now.`, `Сейчас можно запросить до ${fmt(calc.max_requestable_amount_minor)}.`));
    }
    setError("");
    setConfirming(minor);
  }

  async function submit() {
    if (confirming === null) return;
    if (key.current?.amount !== confirming) key.current = { amount: confirming, value: crypto.randomUUID() };
    setSaving(true);
    setError("");
    try {
      await api.ewa.createRequest({ amount_minor: confirming, idempotencyKey: key.current.value });
      key.current = null;
      setConfirming(null);
      setAmount("");
      setMessage(tx("Request sent. Your employer will review it.", "Запрос отправлен. Его рассмотрит работодатель."));
      await load();
    } catch (e) {
      const answered = e instanceof ApiError && e.status < 500;
      if (answered) {
        key.current = null;
        setConfirming(null);
        void load();
      }
      setError(answered ? errorText(e, locale) : tx("We could not confirm the request was received. Press Send again: it will not be duplicated.", "Не удалось подтвердить, что запрос получен. Нажмите «Отправить» ещё раз: повторный запрос не создастся."));
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <Skeleton />;
  const untilPayday = calc ? Math.max(0, calc.earned_amount_minor - calc.paid_amount_minor - calc.reserved_amount_minor - calc.available_amount_minor) : 0;
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title={tx("Get wages early", "Зарплата раньше срока")} text={tx("Request part of the wages you have already earned. Your employer reviews every request.", "Запросите часть уже заработанных денег. Каждый запрос рассматривает работодатель.")}>
        <RefreshButton onClick={() => void load()} />
      </PageHeader>
      <Invitations onChange={() => void load()} />
      <ErrorNote text={loadError} onRetry={() => void load()} />
      <SuccessNote text={message} />
      {calc && !employed && (
        <section className={panel}>
          <h2 className="text-title font-bold">{reasonText("NO_EMPLOYMENT", locale)}</h2>
          <p className="mt-2 text-body text-ink-soft">{tx("Early access works through your employer. Ask them to invite you in ARQAU: the invitation will appear on this page.", "Досрочная выплата работает через работодателя. Попросите его пригласить вас в ARQAU: приглашение появится на этой странице.")}</p>
        </section>
      )}
      {calc && employed && (
        <section className={panel}>
          <LeadBlock quiet={!calc.available_amount_minor}>
            <p className="text-label font-semibold">{tx("Available now", "Доступно сейчас")}</p>
            <p className="mt-1 text-page font-bold leading-tight numbers sm:text-display">{fmt(calc.available_amount_minor)}</p>
          </LeadBlock>
          <PartsBar parts={[
            { label: tx("Already paid", "Уже выплачено"), amount: calc.paid_amount_minor, tone: "green", text: fmt(calc.paid_amount_minor) },
            { label: tx("In open requests", "В открытых запросах"), amount: calc.reserved_amount_minor, tone: "amber", text: fmt(calc.reserved_amount_minor) },
            { label: tx("Available now", "Доступно сейчас"), amount: calc.available_amount_minor, tone: "orange", text: fmt(calc.available_amount_minor) },
            { label: tx("Left until payday", "Останется до зарплаты"), amount: untilPayday, tone: "stone", text: fmt(untilPayday) },
          ]} />
          <dl className="mt-4 divide-y divide-border text-body">
            {([
              [tx("Earned this pay period", "Заработано за период"), fmt(calc.earned_amount_minor)],
              ...(calc.pay_type === "hourly" ? [[tx("Approved shifts", "Подтверждённые смены"), hoursText(calc.approved_minutes ?? 0, locale)]] : []),
              [tx("Your employer's limit", "Лимит работодателя"), fmt(calc.policy_limit_minor)],
            ] as [string, string][]).map(([label, value]) => (
              <div key={label} className="flex justify-between gap-3 py-2.5"><dt className="text-ink-soft">{label}</dt><dd className="font-bold numbers">{value}</dd></div>
            ))}
          </dl>
          {!calc.can_request_withdrawal && (
            <p className="mt-4 rounded-control bg-cream p-3 text-label leading-relaxed">
              {calc.eligibility_reasons.length
                ? calc.eligibility_reasons.map((code) => reasonText(code, locale)).join(" ")
                : tx("There is nothing to request right now.", "Сейчас запрашивать нечего.")}
            </p>
          )}
          {calc.can_request_withdrawal && confirming === null && (
            <form onSubmit={review} className="mt-5 flex flex-wrap items-end gap-3">
              <label className={`${labelText} min-w-[200px] flex-1`}>
                {tx(`Amount, ₸ (up to ${fmt(calc.max_requestable_amount_minor)})`, `Сумма, ₸ (до ${fmt(calc.max_requestable_amount_minor)})`)}
                <input className={field} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required />
              </label>
              <button type="submit" className={`${smallPrimary} py-3`}>{tx("Continue", "Продолжить")}</button>
            </form>
          )}
          {confirming !== null && (
            <div className="mt-5 rounded-control border border-orange/30 bg-orange-soft p-4 text-body">
              <p className="font-bold">{tx(`Request ${fmt(confirming)}?`, `Запросить ${fmt(confirming)}?`)}</p>
              <p className="mt-1 leading-relaxed text-ink-soft">{tx(`Your next payday will be ${fmt(confirming)} smaller. ARQAU does not transfer money: your employer pays approved requests.`, `Выплата в день зарплаты уменьшится на ${fmt(confirming)}. ARQAU не переводит деньги: одобренные запросы выплачивает работодатель.`)}</p>
              <div className="mt-3 flex gap-2">
                <button type="button" disabled={saving} onClick={() => void submit()} className={smallPrimary}>{saving ? tx("Sending…", "Отправляю…") : tx("Send request", "Отправить запрос")}</button>
                <button type="button" disabled={saving} onClick={() => setConfirming(null)} className={smallButton}>{tx("Back", "Назад")}</button>
              </div>
            </div>
          )}
          <div className="mt-3"><ErrorNote text={error} /></div>
        </section>
      )}
      {calc?.pay_type === "hourly" && <MyShifts onChange={load} />}
      <RequestList requests={requests} onChange={load} />
    </div>
  );
}

function RequestList({ requests, onChange }: { requests: WageAccessRequest[]; onChange: () => Promise<void> }) {
  const tx = useText();
  const locale = useLocale();
  const [busy, setBusy] = useState("");
  const [asking, setAsking] = useState("");
  const [error, setError] = useState("");

  async function cancel(id: string) {
    setBusy(id);
    setError("");
    try {
      await api.ewa.cancelRequest(id);
    } catch (e) {
      setError(errorText(e, locale));
    } finally {
      await onChange();
      setBusy("");
      setAsking("");
    }
  }

  return (
    <section className={panel}>
      <h2 className="text-title font-bold">{tx("Your requests", "Ваши запросы")}</h2>
      <ErrorNote text={error} />
      {requests.length === 0 && <EmptyNote>{tx("No requests yet.", "Запросов пока нет.")}</EmptyNote>}
      <ul className="mt-2 divide-y divide-border">
        {requests.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div>
              <p className="text-body font-bold numbers">{formatMinorAsTenge(item.amount_minor, locale)}</p>
              <p className="text-caption text-ink-soft">{formatDay(item.created_at, locale)}{item.rejection_reason ? ` · ${item.rejection_reason}` : ""}</p>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status={item.status} text={requestStatusText(item.status, locale)} />
              {item.status === "pending" && asking !== item.id && <button type="button" disabled={!!busy} onClick={() => setAsking(item.id)} className={smallButton}>{tx("Cancel", "Отменить")}</button>}
            </div>
            {item.status === "pending" && asking === item.id && (
              <div className="w-full">
                <Confirm
                  danger busy={busy === item.id}
                  title={tx(`Cancel the request for ${formatMinorAsTenge(item.amount_minor, locale)}?`, `Отменить запрос на ${formatMinorAsTenge(item.amount_minor, locale)}?`)}
                  text={tx("Your employer will no longer see it as waiting.", "Работодатель больше не увидит его среди ожидающих.")}
                  action={busy === item.id ? tx("Cancelling…", "Отменяю…") : tx("Yes, cancel", "Да, отменить")}
                  onConfirm={() => void cancel(item.id)} onCancel={() => setAsking("")}
                />
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function HistoryPage() {
  const tx = useText();
  const locale = useLocale();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [requests, setRequests] = useState<WageAccessRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const [nextTransactions, nextRequests] = await Promise.all([api.finance.getTransactions(100, 0), api.ewa.getRequests()]);
      setTransactions(nextTransactions);
      setRequests(nextRequests);
      setError("");
    } catch (e) {
      setError(errorText(e, locale));
    } finally {
      setLoading(false);
    }
  }, [locale]);
  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  if (loading) return <Skeleton />;
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title={tx("History", "История")} text={tx("Your early-access requests and recorded transactions.", "Запросы на досрочную выплату и записанные операции.")} />
      <ErrorNote text={error} onRetry={() => void load()} />
      {!error && (
        <>
          <RequestList requests={requests} onChange={load} />
          <section className={panel}>
            <h2 className="text-title font-bold">{tx("Transactions", "Операции")}</h2>
            {transactions.length === 0 && <EmptyNote>{tx("No transactions yet.", "Операций пока нет.")}</EmptyNote>}
            <ul className="mt-2 divide-y divide-border">
              {transactions.map((item) => (
                <li key={item.id} className="flex items-center gap-3 py-2.5">
                  <CategoryTile name={item.category || item.merchant} income={item.type === "income"} />
                  <div className="min-w-0 flex-1">
                    <p className="text-body font-bold">{item.category || item.merchant || (item.type === "income" ? tx("Income", "Доход") : tx("Expense", "Расход"))}</p>
                    <p className="text-caption text-ink-soft">{formatDay(item.date || item.created_at, locale)}</p>
                  </div>
                  <p className={`whitespace-nowrap text-body font-bold numbers ${item.type === "income" ? "text-success" : ""}`}>{item.type === "income" ? "+" : "−"}{formatMinorAsTenge(item.amount_minor, locale)}</p>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}

export function SettingsPage() {
  const tx = useText();
  const { user, logout } = useAuth();
  const personLabel = usePersonLabel();
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  async function signOut() {
    setSaving(true);
    try {
      await logout();
      router.replace("/login");
    } finally {
      setSaving(false);
    }
  }
  const rows: [string, string][] = [
    [tx("Name", "Имя"), personLabel(user?.name) || "—"],
    ["Email", user?.email || "—"],
    [tx("Member since", "С нами с"), formatDay(user?.created_at, useLocale())],
  ];
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title={tx("Settings", "Настройки")} />
      <section className={panel}>
        <h2 className="text-title font-bold">{tx("Profile", "Профиль")}</h2>
        <dl className="mt-3 divide-y divide-border text-body">
          {rows.map(([label, value]) => <div key={label} className="flex justify-between gap-3 py-2.5"><dt className="text-ink-soft">{label}</dt><dd className="min-w-0 break-words font-semibold">{value}</dd></div>)}
        </dl>
        <button type="button" onClick={() => void signOut()} disabled={saving} className={`${smallButton} mt-5`}><LogOut size={15} />{tx("Sign out", "Выйти")}</button>
      </section>
      <EmailPreferences />
      <section className={`${panel} text-body leading-relaxed`}>
        <h2 className="text-title font-bold">{tx("What your employer sees", "Что видит работодатель")}</h2>
        <dl className="mt-3 divide-y divide-border">
          <div className="py-3">
            <dt className="font-bold">{tx("Owners and managers", "Владельцы и менеджеры")}</dt>
            <dd className="mt-1 text-ink-soft">{tx("Your name, department, employment dates and shifts, and your early-access requests: amount, status and the reason you gave. A department manager sees only the requests you made in that department.", "Ваше имя, отдел, даты работы, смены и запросы на досрочную выплату: сумму, статус и указанную вами причину. Менеджер отдела видит только запросы, сделанные вами в этом отделе.")}</dd>
          </div>
          <div className="py-3">
            <dt className="font-bold">{tx("Owners only", "Только владельцы")}</dt>
            <dd className="mt-1 text-ink-soft">{tx("Your salary or hourly rate.", "Вашу зарплату или ставку за час.")}</dd>
          </div>
          <div className="py-3">
            <dt className="font-bold">{tx("Nobody at work", "Никто на работе")}</dt>
            <dd className="mt-1 text-ink-soft">{tx("Your income and expenses, budgets, bills, goals, reserve, and your chats with the assistant.", "Ваши доходы и расходы, бюджеты, счета, цели, резерв и переписку с ассистентом.")}</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
