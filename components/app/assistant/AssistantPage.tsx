"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ArrowRight, ArrowUp, Plus, Square } from "lucide-react";
import { api } from "@/lib/api";
import { errorText, todayInKazakhstan } from "@/lib/appText";
import {
  ask, askNext, clearConversation, getConversation, getServerConversation, isWaiting, openConversation, stopWaiting, subscribe, type Turn,
} from "@/lib/assistant";
import { useAuth } from "@/lib/auth-context";
import { useLocale, useText } from "@/lib/language-context";
import { ErrorNote, PageHeader, smallButton } from "../ui";
import Answer from "./Answer";
import Figures from "./Figures";
import { followUps, startQuestions, type Records } from "./questions";

const LOADERS: { [K in keyof Records]-?: () => Promise<NonNullable<Records[K]>> } = {
  summary: () => api.finance.getSummary(),
  bills: () => api.finance.getBills(),
  goals: () => api.finance.getGoals(),
  budgets: () => api.finance.getBudgets(),
};

/** What the questions on this page are about. A part that fails is simply not used: the assistant works without it. */
function useRecords() {
  const [records, setRecords] = useState<Records | null>(null);
  useEffect(() => {
    let open = true;
    const names = Object.keys(LOADERS) as (keyof Records)[];
    void Promise.allSettled(names.map((name) => LOADERS[name]())).then((results) => {
      if (!open) return;
      setRecords(Object.fromEntries(results.flatMap((result, index) => (result.status === "fulfilled" ? [[names[index], result.value]] : []))));
    });
    return () => { open = false; };
  }, []);
  return records;
}

