"use client";

import { useState } from "react";
import { Link2, Printer } from "lucide-react";
import { useText } from "@/lib/language-context";
import { freeAmount, patterns, PLANS, readClass, type Situation, SITUATIONS } from "@/lib/learn";
import { parseTenge } from "@/lib/money";
import KeepLanguageLink from "../KeepLanguageLink";
import { FILL } from "../tones";
import { field, labelText, PageHeader, panel, smallButton, smallPrimary } from "../ui";
import ClassResults from "./ClassResults";
import { TONES, useAmount, useHints, useIdeas } from "./ideas";

/** Twelve invented answers per situation, to show what the summary looks like. */
const EXAMPLES: Record<string, number[]> = {
  waiter: [182_000, 94_500, 34_500, 182_000, 94_500, 119_500, 34_500, 94_500, 57_000, 182_000, 70_000, 34_500],
  shop: [185_000, 30_000, 149_000, 70_000, 185_000, 30_000, 70_000, 225_000, 45_000, 30_000, 100_000, 70_000],
  student: [50_500, 96_000, 21_500, 39_500, 46_500, 21_500, 14_500, 39_500, 50_500, 21_500, 96_000, 60_000],
};

/** For a teacher: a lesson with the course and its codes, and a paper exercise for a class without devices. */
export default function TeacherSheet() {
  const tx = useText();
  const fmt = useAmount();
  const ideas = useIdeas();
  const [chosen, setChosen] = useState(0);
  const [typed, setTyped] = useState("");
  const [copied, setCopied] = useState(false);
  const situation = SITUATIONS[chosen];
  const lines = typed.split(/[\n;]+/).map((line) => line.trim()).filter(Boolean);
  const answers = lines.map((line) => (/^0+$/.test(line) ? 0 : parseTenge(line))).filter((amount) => amount !== null);
  const result = readClass(situation, answers);
  const steps = [
    tx("Read the situation aloud or show it on the screen.", "Прочитайте ситуацию вслух или покажите на экране."),
    tx("Everyone writes one number on paper, without a name.", "Каждый пишет на листке одно число, без имени."),
    tx("Type the numbers below. You see which ideas were missed, not who missed them.", "Введите числа ниже. Вы увидите, какие идеи упущены, а не кто их упустил."),
    tx("Start the discussion with the question for the most common one.", "Начните обсуждение с вопроса к самой частой."),
  ];

  const lesson: [string, string][] = [
    [tx("Before", "До урока"), tx("Send the link to the course. Learners need a phone and about 15 minutes, no account.", "Отправьте ссылку на курс. Ученикам нужен телефон и примерно 15 минут, аккаунт не нужен.")],
    [tx("Alone", "Самостоятельно"), tx("A check without hints, seven stories, a check again. Everyone gets a code.", "Проверка без подсказок, семь историй, снова проверка. Каждый получает код.")],
    [tx("Together", "Вместе"), tx("Collect the codes in a chat, paste them below, and talk about the idea that is still missed most.", "Соберите коды в чате, вставьте их ниже и обсудите идею, которую упускают чаще всего.")],
  ];

  return (
    <div className="space-y-6">
      <PageHeader title={tx("One lesson with a class", "Один урок с классом")} text={tx("See what a class understood about money before and after, without collecting a single name.", "Узнайте, что класс понимал о деньгах до и после, не собирая ни одного имени.")} />
      <ol className="grid gap-x-8 gap-y-4 text-body sm:grid-cols-3 print:hidden">
        {lesson.map(([name, text]) => <li key={name} className="border-t-2 border-orange pt-3"><b className="block text-lead">{name}</b>{text}</li>)}
      </ol>
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <button type="button" className={smallPrimary} onClick={async () => { try { await navigator.clipboard.writeText(`${window.location.origin}/learn/course`); setCopied(true); } catch { setCopied(false); } }}><Link2 size={16} /> {copied ? tx("Copied", "Скопировано") : tx("Copy the link for the class", "Скопировать ссылку для класса")}</button>
        <KeepLanguageLink href="/learn/course" className={smallButton}>{tx("Try the course first", "Сначала пройти самому")}</KeepLanguageLink>
      </div>
      <div className="print:hidden"><ClassResults /></div>

      <div className="pt-6">
        <PageHeader title={tx("No devices? Five minutes on paper", "Нет устройств? Пять минут на бумаге")} text={tx("One number from each student shows what the class has not understood yet.", "Одно число от каждого ученика показывает, что класс ещё не понял.")}>
          <button type="button" onClick={() => window.print()} className={`${smallButton} print:hidden`}><Printer size={16} /> {tx("Print", "Распечатать")}</button>
        </PageHeader>
      </div>
      <ol className="grid gap-x-8 gap-y-2 text-body sm:grid-cols-2">
        {steps.map((step, index) => <li key={index} className="flex gap-3"><b className="text-orange-dark numbers">{index + 1}</b>{step}</li>)}
      </ol>

      <section className={panel} aria-labelledby="class-situation">
        <div role="group" aria-label={tx("Situation", "Ситуация")} className="ui-segments print:hidden">
          {SITUATIONS.map(({ id }, index) => <button key={id} type="button" aria-pressed={index === chosen} onClick={() => { setChosen(index); setTyped(""); }}>{tx("Situation", "Ситуация")} {index + 1}</button>)}
        </div>
        <h2 id="class-situation" className="mt-5 text-title font-bold print:mt-0">{tx(...situation.title)}</h2>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-lead numbers">
          {[situation.start, ...situation.facts].map((fact, index) => <li key={index}>{tx(...fact.text(fmt(fact.amount)))}</li>)}
        </ul>
        <p className="mt-3 text-lead font-semibold">{tx("How much can be spent freely, without touching anything that is needed?", "Сколько можно свободно потратить, не трогая того, что понадобится?")}</p>
      </section>

      <section className={`${panel} print:hidden`} aria-labelledby="class-answers">
        <h2 id="class-answers" className="text-title font-bold">{tx("What did the class answer?", "Что ответил класс?")}</h2>
        <div className="mt-4 grid gap-6 md:grid-cols-[200px_1fr]">
          <div>
            <label className={labelText}>{tx("One number per line", "По одному числу в строке")}
              <textarea className={`${field} numbers`} rows={9} value={typed} onChange={(event) => setTyped(event.target.value)} />
            </label>
            <button type="button" onClick={() => setTyped(EXAMPLES[situation.id].join("\n"))} className={`${smallButton} mt-3 w-full justify-center`}>{tx("Fill in a made-up class", "Подставить вымышленный класс")}</button>
          </div>
          <div aria-live="polite">
            {result.total === 0
              ? <p className="rounded-control bg-cream p-4 text-body text-ink-soft">{tx("The ideas behind the answers appear here. The numbers stay in this browser.", "Здесь появятся идеи, которые стоят за ответами. Числа остаются в этом браузере.")}</p>
              : (
                <>
                  <p className="text-body"><b className="numbers">{tx(`${result.right} of ${result.total}`, `${result.right} из ${result.total}`)}</b> {tx("found the free amount.", "нашли свободную сумму.")}{result.unclear > 0 && ` ${tx(`Not recognised: ${result.unclear}.`, `Не распознано: ${result.unclear}.`)}`}{lines.length > answers.length && ` ${tx(`Not a number: ${lines.length - answers.length}.`, `Не число: ${lines.length - answers.length}.`)}`}</p>
                  <ul className="mt-4 space-y-3">
                    {result.ideas.filter(({ count }) => count > 0).map(({ idea, count }) => (
                      <li key={idea} className="text-body">
                        <span className="flex justify-between gap-3"><span>{ideas[idea].name}</span><b className="whitespace-nowrap numbers">{tx(`${count} of ${result.total}`, `${count} из ${result.total}`)}</b></span>
                        <span aria-hidden="true" className="mt-1 block h-2.5 rounded-full bg-cream-soft"><span className={`block h-full rounded-full ${FILL[TONES[idea]]}`} style={{ width: `${(count / result.total) * 100}%` }} /></span>
                      </li>
                    ))}
                  </ul>
                  {result.ideas[0].count > 0 && <p className="mt-5 rounded-control border border-warning-line bg-warning-soft p-4 text-body"><b>{tx("Ask the class:", "Спросите класс:")}</b> {ideas[result.ideas[0].idea].hint}</p>}
                </>
              )}
          </div>
        </div>
      </section>

      <AnswerKey situation={situation} />
      <p className="text-label text-ink-soft">
        {tx("A number shows how an answer may have come out. It does not prove what a student was thinking, so ask.", "Число показывает, как мог получиться ответ, но не доказывает, о чём думал ученик. Поэтому спрашивайте.")}
      </p>
    </div>
  );
}

