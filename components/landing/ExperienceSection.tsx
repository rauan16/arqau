"use client";

import { useText } from "@/lib/language-context";
import { Badge, Title } from "./parts";
import WhatIfSection from "./WhatIfSection";

/** 04.png: four cards of the product in one row. Here they work: the price in the first one moves the second. */
export default function ExperienceSection() {
  const tx = useText();
  return (
    <section id="experience" className="land-section bg-canvas">
      <div className="land-wrap">
        <Badge>{tx("Experience ARQAU", "Попробуйте ARQAU")}</Badge>
        <Title first={tx("Check it", "Проверьте покупку")} second={tx("before you buy it", "до\u00a0того, как заплатить")} />
        <p className="land-lead mt-4 !max-w-[64ch]">{tx(
          "Name a price and see what it would take from. Or ask a question in your own words. The decision stays with you.",
          "Назовите цену и посмотрите, откуда придётся взять деньги. Или задайте вопрос своими словами. Решаете вы сами.",
        )}</p>
        <WhatIfSection />
        <p className="land-note mt-6 max-w-[96ch]">{tx(
          "A working model with a sample employee's month, nothing is saved. The answers here are counted by ARQAU without AI. In the application an AI model explains the same figures in words, and ARQAU says so when the model is unavailable.",
          "Рабочая модель с месяцем вымышленного сотрудника, ничего не сохраняется. Ответы здесь рассчитаны ARQAU без ИИ. В приложении те же цифры словами объясняет модель ИИ, а если она недоступна, ARQAU об этом сообщает.",
        )}</p>
      </div>
    </section>
  );
}
