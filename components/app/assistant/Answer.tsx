"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, Copy } from "lucide-react";
import type { CopilotResponse, PurchaseAnalysis, WithdrawalAnalysis } from "@/lib/api";
import { formatDay } from "@/lib/appText";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import { Rows } from "../AuthenticatedPages";
import { usePurchaseVerdict } from "../PurchaseScenario";
import Visuals from "./Visuals";

/** "39 266 ₸" stays on one line and stands out, whoever wrote the text. */
const AMOUNT = /((?<!\d)[−-]?(?:\d{1,3}(?:[ ,\u00a0\u202f]\d{3})+|\d+)(?:[.,]\d{1,2})?\s?₸)/;

function Inline({ text }: { text: string }) {
  return text.split(/\*\*(.+?)\*\*/).map((part, index) =>
    part.split(AMOUNT).map((piece, at) => {
      if (at % 2) return <strong key={`${index}.${at}`} className="whitespace-nowrap font-bold numbers">{piece}</strong>;
      return index % 2 && piece ? <strong key={`${index}.${at}`} className="font-bold">{piece}</strong> : piece;
    }));
}

/** Paragraphs and lists of an answer. Nothing in it is read as HTML. */
export function AnswerBody({ text }: { text: string }) {
  const blocks: { list?: "ul" | "ol"; lines: string[] }[] = [];
  let open = false; // whether the next line may join the last block
  for (const line of text.split("\n")) {
    const item = /^\s*(?:([-*•])|\d+[.)])\s+(.*)$/.exec(line);
    const list = item ? (item[1] ? "ul" : "ol") : undefined;
    const content = item ? item[2] : line.replace(/^#+\s*/, "").trim();
    const last = blocks.at(-1);
    if (!content) open = false;
    else if (last && last.list === list && (list || open)) { last.lines.push(content); open = true; }
    else { blocks.push({ list, lines: [content] }); open = true; }
  }
  return (
    <div className="space-y-3 text-body [overflow-wrap:anywhere]">
      {blocks.map(({ list: List, lines }, index) =>
        List ? (
          <List key={index} className={`space-y-1 pl-5 ${List === "ul" ? "list-disc" : "list-decimal"} marker:text-ink-soft`}>
            {lines.map((line, row) => <li key={row}><Inline text={line} /></li>)}
          </List>
        ) : <p key={index}><Inline text={lines.join(" ")} /></p>,
      )}
    </div>
  );
}

const link = "inline-flex min-h-11 items-center text-label font-semibold text-orange-dark hover:underline";

/** What the server decided, above whatever explains it. The AI has no part in this line. */
function Verdict({ label, amount, text, good }: { label: string; amount: number; text: string; good: boolean }) {
  const tx = useText();
  const locale = useLocale();
  return (
    <div className={`border-l-4 pl-4 ${good ? "border-success" : "border-orange"}`}>
      <p className="text-label text-ink-soft">{label}: <b className="numbers text-ink">{formatMinorAsTenge(amount, locale)}</b></p>
      <p className={`mt-1 text-title font-bold leading-snug ${good ? "text-success" : "text-orange-dark"}`}>{text}</p>
      <p className="mt-1 text-caption text-ink-soft">{tx("Calculated by ARQAU from your records", "Рассчитано ARQAU по вашим записям")}</p>
    </div>
  );
}

function PurchaseVerdict({ result }: { result: PurchaseAnalysis }) {
  const tx = useText();
  const { verdict, good } = usePurchaseVerdict(result);
  return <Verdict label={tx("Purchase", "Покупка")} amount={result.purchase_amount_minor} text={verdict} good={good} />;
}

function EarlyPayVerdict({ result }: { result: WithdrawalAnalysis }) {
  const tx = useText();
  const can = result.requestability.requestable;
  return <Verdict label={tx("Early pay", "Досрочная выплата")} amount={result.requested_amount_minor} good={can}
    text={can ? tx("You could request this amount.", "Эту сумму можно запросить.") : tx("You cannot request this amount now.", "Сейчас эту сумму запросить нельзя.")} />;
}

