"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { errorText, todayInKazakhstan } from "@/lib/appText";
import { useLocale, useText } from "@/lib/language-context";
import { capitalized, monthLabel } from "@/lib/month";
import EarlyAccess from "./dashboard/EarlyAccess";
import { Heading, Plans, RECENT, RecentTransactions, UpcomingBills } from "./dashboard/Lists";
import Month from "./dashboard/Month";
import { nextStep } from "./dashboard/nextStep";
import Invitations from "./Invitations";
import { ErrorNote, PageHeader, panel, RefreshButton, smallButton } from "./ui";

const LOADERS = {
  summary: () => api.finance.getSummary(),
  bills: () => api.finance.getBills(),
  goals: () => api.finance.getGoals(),
  budgets: () => api.finance.getBudgets(),
  transactions: () => api.finance.getTransactions(RECENT),
  wages: () => api.ewa.getCalculation(),
  requests: () => api.ewa.getRequests(),
};
type Part = keyof typeof LOADERS;
type Data = { [K in Part]?: Awaited<ReturnType<(typeof LOADERS)[K]>> };
const PARTS = Object.keys(LOADERS) as Part[];

export default function DashboardHome() {
  const tx = useText();
  const locale = useLocale();
  const [data, setData] = useState<Data>({});
  const [failed, setFailed] = useState<Partial<Record<Part, unknown>>>({});
  const lastLoad = useRef(0);

  // Every part arrives and fails on its own: one slow or broken answer does not hide the others.
  const load = useCallback(() => {
    const turn = ++lastLoad.current;
    for (const part of PARTS) {
      LOADERS[part]().then(
        (value) => {
          if (turn !== lastLoad.current) return;
          setData((all) => ({ ...all, [part]: value }));
          setFailed((all) => ({ ...all, [part]: undefined }));
        },
        (error: unknown) => { if (turn === lastLoad.current) setFailed((all) => ({ ...all, [part]: error })); },
      );
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const { summary, bills, goals, budgets, transactions, wages, requests } = data;
  const today = todayInKazakhstan();
  // Without all four, a more important step could be missing from view.
  const step = summary && bills && goals && budgets ? nextStep({ summary, bills, goals, budgets, today }) : null;
  const down = PARTS.every((part) => failed[part] && !data[part]);
  const part = (needs: Part[], children: React.ReactNode, tall = false) => {
    const error = needs.map((name) => failed[name]).find(Boolean);
    const ready = needs.every((name) => data[name]);
    return (
      <>
        {!!error && <div className="my-3"><ErrorNote text={errorText(error, locale)} onRetry={load} /></div>}
        {ready ? children : !error && <div aria-busy="true" className={`mt-4 animate-pulse rounded-control bg-cream-soft ${tall ? "h-48" : "h-24"}`} />}
      </>
    );
  };
  const questions = [
    tx("How much can I spend this month?", "Сколько я могу потратить в этом месяце?"),
    tx("What do I spend the most on?", "На что я трачу больше всего?"),
    tx("How much have I earned so far?", "Сколько я уже заработал?"),
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title={capitalized(monthLabel(summary?.month_start ?? today, locale))}
        text={summary && tx(`Days left in the month, including today: ${summary.days_left_in_month}`, `До конца месяца, считая сегодня: ${summary.days_left_in_month} дн.`)}
      >
        <RefreshButton onClick={load} />
      </PageHeader>
      <Invitations onChange={load} />
      {down ? <ErrorNote text={errorText(failed.summary, locale)} onRetry={load} /> : (
        <>
          {part(["summary"], summary && <Month summary={summary} step={step} />, true)}
          {part(["wages"], wages && <EarlyAccess wages={wages} latest={requests?.[0]} />)}
          <div className="grid items-start gap-5 lg:grid-cols-2">
            <section className={panel}>
              <Heading title={tx("Bills", "Счета")} link={tx("All bills", "Все счета")} href="/dashboard/finance#plans" />
              {part(["bills"], bills && <UpcomingBills bills={bills} summary={summary} today={today} />)}
            </section>
            <section className={panel}>
              <Heading title={tx("Goals and budgets", "Цели и бюджеты")} link={tx("All plans", "Все планы")} href="/dashboard/finance#plans" />
              {part(["goals", "budgets"], goals && budgets && <Plans goals={goals} budgets={budgets} />)}
            </section>
          </div>
          {/* Before the first record the message above says it all. */}
          {!(summary?.transaction_count === 0 && !transactions?.length) && <section className={panel}>
            <Heading title={tx("Recent transactions", "Последние операции")} link={tx("All transactions", "Все операции")} href="/dashboard/finance" />
            {part(["transactions"], transactions && <RecentTransactions items={transactions} />)}
          </section>}
          {summary && summary.transaction_count > 0 && <section aria-labelledby="ask-arqau" className="pt-1">
            <h2 id="ask-arqau" className="text-label font-semibold text-ink-soft">{tx("Ask ARQAU about your money", "Спросите ARQAU о своих деньгах")}</h2>
            <div className="mt-2 flex flex-wrap gap-2">
              {questions.map((question) => <Link key={question} href={`/dashboard/ai?q=${encodeURIComponent(question)}`} className={smallButton}>{question}</Link>)}
            </div>
          </section>}
        </>
      )}
    </div>
  );
}
