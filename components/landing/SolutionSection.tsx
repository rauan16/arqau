"use client";

import { ArrowRight } from "lucide-react";
import { useLocale, useText } from "@/lib/language-context";
import { formatMinorAsTenge } from "@/lib/money";
import { SAMPLE_WAGES as W } from "@/lib/sampleMonth";
import { Badge, Title } from "./parts";
import SafeToSpendSteps from "./SafeToSpendSteps";

export default function SolutionSection() {
  const tx = useText();
  const locale = useLocale();
  const fmt = (minor: number) => formatMinorAsTenge(minor, locale).replaceAll(" ", "\u00a0");
  return (
    <section id="solution" className="land-section land-dark land-glow">
      <div className="land-wrap grid items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.06fr)] lg:gap-20">
        <div>
          <Badge>{tx("Our solution", "Наше решение")}</Badge>
          <Title className="lg:!text-[clamp(40px,3.7vw,58px)]" first={tx("More than early pay. Know what is", "Больше, чем ранний доступ. Сумма, которую")} second={tx("safe to spend.", "можно потратить.")} />
          <p className="land-lead mt-6">{tx(
            "Not everything left this month is free. ARQAU sets aside bills, budgets, a savings goal and a reserve, and shows one amount.",
            "Не всё, что осталось в этом месяце, свободно. ARQAU откладывает деньги на счета, бюджеты, цель и резерв и показывает одну сумму.",
          )}</p>
          <p className="land-lead mt-4">{tx(
            `If it is not enough, part of the wages already earned can be requested. Take ${fmt(W.request)} now, and the next payday is ${fmt(W.request)} smaller.`,
            `Если её мало, можно запросить часть уже заработанного. Возьмёте ${fmt(W.request)} сейчас, и следующая зарплата будет меньше на ${fmt(W.request)}.`,
          )}</p>
          <a href="#experience" className="btn-primary mt-8">{tx("Try it on a purchase", "Проверить на покупке")} <ArrowRight size={20} strokeWidth={1.75} aria-hidden="true" /></a>
        </div>
        <div>
          <SafeToSpendSteps />
          <p className="land-note mt-4">{tx("Sample employee, the same as in the demo.", "Вымышленный сотрудник, тот же, что и в демо.")}</p>
        </div>
      </div>
    </section>
  );
}
