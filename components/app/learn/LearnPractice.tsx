"use client";

import { useEffect, useRef, useState } from "react";
import { useText } from "@/lib/language-context";
import { type Idea, type Situation, SITUATIONS } from "@/lib/learn";
import { newSituation } from "@/lib/learnMore";
import KeepLanguageLink from "../KeepLanguageLink";
import { PageHeader } from "../ui";
import Results from "./Results";
import Task, { type First } from "./Task";

/** Situations where the person answers first. Runs in the browser only: nothing is sent or saved. */
export default function LearnPractice({ next }: { next: string }) {
  const tx = useText();
  const [situations, setSituations] = useState<Situation[]>(SITUATIONS);
  const [step, setStep] = useState(0);
  const [firsts, setFirsts] = useState<First[]>([]);
  const [started, setStarted] = useState(false);
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => { if (started) top.current?.focus(); }, [step, started, situations.length]);

  const go = (to: number) => { setStarted(true); setStep(to); };
  function more(focus: Idea[]) {
    setSituations((all) => [...all, newSituation(focus, Math.floor(Math.random() * 2 ** 31))]);
    setStarted(true);
  }
  const situation = situations[step];
  return (
    <div className="space-y-6">
      <PageHeader
        title={tx("Work it out first", "Сначала посчитайте сами")}
        text={tx(
          "How much of this money is really free? You answer before ARQAU does. If something is off, it shows how your number may have come out, and you find the reason yourself.",
          "Сколько из этих денег действительно свободно? Сначала отвечаете вы, а не ARQAU. Если что-то не сойдётся, он покажет, как могло получиться ваше число, а причину вы найдёте сами.",
        )}
      />
      <div ref={top} tabIndex={-1} className="scroll-mt-20 outline-none">
        {situation
          ? <Task key={situation.id} situation={situation} number={step + 1} total={situations.length} onFirst={(first) => setFirsts((all) => [...all, first])} onNext={() => go(step + 1)} />
          : <Results situations={situations} firsts={firsts} next={next} onMore={more} onRestart={() => { setSituations(SITUATIONS); setFirsts([]); go(0); }} />}
      </div>
      <p className="text-caption text-ink-soft">
        {tx("The people and figures are made up. Your answers stay on this page: they are not sent or saved.", "Люди и цифры вымышлены. Ваши ответы остаются на этой странице: они не отправляются и не сохраняются.")}{" "}
        <KeepLanguageLink href="/learn/teachers" className="font-semibold text-orange-dark underline">{tx("Use it with a class", "Провести с классом")}</KeepLanguageLink>
      </p>
    </div>
  );
}
