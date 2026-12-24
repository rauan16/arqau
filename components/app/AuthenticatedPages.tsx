"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { LogOut, Send, Sparkles } from "lucide-react";
import { api, ApiError, type Budget, type CopilotResponse, type EWAResultResponse, type PurchaseAnalysis, type Transaction, type WageAccessRequest, type WithdrawalAnalysis } from "@/lib/api";
import { errorText, formatDay, reasonText, requestStatusText } from "@/lib/appText";
import { useAuth } from "@/lib/auth-context";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge, parseTenge } from "@/lib/money";
import Invitations from "./Invitations";
import { AnswerText, ErrorNote, field, labelText, PageHeader, panel, RefreshButton, Skeleton, smallButton, smallPrimary, StatusBadge, SuccessNote } from "./ui";

interface Turn {
  question: string;
  reply?: CopilotResponse;
  error?: string;
}

export function PersonalAIPage() {
  const tx = useText();
  const locale = useLocale();
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [loading, setLoading] = useState(false);
  const busy = useRef(false);
  const end = useRef<HTMLDivElement>(null);

  const send = useCallback(async (text: string) => {
    const prompt = text.trim();
    if (!prompt || busy.current) return;
    busy.current = true;
    setLoading(true);
    setQuestion("");
    setTurns((current) => [...current, { question: prompt }]);
    const finish = (result: Partial<Turn>) =>
      setTurns((current) => current.map((turn, index) => (index === current.length - 1 ? { ...turn, ...result } : turn)));
    try {
      finish({ reply: await api.ai.chat(prompt) });
    } catch (e) {
      finish({ error: errorText(e, locale) });
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, [locale]);

  // A question passed from the dashboard (?q=...) is asked once, on arrival.
  useEffect(() => {
    const asked = new URLSearchParams(window.location.search).get("q");
    if (!asked) return;
    window.history.replaceState(null, "", window.location.pathname);
    void Promise.resolve().then(() => send(asked));
  }, [send]);

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [turns]);

  const lastReply = turns.at(-1)?.reply;
  const suggestions = lastReply?.suggested_questions.length
    ? lastReply.suggested_questions.slice(0, 3)
    : [
        tx("How much can I spend this month?", "Сколько я могу потратить в этом месяце?"),
        tx("Can I afford a 30,000 ₸ purchase?", "Могу ли я позволить себе покупку за 30 000 ₸?"),
        tx("How much can I get before payday?", "Сколько я могу получить до зарплаты?"),
      ];

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader
        title={tx("Ask ARQAU", "Спросите ARQAU")}
        text={tx(
          "Answers use your own records in ARQAU. It cannot see your bank account and cannot move money. Ask each question in full: earlier messages are not remembered.",
          "Ответы основаны на ваших данных в ARQAU. Банковский счёт ассистент не видит и деньги не переводит. Задавайте вопрос полностью: предыдущие сообщения не запоминаются.",
        )}
      />
      <div className="space-y-5" aria-live="polite">
        {turns.map((turn, index) => (
          <div key={index} className="space-y-3">
            <p className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap rounded-[18px] rounded-br-md bg-ink px-4 py-3 text-[14px] text-cream">{turn.question}</p>
            {turn.reply && <Answer reply={turn.reply} />}
            {turn.error && <ErrorNote text={turn.error} onRetry={loading ? undefined : () => void send(turn.question)} />}
            {!turn.reply && !turn.error && (
              <p className="flex w-fit items-center gap-2 rounded-[18px] bg-white/80 px-4 py-3 text-[14px] text-ink-soft">
                <Sparkles size={15} className="animate-pulse text-orange" /> {tx("Checking your figures…", "Проверяю ваши данные…")}
              </p>
            )}
          </div>
        ))}
        <div ref={end} />
      </div>
      <div className="flex flex-wrap gap-2">
        {suggestions.map((text) => (
          <button key={text} type="button" disabled={loading} onClick={() => void send(text)} className={`${smallButton} text-left font-semibold`}>{text}</button>
        ))}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); void send(question); }} className="sticky bottom-4 flex items-center gap-2 rounded-[18px] border border-ink/[0.12] bg-white p-2 shadow-[0_18px_38px_-28px_rgba(22,20,18,0.6)]">
        <input
          aria-label={tx("Your question", "Ваш вопрос")}
          className="min-w-0 flex-1 bg-transparent px-3 py-2 text-[14px] outline-none"
          maxLength={2000}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={tx("Ask about your money", "Спросите о своих деньгах")}
        />
        <button className={smallPrimary} disabled={loading || !question.trim()} type="submit">
          <Send size={15} /> {tx("Send", "Отправить")}
        </button>
      </form>
    </div>
  );
}