/** The answers worth knowing by heart: one idea missed, or all the plans at once. */
function AnswerKey({ situation }: { situation: Situation }) {
  const tx = useText();
  const fmt = useAmount();
  const plans = situation.facts.filter(({ idea }) => PLANS.some((plan) => plan === idea)).length;
  const rows = patterns(situation).filter(({ missed }) => missed.length === 1 || (missed.length === plans && missed.every(({ idea }) => PLANS.some((plan) => plan === idea)))).sort((a, b) => b.answer - a.answer);
  return (
    <section className={panel} aria-labelledby="key">
      <h2 id="key" className="text-title font-bold">{tx("What common answers may mean", "Что могут значить частые ответы")}</h2>
      <p className="mt-1 text-body">{tx("Free to spend:", "Свободно:")} <b className="numbers">{fmt(freeAmount(situation))}</b></p>
      <dl className="mt-3 divide-y divide-border border-t border-border text-body">
        {rows.map(({ answer, missed }) => <KeyRow key={answer} situation={situation} answer={fmt(answer)} missed={missed.map(({ idea }) => idea)} />)}
      </dl>
    </section>
  );
}

function KeyRow({ situation, answer, missed }: { situation: Situation; answer: string; missed: Parameters<typeof useHints>[1] }) {
  const [{ name, hint }] = useHints(situation, missed);
  return (
    <div className="grid gap-x-5 py-2.5 sm:grid-cols-[110px_1fr]">
      <dt className="font-bold numbers">{answer}</dt>
      <dd><b>{name}.</b> {hint}</dd>
    </div>
  );
}
