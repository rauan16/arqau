"use client";

import { Check, Clock, Minus, X } from "lucide-react";
import { useText } from "@/lib/language-context";
import type { Line } from "@/lib/course";
import { useAmount } from "./ideas";

/** What happens next if the answer is spent today: day after day, until something can no longer be paid. */
export default function MonthPlay({ lines, spend, className = "" }: { lines: Line[]; spend?: string; className?: string }) {
  const tx = useText();
  const fmt = useAmount();
  const failed = lines.filter(({ ok }) => !ok);
  const left = lines.at(-1)!.left;
  const declined = failed.some(({ kind }) => kind === "spend");
  return (
    <div className={className}>
      <ol>
        {lines.map(({ kind, fact, amount, left: rest, ok }, index) => {
          const Icon = kind === "wait" ? Clock : kind === "gone" || kind === "spend" ? (ok ? Minus : X) : ok ? Check : X;
          const story = fact?.story;
          return (
            <li key={index} className="month-line relative grid grid-cols-[28px_1fr_auto] gap-x-3 pb-3.5 last:pb-0" style={{ "--order": index } as React.CSSProperties}>
              {index < lines.length - 1 && <span aria-hidden="true" className="absolute bottom-0 left-[13px] top-7 w-0.5 bg-border" />}
              <span aria-hidden="true" className={`relative grid h-7 w-7 place-items-center rounded-full ${!ok ? "bg-danger text-white" : kind === "pay" ? "bg-success text-white" : "border border-field-border bg-canvas text-ink"}`}><Icon size={15} strokeWidth={2.6} /></span>
              <p className="min-w-0 text-body">
                <span className="block text-caption text-ink-soft">{kind === "spend" ? tx("Now", "Сейчас") : tx(...(story?.when ?? ["", ""]))}</span>
                <span className="font-semibold">{kind === "spend" ? (spend ?? tx("You spend it", "Ты тратишь эти деньги")) : tx(...(story?.what ?? ["", ""]))}</span>
                {!ok && <span className="block font-semibold text-danger">{kind === "spend" ? tx("Payment declined: the card has less", "Оплата не прошла: на карте меньше") : tx("Not enough money", "Денег не хватило")}</span>}
                {kind === "wait" && story?.after && <span className="block text-ink-soft">{tx(...story.after)}</span>}
              </p>
              <p className="whitespace-nowrap text-right text-body numbers">
                {kind === "wait" ? <span className="text-ink-soft">{tx("not here", "не пришли")}</span> : <><span className={ok ? "" : "text-danger"}>−{fmt(amount)}</span><span className="block text-caption text-ink-soft">{tx("left", "осталось")} {fmt(rest)}</span></>}
              </p>
            </li>
          );
        })}
      </ol>
      <p className="month-line mt-4 text-body font-bold" style={{ "--order": lines.length } as React.CSSProperties}>
        {declined
          ? tx("You cannot spend money that is not on the card.", "Нельзя потратить деньги, которых нет на карте.")
          : failed.length
            ? tx(`The month broke: ${failed.length === 1 ? "one payment was" : `${failed.length} payments were`} left without money.`, `Месяц не сложился: без денег ${failed.length === 1 ? "остался один платёж" : `остались платежи (${failed.length})`}.`)
            : left > 0
              ? tx("Everything is paid, and some money is left over. It was free too.", "Всё оплачено, и часть денег осталась. Они тоже были свободны.")
              : tx("Everything is paid. Not a tenge was borrowed from later.", "Всё оплачено. Ни одного тенге не взято из будущего.")}
      </p>
    </div>
  );
}