function Answer({ reply }: { reply: CopilotResponse }) {
  const tx = useText();
  return (
    <div className="max-w-[92%] rounded-[18px] rounded-bl-md border border-ink/[0.08] bg-white/80 px-4 py-4">
      <AnswerText text={reply.response} />
      {reply.key_facts.length > 0 && (
        <details className="mt-3 text-[13px]">
          <summary className="cursor-pointer font-semibold text-orange-dark">{tx("Figures used", "Использованные данные")}</summary>
          <ul className="mt-2 space-y-1 text-ink-soft">{reply.key_facts.map((fact, index) => <li key={index}>{fact.text}</li>)}</ul>
        </details>
      )}
      {reply.data_limitations.length > 0 && (
        <p className="mt-3 text-[12px] leading-relaxed text-ink-soft">{tx("Note", "Учтите")}: {reply.data_limitations.join(" ")}</p>
      )}
      <p className="mt-3 border-t border-ink/[0.08] pt-2 text-[12px] leading-relaxed text-ink-soft">
        {reply.ai_metadata.generated
          ? tx("Written by AI, amounts checked against your data.", "Ответ написан ИИ, суммы сверены с вашими данными.")
          : tx("Calculated by ARQAU from your data, without AI.", "Рассчитано ARQAU по вашим данным, без ИИ.")}{" "}
        {reply.disclaimer}
      </p>
    </div>
  );
}

export function WhatIfPage() {
  const tx = useText();
  const [mode, setMode] = useState<"purchase" | "wages">("purchase");
  const tab = (value: typeof mode, text: string) => (
    <button type="button" role="tab" aria-selected={mode === value} onClick={() => setMode(value)} className={`flex-1 rounded-xl px-4 py-2.5 text-[13px] font-bold ${mode === value ? "bg-ink text-cream" : "text-ink-soft hover:text-ink"}`}>{text}</button>
  );
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title={tx("What if?", "Что, если?")} text={tx("Try a decision before you make it. Nothing is sent, reserved or saved.", "Проверьте решение заранее. Ничего не отправляется, не резервируется и не сохраняется.")} />
      <div role="tablist" className="flex gap-1 rounded-2xl border border-ink/[0.08] bg-white/80 p-1">
        {tab("purchase", tx("I buy something", "Куплю что-то"))}
        {tab("wages", tx("I take wages early", "Возьму зарплату раньше"))}
      </div>
      {mode === "purchase" ? <PurchaseScenario /> : <WagesScenario />}
    </div>
  );
}

