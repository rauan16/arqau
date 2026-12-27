"use client";

import { useState } from "react";
import { Info, SlidersHorizontal } from "lucide-react";
import { usePurchaseVerdict } from "@/components/app/PurchaseScenario";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import { checkPurchase, type Month } from "@/lib/sampleMonth";
import { Range } from "./parts";

const PRICES = [1_500_000, 5_000_000, 15_000_000];

/** A price against the month set above, judged by the rule and in the words of the product. */
export default function WhatIfSection({ month }: { month: Month }) {
  const tx = useText();
  const locale = useLocale();
  const [price, setPrice] = useState(5_000_000);
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale).replaceAll(" ", "\u00a0");
  const result = checkPurchase(month, price);
  const { verdict } = usePurchaseVerdict(result);
  return (
    <article id="what-if" className="scroll-mt-24 flex flex-col rounded-[24px] border border-white/15 bg-white/[0.07] p-6 sm:p-7">
      <div className="flex items-center justify-between gap-3"><h3 className="text-[22px] font-semibold tracking-[-0.02em]">{tx("What if I buy it?", "Что если купить?")}</h3><SlidersHorizontal size={20} aria-hidden="true" className="text-[#ff6c26]" /></div>
      <div className="mt-5"><Range label={tx("Price of the purchase", "Цена покупки")} value={price} max={20_000_000} text={fmt(price)} onChange={setPrice} big /></div>
      <div role="group" aria-label={tx("Example prices", "Примеры цен")} className="mt-2 grid grid-cols-3 gap-2">
        {PRICES.map((item) => (
          <button key={item} type="button" aria-pressed={item === price} onClick={() => setPrice(item)} className="min-h-11 cursor-pointer rounded-[10px] bg-white/10 text-[15px] font-medium transition-colors numbers hover:bg-white/20 focus-visible:!outline-white aria-pressed:bg-white aria-pressed:text-ink">{fmt(item)}</button>
        ))}
      </div>
      <p aria-live="polite" className="mt-4 flex min-h-[104px] flex-1 gap-3 rounded-[14px] bg-[#0e0c0a]/60 p-4 text-[16px] font-medium leading-[1.45] numbers">
        <Info size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-[#ff6c26]" /><span>{verdict}</span>
      </p>
      <p className="land-note mt-4 numbers">{tx(`Safe to spend after it: ${fmt(result.safe_to_spend_after_minor ?? 0)}`, `Можно потратить после покупки: ${fmt(result.safe_to_spend_after_minor ?? 0)}`)}</p>
    </article>
  );
}
