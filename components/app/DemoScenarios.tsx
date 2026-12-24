"use client";

import Link from "next/link";
import { useState } from "react";
import { buildDemoFinancialContext } from "@/lib/demoFinancialContext";
import { formatDemoAmount, useDemoState } from "@/lib/demoStore";
import { useLocale, useText } from "@/lib/language-context";
import { PageHeader, panel, smallButton, Stat } from "./ui";

/** A purchase against the demo's income, spending, bills and reserve target. */
export function DemoPurchaseCard() {
  const tx = useText();
  const locale = useLocale();
  const context = buildDemoFinancialContext(useDemoState(), locale);
  const [amount, setAmount] = useState(10_000);
  const fmt = (value: number) => formatDemoAmount(value, locale);
  // The same figure the demo assistant uses: income − spending − unpaid bills.
  const free = context.netAmount - context.upcomingBillsUnpaidTotal;
  const left = free - amount;
  const verdict =
    left < 0
      ? { tone: "text-red-700", text: tx("Not enough: upcoming bills would not be covered.", "Не хватит: ближайшие счета останутся без покрытия.") }
      : left < context.reserveTarget
        ? { tone: "text-orange-dark", text: tx(`Bills are covered, but the reserve would be ${fmt(context.reserveTarget - left)} below target.`, `Счета покрыты, но до цели по резерву не хватит ${fmt(context.reserveTarget - left)}.`) }
        : { tone: "text-green-700", text: tx("It fits. Bills and reserve are covered.", "Укладывается: счета и резерв покрыты.") };
  const rows: [string, string][] = [
    [tx("Left after spending", "Остаток после расходов"), fmt(context.netAmount)],
    [tx("Upcoming bills", "Ближайшие счета"), `−${fmt(context.upcomingBillsUnpaidTotal)}`],
    [tx("This purchase", "Эта покупка"), `−${fmt(amount)}`],
  ];
  return (
    <section className={panel}>
      <h2 className="text-[17px] font-extrabold">{tx("What if I buy something?", "Что, если я что-то куплю?")}</h2>
      <label className="mt-4 block text-[13px] font-semibold text-ink-soft">
        <span className="flex items-baseline justify-between">
          {tx("Price", "Цена")} <b className="text-[24px] text-ink numbers">{fmt(amount)}</b>
        </span>
        <input type="range" min={1000} max={100_000} step={1000} value={amount} onChange={(e) => setAmount(Number(e.target.value))} className="mt-3 w-full accent-orange" />
      </label>
      <dl className="mt-3 divide-y divide-ink/[0.07] text-[14px]">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-3 py-2"><dt className="text-ink-soft">{label}</dt><dd className="numbers">{value}</dd></div>
        ))}
        <div className="flex justify-between gap-3 py-2 font-extrabold"><dt>{tx("Would be left", "Останется")}</dt><dd className="numbers">{fmt(left)}</dd></div>
      </dl>
      <p className={`mt-2 text-[14px] font-bold leading-relaxed ${verdict.tone}`} aria-live="polite">{verdict.text}</p>
    </section>
  );
}

export function DemoWhatIfPage() {
  const tx = useText();
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title={tx("What if?", "Что, если?")} text={tx("Move the slider to see how a purchase changes the sample budget. Nothing is saved.", "Двигайте ползунок и смотрите, как покупка меняет бюджет из примера. Ничего не сохраняется.")} />
      <DemoPurchaseCard />
      <Link href="/demo/ai" className={smallButton}>{tx("Ask the assistant about it", "Спросить ассистента")}</Link>
    </div>
  );
}

export function DemoGetMoneyPage() {
  const tx = useText();
  const locale = useLocale();
  const state = useDemoState();
  const steps = [
    tx("Your employer turns on early access and sets the limits.", "Работодатель включает досрочный доступ и задаёт лимиты."),
    tx("You see how much you have earned and how much of it you can request.", "Вы видите, сколько заработали и какую часть можно запросить."),
    tx("You send a request and the employer approves or rejects it.", "Вы отправляете запрос, работодатель одобряет или отклоняет его."),
    tx("The employer pays you, and your next payday is reduced by that amount.", "Работодатель выплачивает деньги, а следующая зарплата уменьшается на эту сумму."),
  ];
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title={tx("Get wages early", "Зарплата раньше срока")} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Stat label={tx("Earned this period", "Заработано за период")} value={formatDemoAmount(state.earned, locale)} />
        <Stat label={tx("Available for early access", "Доступно досрочно")} value={formatDemoAmount(state.available, locale)} note={tx("The sample employer has not turned it on", "Работодатель из примера его не включил")} />
      </div>
      <section className={panel}>
        <h2 className="text-[18px] font-extrabold">{tx("How it works with a real employer", "Как это работает с настоящим работодателем")}</h2>
        <ol className="mt-4 list-decimal space-y-2 pl-5 text-[14px] leading-relaxed">{steps.map((step) => <li key={step}>{step}</li>)}</ol>
        <p className="mt-4 text-[13px] text-ink-soft">{tx("ARQAU calculates and records requests. It does not transfer money.", "ARQAU рассчитывает и учитывает запросы, но не переводит деньги.")}</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link href="/signup" className="btn-primary">{tx("Create account", "Создать аккаунт")}</Link>
          <Link href="/signup?next=/business/register" className="btn-secondary">{tx("I am an employer", "Я работодатель")}</Link>
        </div>
      </section>
    </div>
  );
}