function MoneyResult({ result, saving }: { result: PurchaseAnalysis; saving: boolean }) {
  const tx = useText();
  const locale = useLocale();
  if (result.verdict === "unknown") return <Link href="/dashboard/finance" className={link}>{tx("Add income", "Добавить доход")}</Link>;
  const fmt = (minor: number | null) => (minor === null ? "—" : formatMinorAsTenge(minor, locale));
  const rows: [string, string, string][] = [
    [tx("Safe to spend", "Можно потратить"), fmt(result.safe_to_spend_before_minor), fmt(result.safe_to_spend_after_minor)],
  ];
  if (!saving) rows.push([tx("Left this month", "Остаток за месяц"), fmt(result.net_before_minor), fmt(result.net_after_minor)]);
  if (result.category !== null) {
    rows.push([
      tx(`${result.category} budget`, `Бюджет «${result.category}»`),
      fmt(result.category_budget_remaining_before_minor), fmt(result.category_budget_remaining_after_minor),
    ]);
  }
  return (
    <div>
      <Rows rows={rows} />
      {!saving && <Link href="/dashboard/what-if" className={link}>{tx("Try other amounts in What if", "Проверить другие суммы в «Что если»")}</Link>}
    </div>
  );
}

function EarlyPayResult({ result }: { result: WithdrawalAnalysis }) {
  const tx = useText();
  const locale = useLocale();
  const fmt = (minor: number | null | undefined) => (minor == null ? "—" : formatMinorAsTenge(minor, locale));
  return (
    <div>
      {result.requestability.requestable && (
        <Rows rows={[[tx("Available early", "Доступно досрочно"), fmt(result.current_state.available_amount_minor), fmt(result.impact.remaining_available_amount_minor)]]} />
      )}
      <Link href="/dashboard/get-money" className={link}>{tx("Open early access", "Открыть досрочный доступ")}</Link>
    </div>
  );
}

function Records({ reply }: { reply: CopilotResponse }) {
  const tx = useText();
  const locale = useLocale();
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale);
  const facts = reply.authoritative_facts;
  const row = (key: string, name: string, note: React.ReactNode, value: string) => (
    <li key={key} className="flex items-start justify-between gap-4 py-2.5">
      <div className="min-w-0"><p className="font-semibold [overflow-wrap:anywhere]">{name}</p>{note}</div>
      <p className="shrink-0 font-semibold numbers">{value}</p>
    </li>
  );
  return (reply.related_records ?? []).map((kind) => (
    <div key={kind}>
      <p className="text-label font-semibold text-ink-soft">
        {kind === "bills" ? tx("Your unpaid bills, in order", "Ваши неоплаченные счета по порядку") : tx("Your goals", "Ваши цели")}
      </p>
      <ul className="mt-1 divide-y divide-border border-y border-border text-body">
        {kind === "bills"
          ? facts.bills?.map((bill, index) => row(`${index}`, bill.title, (
              <p className={`text-caption ${bill.overdue ? "text-danger" : "text-ink-soft"}`}>
                {bill.overdue
                  ? tx(`Overdue since ${formatDay(bill.due_date, locale)}`, `Просрочен с ${formatDay(bill.due_date, locale)}`)
                  : tx(`Due ${formatDay(bill.due_date, locale)}`, `Оплатить до ${formatDay(bill.due_date, locale)}`)}
                {bill.payments > 1 && tx(`, ${bill.payments} payments`, `, платежей: ${bill.payments}`)}
              </p>
            ), fmt(bill.amount_minor)))
          : facts.goal_plans?.map((goal, index) => row(`${index}`, goal.title, (
              <p className="text-caption text-ink-soft">
                {goal.monthly_plan_minor === null
                  ? tx("No monthly plan", "Плана на месяц нет")
                  : tx(`This month: ${fmt(goal.saved_this_month_minor)} of ${fmt(goal.monthly_plan_minor)}`, `В этом месяце: ${fmt(goal.saved_this_month_minor)} из ${fmt(goal.monthly_plan_minor)}`)}
              </p>
            ), tx(`${goal.progress_percent}% saved`, `накоплено ${goal.progress_percent}%`)))}
      </ul>
      <Link href="/dashboard/finance#plans" className={link}>{kind === "bills" ? tx("Open bills", "Открыть счета") : tx("Open goals", "Открыть цели")}</Link>
    </div>
  ));
}