export default function AssistantPage() {
  const tx = useText();
  const locale = useLocale();
  const { user } = useAuth();
  const records = useRecords();
  const conversation = useSyncExternalStore(subscribe, getConversation, getServerConversation);
  const owner = user?.id;
  const turns = conversation.owner === owner ? conversation.turns : [];
  const waiting = isWaiting(conversation);
  const last = turns.at(-1);
  const lastTurn = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (!owner) return;
    openConversation(owner);
    // A question passed from the dashboard (?q=...) is asked once, on arrival.
    const asked = new URLSearchParams(window.location.search).get("q");
    if (!asked) return;
    window.history.replaceState(null, "", window.location.pathname);
    askNext(asked);
  }, [owner]);

  // The question stays at the top of the view, so a long answer is read from its start.
  useEffect(() => {
    if (!last) return;
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    lastTurn.current?.scrollIntoView?.({ behavior: calm ? "auto" : "smooth", block: "start" });
  }, [last?.id, last?.state]); // eslint-disable-line react-hooks/exhaustive-deps

  const next = last?.reply ? followUps(last.reply, turns.map((turn) => turn.question)) : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={tx("Ask ARQAU", "Спросите ARQAU")}
        text={tx("Answers come from what you recorded: income, expenses, bills, budgets, goals and early pay.", "Ответы строятся на ваших записях: доходы, расходы, счета, бюджеты, цели и досрочные выплаты.")}
      >
        {turns.length > 0 && (
          <button type="button" onClick={clearAndKeepOwner} className={smallButton}><Plus size={16} /> {tx("New conversation", "Новый разговор")}</button>
        )}
      </PageHeader>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,768px)_280px] xl:justify-between xl:gap-12">
        <div className="xl:order-2">{records?.summary && <Figures summary={records.summary} />}</div>
        <div className="min-w-0">
          {!turns.length && (
            <section aria-labelledby="start-questions">
              <h2 id="start-questions" className="text-label font-semibold text-ink-soft">{tx("Start with a question", "С чего начать")}</h2>
              <ul aria-busy={!records} className="mt-2 min-h-[200px] divide-y divide-border border-y border-border">
                {records && startQuestions(records, todayInKazakhstan(), locale).map((text) => (
                  <li key={text}>
                    <button type="button" onClick={() => void ask(text)} className="group flex min-h-12 w-full items-center justify-between gap-4 py-3 text-left text-body font-medium hover:text-orange-dark">
                      {text}<ArrowRight size={16} strokeWidth={1.75} className="shrink-0 text-ink-muted group-hover:text-orange-dark" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <ol role="log" aria-label={tx("Conversation", "Разговор")} className="divide-y divide-border">
            {turns.map((turn) => (
              <li key={turn.id} ref={turn.id === last?.id ? lastTurn : undefined} className="scroll-mt-20 py-6 first:pt-0">
                <h2 className="whitespace-pre-wrap text-title font-bold [overflow-wrap:anywhere]"><span className="sr-only">{tx("You asked: ", "Вы спросили: ")}</span>{turn.question}</h2>
                <div className="mt-3"><Result turn={turn} busy={waiting} /></div>
              </li>
            ))}
          </ol>
          {next.length > 0 && (
            <div role="group" aria-label={tx("Continue with", "Что спросить дальше")} className="flex flex-wrap gap-2 pb-6">
              {next.map((text) => <button key={text} type="button" onClick={() => void ask(text)} className={`${smallButton} text-left`}>{text}</button>)}
            </div>
          )}
          <Composer waiting={waiting} started={turns.length > 0} />
        </div>
      </div>
    </div>
  );
}

function clearAndKeepOwner() {
  const { owner } = getConversation();
  clearConversation();
  if (owner) openConversation(owner);
  document.getElementById("assistant-question")?.focus();
}

function Result({ turn, busy }: { turn: Turn; busy: boolean }) {
  const tx = useText();
  const locale = useLocale();
  if (turn.state === "waiting") return <Waiting />;
  if (turn.reply && turn.state === "answered") return <Answer reply={turn.reply} />;
  const retry = busy ? undefined : () => void ask(turn.question, turn.id);
  if (turn.state === "stopped") {
    return (
      <p className="flex flex-wrap items-center gap-x-3 text-body text-ink-soft">
        {tx("You stopped this question.", "Вы остановили этот вопрос.")}
        {retry && <button type="button" onClick={retry} className="min-h-11 font-semibold text-orange-dark hover:underline sm:min-h-8">{tx("Ask again", "Спросить снова")}</button>}
      </p>
    );
  }
  return (
    <ErrorNote
      text={turn.state === "timeout" ? tx("No answer arrived in time. Your question is kept.", "Ответ не пришёл вовремя. Вопрос сохранён.") : errorText(turn.error, locale)}
      onRetry={retry}
    />
  );
}

function Waiting() {
  const tx = useText();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="space-y-3">
      <p className="text-body text-ink-soft">{slow ? tx("Still working. This can take up to half a minute.", "Ещё считаю. Это может занять до полуминуты.") : tx("Checking your figures…", "Проверяю ваши данные…")}</p>
      <div aria-hidden="true" className="space-y-2">
        <div className="h-3 w-11/12 rounded-control bg-cream-soft" />
        <div className="h-3 w-2/3 rounded-control bg-cream-soft" />
      </div>
    </div>
  );
}

function Composer({ waiting, started }: { waiting: boolean; started: boolean }) {
  const tx = useText();
  const [question, setQuestion] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);

  // Grows with the text up to about six lines.
  useEffect(() => {
    const box = input.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${Math.min(box.scrollHeight, 160)}px`;
  }, [question]);

  function send() {
    if (waiting || !question.trim()) return;
    void ask(question);
    setQuestion("");
  }

  return (
    <div className={`bg-canvas pb-3 pt-3 ${started ? "sticky bottom-0 border-t border-border" : ""}`}>
      <form
        onSubmit={(event) => { event.preventDefault(); send(); }}
        className="flex items-end gap-2 rounded-panel border border-field-border bg-white p-2 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-orange-dark"
      >
        <textarea
          id="assistant-question"
          ref={input}
          rows={1}
          aria-label={tx("Your question", "Ваш вопрос")}
          className="max-h-40 min-h-11 min-w-0 flex-1 resize-none bg-transparent px-2 py-2.5 text-lead outline-none! sm:text-body"
          maxLength={2000}
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            send();
          }}
          placeholder={tx("Your question", "Ваш вопрос")}
        />
        {waiting ? (
          <button type="button" onClick={stopWaiting} className={`${smallButton} min-h-11`}><Square size={14} /> {tx("Stop", "Стоп")}</button>
        ) : (
          <button type="submit" disabled={!question.trim()} className="ui-button-primary min-h-11"><ArrowUp size={16} /> {tx("Ask", "Спросить")}</button>
        )}
      </form>
      <p className="mt-2 text-caption text-ink-soft">
        {started
          ? tx("Explanations, not financial advice. The conversation is cleared when you reload the page or sign out.", "Это пояснения, а не финансовый совет. Разговор исчезнет, если обновить страницу или выйти.")
          : tx("ARQAU cannot see your bank account and never moves money. These are explanations, not financial advice.", "ARQAU не видит ваш банковский счёт и не переводит деньги. Это пояснения, а не финансовый совет.")}
      </p>
    </div>
  );
}