function Rows({ rows }: { rows: [label: string, before: string, after: string][] }) {
  const tx = useText();
  return (
    <table className="w-full text-[14px]">
      <thead>
        <tr className="text-left text-[12px] text-ink-soft">
          <th className="py-2 font-semibold"><span className="sr-only">{tx("Figure", "Показатель")}</span></th>
          <th className="py-2 text-right font-semibold">{tx("Now", "Сейчас")}</th>
          <th className="py-2 text-right font-semibold">{tx("After", "После")}</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-ink/[0.07]">
        {rows.map(([label, before, after]) => (
          <tr key={label}>
            <td className="py-2.5 pr-2">{label}</td>
            <td className="py-2.5 text-right numbers">{before}</td>
            <td className="py-2.5 pl-2 text-right font-bold numbers">{after}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function PurchaseScenario() {
  const tx = useText();
  const locale = useLocale();
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [result, setResult] = useState<PurchaseAnalysis | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const fmt = (minor: number | null) => (minor === null ? "—" : formatMinorAsTenge(minor, locale));

  useEffect(() => {
    // Optional: without budgets the scenario still works, just without categories.
    api.finance.getBudgets().then(setBudgets).catch(() => setBudgets([]));
  }, []);

  async function check(event: React.FormEvent) {
    event.preventDefault();
    const minor = parseTenge(amount);
    if (minor === null) return setError(tx("Enter a price greater than zero.", "Введите цену больше нуля."));
    setLoading(true);
    setError("");
    try {
      setResult(await api.financial.analyzePurchase(minor, category || undefined));
    } catch (e) {
      setResult(null);
      setError(errorText(e, locale));
    } finally {
      setLoading(false);
    }
  }

  // An answer belongs to the price it was calculated for, so any edit clears it.
  const edit = (update: () => void) => { update(); setResult(null); setError(""); };

  const budgetLeft = result?.category_budget_remaining_after_minor ?? null;
  const verdict = result && {
    fits: budgetLeft === null
      ? tx("It fits. Your budgets stay untouched.", "Укладывается. Бюджеты не пострадают.")
      : budgetLeft >= 0
        ? tx(`It fits inside the ${result.category} budget.`, `Укладывается в бюджет «${result.category}».`)
        : tx(
            `You have enough this month, but the ${result.category} budget would be ${fmt(-budgetLeft)} over its limit.`,
            `Денег в этом месяце хватает, но бюджет «${result.category}» будет превышен на ${fmt(-budgetLeft)}.`,
          ),
    uses_budgets: tx(`Only by taking ${fmt(result.shortfall_minor)} from money set aside for budgets.`, `Только если взять ${fmt(result.shortfall_minor)} из денег, отложенных на бюджеты.`),
    exceeds_income: tx("It costs more than you have left this month.", "Это больше, чем осталось у вас в этом месяце."),
    no_income_recorded: tx("No income is recorded this month, so this cannot be judged yet.", "Доход за этот месяц не записан, поэтому оценить пока нельзя."),
  }[result.outcome];

  return (
    <section className={panel}>
      <form onSubmit={check} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <label className={labelText}>{tx("Price, ₸", "Цена, ₸")}
          <input className={field} inputMode="decimal" value={amount} onChange={(e) => edit(() => setAmount(e.target.value))} disabled={loading} placeholder="30 000" required />
        </label>
        <label className={labelText}>{tx("Budget", "Бюджет")}
          <select className={field} value={category} onChange={(e) => edit(() => setCategory(e.target.value))} disabled={loading}>
            <option value="">{tx("Not from a budget", "Не из бюджета")}</option>
            {budgets.map((item) => <option key={item.id} value={item.category}>{item.category}</option>)}
          </select>
        </label>
        <button className={`${smallPrimary} justify-center py-3`} disabled={loading}>{loading ? tx("Checking…", "Считаю…") : tx("Check", "Проверить")}</button>
      </form>
      <div className="mt-4"><ErrorNote text={error} /></div>
      {result && (
        <div className="mt-2 space-y-4">
          <p className="text-[13px] text-ink-soft">{tx("Purchase", "Покупка")}: <b className="numbers text-ink">{fmt(result.purchase_amount_minor)}</b></p>
          <p className={`text-[18px] font-extrabold ${result.outcome === "fits" && (budgetLeft ?? 0) >= 0 ? "text-green-700" : "text-orange-dark"}`}>{verdict}</p>
          <Rows
            rows={[
              [tx("Left this month", "Остаток за месяц"), fmt(result.net_before_minor), fmt(result.net_after_minor)],
              [tx("Safe to spend", "Можно потратить"), fmt(result.safe_to_spend_before_minor), fmt(result.safe_to_spend_after_minor)],
              ...(result.category
                ? ([[tx(`${result.category} budget`, `Бюджет «${result.category}»`), fmt(result.category_budget_remaining_before_minor), fmt(result.category_budget_remaining_after_minor)]] as [string, string, string][])
                : []),
            ]}
          />
          {result.unbudgeted_category && (
            <p className="text-[13px]">{tx(`There is no “${result.unbudgeted_category}” budget, so none was used.`, `Бюджета «${result.unbudgeted_category}» нет, поэтому он не учтён.`)}</p>
          )}
          <p className="text-[12px] leading-relaxed text-ink-soft">
            {tx(
              "Based on the income, expenses and budgets you recorded this month, not on your bank balance.",
              "Расчёт по доходам, расходам и бюджетам, записанным в этом месяце, а не по балансу банковского счёта.",
            )}{" "}
            {result.outcome === "no_income_recorded" && <Link href="/dashboard/finance" className="font-bold text-orange-dark underline">{tx("Add income", "Добавить доход")}</Link>}
          </p>
        </div>
      )}
    </section>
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
    if (minor === null) return setError(tx("Enter an amount greater than zero.", "Введите сумму больше нуля."));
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
          <p className={`text-[18px] font-extrabold ${possible ? "text-green-700" : "text-orange-dark"}`}>
            {possible
              ? tx("You could request this amount.", "Эту сумму можно запросить.")
              : tx("You cannot request this amount now.", "Сейчас эту сумму запросить нельзя.")}
          </p>
          {!possible && <p className="text-[14px]">{reasons.join(" ")}</p>}
          {possible && (
            <>
              <Rows rows={[
                [tx("Available early", "Доступно досрочно"), fmt(result.current_state.available_amount_minor), fmt(result.impact.remaining_available_amount_minor)],
                [tx("Taken early this period", "Взято досрочно за период"), fmt(result.impact.exposure_before_minor), fmt(result.impact.exposure_after_minor)],
              ]} />
              <p className="text-[14px]">{tx(`Your next payday would be ${fmt(result.requested_amount_minor)} smaller.`, `Выплата в день зарплаты уменьшится на ${fmt(result.requested_amount_minor)}.`)}</p>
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
    if (minor === null) return setError(tx("Enter an amount greater than zero.", "Введите сумму больше нуля."));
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
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title={tx("Get wages early", "Зарплата раньше срока")} text={tx("Request part of the wages you have already earned. Your employer reviews every request.", "Запросите часть уже заработанных денег. Каждый запрос рассматривает работодатель.")}>
        <RefreshButton onClick={() => void load()} />
      </PageHeader>
      <Invitations onChange={() => void load()} />
      <ErrorNote text={loadError} onRetry={() => void load()} />
      <SuccessNote text={message} />
      {calc && (
        <section className={panel}>
          <p className="text-[13px] font-semibold text-ink-soft">{tx("Available now", "Доступно сейчас")}</p>
          <p className="mt-1 text-[42px] font-extrabold leading-tight numbers">{fmt(calc.available_amount_minor)}</p>
          <dl className="mt-4 divide-y divide-ink/[0.07] text-[14px]">
            {([
              [tx("Earned this pay period", "Заработано за период"), calc.earned_amount_minor],
              [tx("Your employer's limit", "Лимит работодателя"), calc.policy_limit_minor],
              [tx("In open requests", "В открытых запросах"), calc.reserved_amount_minor],
              [tx("Already paid", "Уже выплачено"), calc.paid_amount_minor],
            ] as [string, number][]).map(([label, value]) => (
              <div key={label} className="flex justify-between gap-3 py-2.5"><dt className="text-ink-soft">{label}</dt><dd className="font-bold numbers">{fmt(value)}</dd></div>
            ))}
          </dl>
          {!calc.can_request_withdrawal && (
            <p className="mt-4 rounded-xl bg-orange-soft p-3 text-[13px] leading-relaxed">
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
            <div className="mt-5 rounded-xl border border-orange/30 bg-orange-soft p-4 text-[14px]">
              <p className="font-extrabold">{tx(`Request ${fmt(confirming)}?`, `Запросить ${fmt(confirming)}?`)}</p>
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
      <RequestList requests={requests} onChange={load} />
    </div>
  );
}

function RequestList({ requests, onChange }: { requests: WageAccessRequest[]; onChange: () => Promise<void> }) {
  const tx = useText();
  const locale = useLocale();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function cancel(id: string) {
    if (!window.confirm(tx("Cancel this request?", "Отменить этот запрос?"))) return;
    setBusy(id);
    setError("");
    try {
      await api.ewa.cancelRequest(id);
    } catch (e) {
      setError(errorText(e, locale));
    } finally {
      await onChange();
      setBusy("");
    }
  }

  return (
    <section className={panel}>
      <h2 className="text-[18px] font-extrabold">{tx("Your requests", "Ваши запросы")}</h2>
      <ErrorNote text={error} />
      {requests.length === 0 && <p className="mt-3 text-[13px] text-ink-soft">{tx("No requests yet.", "Запросов пока нет.")}</p>}
      <ul className="mt-2 divide-y divide-ink/[0.07]">
        {requests.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div>
              <p className="text-[15px] font-bold numbers">{formatMinorAsTenge(item.amount_minor, locale)}</p>
              <p className="text-[12px] text-ink-soft">{formatDay(item.created_at, locale)}{item.rejection_reason ? ` · ${item.rejection_reason}` : ""}</p>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status={item.status} text={requestStatusText(item.status, locale)} />
              {item.status === "pending" && <button type="button" disabled={busy === item.id} onClick={() => void cancel(item.id)} className={smallButton}>{tx("Cancel", "Отменить")}</button>}
            </div>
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
            <h2 className="text-[18px] font-extrabold">{tx("Transactions", "Операции")}</h2>
            {transactions.length === 0 && <p className="mt-3 text-[13px] text-ink-soft">{tx("No transactions yet.", "Операций пока нет.")}</p>}
            <ul className="mt-2 divide-y divide-ink/[0.07]">
              {transactions.map((item) => (
                <li key={item.id} className="flex justify-between gap-3 py-3">
                  <div>
                    <p className="text-[14px] font-bold">{item.category || item.merchant || (item.type === "income" ? tx("Income", "Доход") : tx("Expense", "Расход"))}</p>
                    <p className="text-[12px] text-ink-soft">{formatDay(item.date || item.created_at, locale)}</p>
                  </div>
                  <p className="whitespace-nowrap text-[14px] font-bold numbers">{item.type === "income" ? "+" : "−"}{formatMinorAsTenge(item.amount_minor, locale)}</p>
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
    [tx("Name", "Имя"), user?.name || "—"],
    ["Email", user?.email || "—"],
    [tx("Member since", "С нами с"), formatDay(user?.created_at, useLocale())],
  ];
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title={tx("Settings", "Настройки")} />
      <section className={panel}>
        <h2 className="text-[18px] font-extrabold">{tx("Profile", "Профиль")}</h2>
        <dl className="mt-3 divide-y divide-ink/[0.07] text-[14px]">
          {rows.map(([label, value]) => <div key={label} className="flex justify-between gap-3 py-2.5"><dt className="text-ink-soft">{label}</dt><dd className="min-w-0 break-words font-semibold">{value}</dd></div>)}
        </dl>
        <button type="button" onClick={() => void signOut()} disabled={saving} className={`${smallButton} mt-5`}><LogOut size={15} />{tx("Sign out", "Выйти")}</button>
      </section>
    </div>
  );
}
