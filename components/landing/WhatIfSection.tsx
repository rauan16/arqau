"use client";

import { useState } from "react";
import { ArrowRight, ChartPie, ChevronDown, Info, MessageCircleQuestion, ReceiptText, SlidersHorizontal, Target, WalletCards } from "lucide-react";
import { usePurchaseVerdict } from "@/components/app/PurchaseScenario";
import KeepLanguageLink from "@/components/app/KeepLanguageLink";
import BrandLogo from "@/components/ui/BrandLogo";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import { checkSamplePurchase, SAMPLE_BILLS, SAMPLE_CATEGORIES, SAMPLE_GOAL, SAMPLE_LEFT, SAMPLE_MONTH, SAMPLE_SAFE_TO_SPEND, SAMPLE_WAGES as W } from "@/lib/sampleMonth";

const MIN = 100_000;
const MAX = 20_000_000;
const PRICES = [1_500_000, SAMPLE_SAFE_TO_SPEND, 5_000_000, 15_000_000];
const AXIS = [12_000_000, 9_000_000, 6_000_000, 3_000_000, 0];

const card = "land-card flex flex-col";
const quiet = "rounded-[12px] bg-cream-soft px-4 py-3";

export default function WhatIfSection() {
  const tx = useText();
  const locale = useLocale();
  const [price, setPrice] = useState(5_000_000);
  const [asked, setAsked] = useState(0);
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale).replaceAll(" ", "\u00a0");
  const short = (minor: number) => (minor / 100).toLocaleString(locale === "ru" ? "ru-RU" : "en-US");
  const percent = ((price - MIN) / (MAX - MIN)) * 100;

  const result = checkSamplePurchase(price);
  const { verdict } = usePurchaseVerdict(result); // the same sentence as in the product

  const spent = SAMPLE_MONTH.expenses;
  const [top] = SAMPLE_CATEGORIES;
  const [first, second] = SAMPLE_BILLS;
  const months = Math.ceil((SAMPLE_GOAL.target - SAMPLE_GOAL.saved) / SAMPLE_GOAL.monthly);
  const questions = [
    { Icon: WalletCards, q: tx("How much can I get before payday?", "Сколько я могу получить до зарплаты?"), a: tx(`Up to ${fmt(W.available)}: half of the ${fmt(W.earned)} earned so far. The employer decides and pays.`, `До ${fmt(W.available)}: половину из заработанных ${fmt(W.earned)}. Решает и платит работодатель.`) },
    { Icon: ReceiptText, q: tx("Which bills should I pay first?", "Какие счета оплатить первыми?"), a: tx(`${first.name.en}, ${fmt(first.amount)}, due in ${first.days} days. Then ${second.name.en.toLowerCase()}, ${fmt(second.amount)}, in ${second.days} days.`, `${first.name.ru}, ${fmt(first.amount)}, срок через ${first.days} дня. Затем ${second.name.ru.toLowerCase()}, ${fmt(second.amount)}, через ${second.days} дней.`) },
    { Icon: ChartPie, q: tx("What do I spend the most on?", "На что я трачу больше всего?"), a: tx(`${top.name.en}: ${fmt(top.amount)} of ${fmt(spent)} spent this month.`, `${top.name.ru}: ${fmt(top.amount)} из ${fmt(spent)}, потраченных в этом месяце.`) },
    { Icon: Target, q: tx("Am I on track with my savings goal?", "Успеваю ли я накопить на цель?"), a: tx(`${fmt(SAMPLE_GOAL.saved)} of ${fmt(SAMPLE_GOAL.target)} is saved. At ${fmt(SAMPLE_GOAL.monthly)} a month it takes ${months} more months.`, `Накоплено ${fmt(SAMPLE_GOAL.saved)} из ${fmt(SAMPLE_GOAL.target)}. По ${fmt(SAMPLE_GOAL.monthly)} в месяц нужно ещё ${months} месяцев.`) },
  ];

  return (
    <div id="what-if" className="mt-10 grid scroll-mt-20 gap-4 md:grid-cols-2 xl:grid-cols-[1.12fr_1fr_1fr_1.12fr]">
      <article className={card}>
        <div className="flex items-center justify-between gap-3"><h3 className="land-h3">{tx("What if", "Что если")}</h3><SlidersHorizontal size={20} aria-hidden="true" className="text-orange" /></div>
        <div className={`${quiet} mt-5`}>
          <label htmlFor="what-if-price" className="land-note">{tx("Price of the purchase", "Цена покупки")}</label>
          <output htmlFor="what-if-price" className="mt-1 block whitespace-nowrap text-[32px] font-semibold leading-tight tracking-[-0.035em] numbers">{fmt(price)}</output>
          <input
            id="what-if-price" type="range" min={MIN} max={MAX} step={50_000} value={price} aria-valuetext={fmt(price)}
            onChange={(event) => setPrice(Number(event.target.value))} className="slider-orange !h-11 !rounded-none"
            style={{ background: `linear-gradient(to right, var(--orange) ${percent}%, #ddd5cb ${percent}%) center / 100% 6px no-repeat` }}
          />
        </div>
        <div role="group" aria-label={tx("Example prices", "Примеры цен")} className="mt-3 grid grid-cols-4 gap-2">
          {PRICES.map((item) => (
            <button key={item} type="button" aria-pressed={item === price} onClick={() => setPrice(item)} className="min-h-11 cursor-pointer rounded-[10px] bg-cream-soft text-[14px] font-medium transition-colors numbers hover:bg-[#e9e2d9] aria-pressed:bg-orange aria-pressed:text-white">{short(item)}</button>
          ))}
        </div>
        <p aria-live="polite" className="mt-3 flex min-h-[136px] flex-1 gap-3 rounded-[12px] bg-cream-orange px-4 py-3 text-[15px] font-medium leading-[1.45] numbers">
          <Info size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-orange-dark" /><span>{verdict}</span>
        </p>
        <KeepLanguageLink href="/demo" className="btn-primary btn-small mt-3 w-full !rounded-[12px]">{tx("Try it in the demo", "Попробовать в демо")} <ArrowRight size={18} strokeWidth={1.75} aria-hidden="true" /></KeepLanguageLink>
      </article>

      <article className={card}>
        <div className="-ml-3 -mt-3 flex items-center"><BrandLogo size={48} className="mix-blend-multiply" /><span className="text-[18px] font-bold tracking-[-0.01em]">ARQAU</span></div>
        <h3 className="land-h3 mt-1">{tx("The month after it", "Месяц после покупки")}</h3>
        <p className="land-note">{tx("Sample employee", "Сотрудник из примера")}</p>
        <dl className="mt-5 flex flex-1 flex-col gap-3 numbers">
          {([[tx("Income this month", "Доходы за месяц"), SAMPLE_MONTH.income], [tx("Left this month", "Остаток месяца"), Math.max(0, SAMPLE_LEFT - price)]] as const).map(([label, value]) => (
            <div key={label} className={quiet}><dt className="land-note">{label}</dt><dd className="text-[24px] font-semibold leading-snug tracking-[-0.03em]">{fmt(value)}</dd></div>
          ))}
          <div className="flex flex-1 flex-col justify-center rounded-[12px] bg-[#fce5d5] px-4 py-3">
            <dt className="text-[14px] leading-[1.55]">{tx("Safe to spend", "Можно потратить")}</dt>
            <dd className="text-[28px] font-semibold leading-snug tracking-[-0.03em]">{fmt(result.safe_to_spend_after_minor ?? 0)}</dd>
            <dd className="land-note !text-ink">{tx(`${fmt(SAMPLE_SAFE_TO_SPEND)} before it`, `До покупки ${fmt(SAMPLE_SAFE_TO_SPEND)}`)}</dd>
          </div>
        </dl>
      </article>

      <article className={card}>
        <div className="flex items-center justify-between gap-3"><h3 className="land-h3">{tx("Analysis", "Анализ")}</h3><span className="land-note">{tx("This month", "Этот месяц")}</span></div>
        <div aria-hidden="true" className="mt-6 flex min-h-[208px] flex-1 gap-2 text-[12px] text-ink-soft numbers">
          <div className="flex flex-col justify-between pb-7 text-right leading-none">{AXIS.map((value) => <span key={value}>{value / 100_000}{value ? tx("K", " т.") : ""}</span>)}</div>
          <div className="relative flex-1">
            <div className="absolute inset-x-0 bottom-7 top-0 flex flex-col justify-between py-[5px]">{AXIS.map((value) => <span key={value} className="border-t border-border" />)}</div>
            <div className="absolute inset-0 flex justify-around gap-1">
              {SAMPLE_CATEGORIES.map(({ name, amount, Icon }, index) => (
                <div key={name.en} className="flex w-7 flex-col items-center">
                  <div className="flex w-full flex-1 items-end py-[5px]"><div className={`w-full rounded-t-[5px] ${index ? "bg-[#f7a981]" : "bg-orange"}`} style={{ height: `${(amount / AXIS[0]) * 100}%` }} /></div>
                  <span className="grid h-7 place-items-end"><Icon size={17} strokeWidth={1.75} /></span>
                </div>
              ))}
            </div>
          </div>
        </div>
        <ul className="sr-only">{SAMPLE_CATEGORIES.map(({ name, amount }) => <li key={name.en}>{name[locale]}: {fmt(amount)}</li>)}</ul>
        <div className="mt-5 flex flex-wrap items-end justify-between gap-2">
          <p><span className="land-note block">{tx("Total expenses", "Общие расходы")}</span><span className="text-[24px] font-semibold leading-tight tracking-[-0.03em] numbers">{fmt(spent)}</span></p>
          <p className="rounded-full bg-[#fce5d5] px-3 py-1.5 text-[14px] font-semibold text-orange-dark numbers">{top.name[locale]} {Math.round((top.amount / spent) * 100)}%</p>
        </div>
      </article>

      <article className={card}>
        <div className="flex items-center justify-between gap-3"><h3 className="land-h3">{tx("Ask ARQAU", "Спросите ARQAU")}</h3><MessageCircleQuestion size={20} aria-hidden="true" className="text-orange" /></div>
        <ul className="mt-5 flex flex-1 flex-col gap-2">
          {questions.map(({ Icon, q, a }, index) => {
            const open = asked === index;
            return (
              <li key={q} className="rounded-[12px] border border-border">
                <button type="button" aria-expanded={open} onClick={() => setAsked(open ? -1 : index)} className="flex min-h-16 w-full cursor-pointer items-center gap-3 px-3 py-2.5 text-left text-[15px] font-medium leading-[1.35]">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#fce5d5] text-orange"><Icon size={19} aria-hidden="true" /></span>
                  <span className="min-w-0 flex-1">{q}</span>
                  <ChevronDown size={18} aria-hidden="true" className={`shrink-0 text-ink-soft transition-transform ${open ? "rotate-180" : ""}`} />
                </button>
                {open && <p className="land-note px-4 pb-4 !text-[15px] numbers">{a}</p>}
              </li>
            );
          })}
        </ul>
      </article>
    </div>
  );
}