/** Why the server answered by itself, in plain words. */
function useReason(code: string | null) {
  const tx = useText();
  switch (code) {
    case "local_rate_limit":
      return tx("You have used this hour's AI answers.", "Лимит ответов ИИ на этот час исчерпан.");
    case "provider_timeout":
      return tx("The AI took too long.", "ИИ отвечал слишком долго.");
    case "contradicts_server": case "review_disagrees":
      return tx("The AI's answer did not match our calculation, so it is not shown.", "Ответ ИИ не совпал с нашим расчётом, поэтому мы его не показываем.");
    case "malformed_response": case "schema_invalid": case "unsafe_content": case "unsupported_amount": case "provider_token_limit": case "not_reviewed":
      return tx("The AI's answer did not pass our check, so it is not shown.", "Ответ ИИ не прошёл проверку, поэтому мы его не показываем.");
    default:
      return tx("The AI is not available right now.", "ИИ сейчас недоступен.");
  }
}

function CopyButton({ text }: { text: string }) {
  const tx = useText();
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  async function copy() {
    try {
      await navigator.clipboard.writeText(text.replace(/\*\*(.+?)\*\*/g, "$1"));
      setState("done");
    } catch {
      setState("failed");
    }
    setTimeout(() => setState("idle"), 2000);
  }
  return (
    <button type="button" onClick={copy} className="inline-flex min-h-11 shrink-0 items-center justify-end gap-1.5 text-label max-sm:-mt-1.5 max-sm:min-w-11 font-semibold text-ink-soft hover:text-ink sm:min-h-8">
      {state === "done" ? <Check size={16} strokeWidth={1.75} /> : <Copy size={16} strokeWidth={1.75} />}
      <span aria-live="polite" className={state === "idle" ? "max-sm:sr-only" : ""}>{state === "done" ? tx("Copied", "Скопировано") : state === "failed" ? tx("Could not copy", "Не удалось скопировать") : tx("Copy", "Копировать")}</span>
    </button>
  );
}

export default function Answer({ reply }: { reply: CopilotResponse }) {
  const tx = useText();
  const byAI = reply.ai_metadata.generated;
  const reason = useReason(reply.ai_metadata.fallback_reason);
  const money = reply.saving_analysis ?? reply.purchase_analysis;
  return (
    <div className="space-y-4">
      {reply.purchase_analysis && <PurchaseVerdict result={reply.purchase_analysis} />}
      {reply.withdrawal_analysis && <EarlyPayVerdict result={reply.withdrawal_analysis} />}
      <AnswerBody text={reply.response} />
      <Visuals reply={reply} />
      {money && <MoneyResult result={money} saving={!!reply.saving_analysis} />}
      {reply.withdrawal_analysis && <EarlyPayResult result={reply.withdrawal_analysis} />}
      <Records reply={reply} />
      <div className="flex items-start justify-between gap-x-4 text-caption text-ink-soft">
        <p className="min-w-0 max-w-[64ch] py-1.5">
          <b className="font-semibold text-ink">{byAI ? tx("Written by AI", "Ответ написан ИИ") : tx("Calculated by ARQAU, without AI", "Рассчитано ARQAU, без ИИ")}</b>
          {byAI ? tx(", amounts checked against your records.", ", суммы сверены с вашими записями.") : <>. {reason}</>}
        </p>
        <CopyButton text={reply.response} />
      </div>
      {(reply.key_facts.length > 0 || reply.data_limitations.length > 0) && (
        <details className="text-label">
          <summary className="cursor-pointer py-1 font-semibold text-orange-dark">{tx("How this was calculated", "На чём основан ответ")}</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-soft">
            {[...reply.key_facts.map((fact) => fact.text), ...reply.data_limitations].map((text, index) => <li key={index}>{text}</li>)}
          </ul>
        </details>
      )}
    </div>
  );
}
