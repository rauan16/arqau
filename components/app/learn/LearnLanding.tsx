"use client";

import { useState } from "react";
import { ArrowRight, RotateCcw } from "lucide-react";
import Reveal, { turn } from "@/components/landing/Reveal";
import { Title } from "@/components/landing/parts";
import { CHAPTERS, playMonth, type Stage } from "@/lib/course";
import { useText } from "@/lib/language-context";
import { freeAmount, type Idea, IDEAS, type Move, reconstruct } from "@/lib/learn";
import KeepLanguageLink from "../KeepLanguageLink";
import { FILL } from "../tones";
import { IdeaBars, MADE_UP } from "./ClassResults";
import { TONES, useAmount, useIdeas } from "./ideas";
import MonthPlay from "./MonthPlay";
import Phone, { WISH_ICONS } from "./Phone";
import Yurt from "./Yurt";

const [first] = CHAPTERS;

function StartLink({ className = "btn-primary" }: { className?: string }) {
  const tx = useText();
  return <KeepLanguageLink href="/learn/course" className={className}>{tx("Start the stories", "Начать истории")} <ArrowRight size={20} strokeWidth={1.75} aria-hidden="true" /></KeepLanguageLink>;
}

/** The course shows itself: the first story can be played on the first screen. */
export default function LearnLanding() {
  const tx = useText();
  return (
    <>
      <Hero />
      <Stories />
      <Thinking />
      <Classes />
      <Known />
      <section className="land-dark bg-near-black">
        <div className="land-wrap grid items-center gap-10 py-16 lg:grid-cols-[1.1fr_1fr] lg:py-20">
          <div>
            <Title first={tx("Put up your own", "Поставь свою")} second={tx("yurt.", "юрту.")} />
            <p className="land-lead mt-5">{tx("About 15 minutes, no account. You can stop and come back.", "Примерно 15 минут, без аккаунта. Можно прерваться и вернуться.")}</p>
            <div className="mt-8"><StartLink /></div>
          </div>
          <div className="rounded-[24px] bg-canvas p-5"><Yurt stages={upTo(3, "plain")} label={tx("Parts of the yurt earned", "Получено частей юрты")} className="w-full" /></div>
        </div>
      </section>
    </>
  );
}

const upTo = (count: number, stage: Stage) => Object.fromEntries(IDEAS.map((idea) => [idea, CHAPTERS.findIndex(({ teaches }) => teaches === idea) < count ? stage : "none"])) as Record<Idea, Stage>;

function Hero() {
  const tx = useText();
  const fmt = useAmount();
  const [choice, setChoice] = useState<"buy" | "wait" | null>(null);
  return (
    <section className="bg-cream">
      <div className="land-wrap grid items-center gap-x-12 gap-y-12 py-12 lg:grid-cols-[1.15fr_minmax(0,400px)] lg:py-16 xl:gap-x-20">
        <div>
          <h1 className="land-h1">
            <span className="block">{tx("The money is there.", "Деньги есть.")}</span>{" "}
            <span className="land-accent block">{tx("Is it free?", "А свободны ли они?")}</span>
          </h1>
          <p className="land-lead mt-6 max-w-[46ch]">{tx(
            "Seven stories about sneakers, friends and a first job. You decide, the month plays out, and you find out what your answer missed.",
            "Семь историй про кроссовки, друзей и первую работу. Ты решаешь, месяц идёт дальше, и становится видно, что ответ упустил.",
          )}</p>
          <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-4">
            <StartLink />
            <KeepLanguageLink href="/learn/teachers" className="land-link inline-flex min-h-11 items-center text-[17px]">{tx("I am a teacher", "Я учитель")}</KeepLanguageLink>
          </div>
          <p className="land-note mt-8">{tx("For ages 13 and up. Free, in English and Russian, without an account.", "С 13 лет. Бесплатно, на русском и английском, без аккаунта.")}</p>
        </div>

        <Phone situation={first} className="mx-auto w-full max-w-[400px]">
          <div className="mt-2 rounded-[20px] bg-canvas p-4" aria-live="polite">
            {choice === null && (
              <>
                <p className="text-body font-semibold">{tx("The sale ends at midnight. What do you do?", "Скидка до полуночи. Что сделаешь?")}</p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setChoice("buy")} className="min-h-11 rounded-full bg-orange text-body font-bold text-near-black transition-colors hover:bg-orange-2">{tx("Buy them", "Куплю")}</button>
                  <button type="button" onClick={() => setChoice("wait")} className="min-h-11 rounded-full border border-field-border text-body font-bold transition-colors hover:border-ink">{tx("Not yet", "Пока нет")}</button>
                </div>
              </>
            )}
            {choice === "buy" && <MonthPlay lines={playMonth(first, first.wish.price)} spend={tx(...first.wish.name)} />}
            {choice === "wait" && <p className="land-rise text-body">{tx(`${fmt(first.start.amount)} is on the card, but how much of it could you spend without a problem on Friday? That number is the whole course.`, `На карте ${fmt(first.start.amount)}. А сколько из них можно потратить так, чтобы в пятницу всё было хорошо? Об этом числе и весь курс.`)}</p>}
            {choice && (
              <div className="mt-4 flex items-center justify-between gap-3">
                <button type="button" onClick={() => setChoice(null)} className="inline-flex min-h-11 items-center gap-2 text-label font-semibold text-ink-soft hover:text-ink"><RotateCcw size={15} aria-hidden="true" /> {tx("Choose again", "Выбрать снова")}</button>
                <KeepLanguageLink href="/learn/course" className="land-link text-label">{tx("Find the number", "Найти это число")}</KeepLanguageLink>
              </div>
            )}
          </div>
        </Phone>
      </div>
    </section>
  );
}

/** Pointing at a story puts up the yurt as far as that story. */
function Stories() {
  const tx = useText();
  const ideas = useIdeas();
  const [count, setCount] = useState(CHAPTERS.length);
  return (
    <section className="land-section">
      <div className="land-wrap grid gap-x-16 gap-y-10 lg:grid-cols-[1fr_1.05fr]">
        <div className="lg:sticky lg:top-8 lg:self-start">
          <Title first={tx("Every idea is", "Каждая идея\u00a0—")} second={tx("a part of your yurt.", "часть твоей юрты.")} />
          <p className="land-lead mt-5">{tx("Find an idea yourself, and its part is yours. Get it right again without hints, and it gets its ornament. Looking at the answer earns nothing.", "Найди идею самостоятельно, и часть твоя. Примени её ещё раз без подсказок, и на ней появится узор. За подсмотренный ответ ничего не дают.")}</p>
          <Yurt stages={upTo(count, "gold")} fresh={count < CHAPTERS.length ? CHAPTERS[count - 1].teaches : undefined} label={tx("Parts of the yurt shown", "Показано частей юрты")} className="mt-6 w-full max-w-[560px]" />
        </div>
        <ol onMouseLeave={() => setCount(CHAPTERS.length)}>
          {CHAPTERS.map(({ id, title, teaches, wish }, index) => {
            const Icon = WISH_ICONS[wish.icon];
            return (
              <li key={id} onMouseEnter={() => setCount(index + 1)} className="grid grid-cols-[48px_1fr] gap-x-5 border-t border-border py-5 last:border-b">
                <span aria-hidden="true" className="land-icon"><Icon size={22} strokeWidth={1.8} /></span>
                <div>
                  <h3 className="land-h3">{tx(...title)}</h3>
                  <p className="land-text mt-1">{tx(...wish.scene)}</p>
                  <p className="mt-2.5 flex items-baseline gap-2 text-body font-semibold"><span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-sm ${FILL[TONES[teaches]]}`} />{ideas[teaches].part}<span className="font-normal text-ink-soft">{ideas[teaches].name.toLowerCase()}</span></p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

/** Four answers to the first story, and the way of counting behind each. The same code reads the answers in the course. */
function Thinking() {
  const tx = useText();
  const fmt = useAmount();
  const free = freeAmount(first);
  const [phone, trip] = first.facts;
  const answers = [first.start.amount, free + trip.amount, free + phone.amount, free];
  const [answer, setAnswer] = useState(answers[2]);
  const moves = reconstruct(first, answer)!;
  const names: Record<Move, string> = { take: tx("taken away", "вычтено"), leave: tx("forgotten", "забыто"), add: tx("added", "прибавлено") };
  return (
    <section className="land-dark bg-near-black">
      <div className="land-wrap grid gap-x-16 gap-y-10 py-[72px] lg:grid-cols-2 lg:py-[104px]">
        <div>
          <Title first={tx("A wrong number is", "Неверное число\u00a0—")} second={tx("a trace of thinking.", "след мысли.")} />
          <p className="land-lead mt-5">{tx("Every mistake leaves its own number. So the course does not say “wrong”. It shows how the number came out and asks one question about what is missing.", "Каждая ошибка оставляет своё число. Поэтому курс не говорит «неверно». Он показывает, как могло получиться это число, и задаёт один вопрос о том, чего не хватает.")}</p>
          <p className="land-note mt-5">{tx("This is arithmetic, not AI. Tests check that two different mistakes never give the same number. If a number matches nothing, the course says so and asks.", "Это арифметика, а не ИИ. Тесты проверяют, что две разные ошибки никогда не дают одно число. Если число ни с чем не совпало, курс так и говорит и спрашивает.")}</p>
        </div>
        <div>
          <p id="answers" className="text-lead font-semibold">{tx(`${fmt(first.start.amount)} on the card. Someone answers:`, `На карте ${fmt(first.start.amount)}. Кто-то отвечает:`)}</p>
          <div role="group" aria-labelledby="answers" className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {answers.map((value) => <button key={value} type="button" aria-pressed={value === answer} onClick={() => setAnswer(value)} className={`min-h-12 rounded-full border px-3 text-body font-semibold numbers transition-colors ${value === answer ? "border-orange bg-orange text-near-black" : "border-white/40 hover:border-white"}`}>{fmt(value)}</button>)}
          </div>
          <ul className="mt-7 divide-y divide-white/15 border-y border-white/15" aria-live="polite">
            {first.facts.map(({ story, amount }, index) => (
              <li key={index} className="flex items-baseline justify-between gap-4 py-4 text-lead">
                <span>{tx(...story!.what)} <span className="whitespace-nowrap text-white/70 numbers">{fmt(amount)}</span></span>
                <b className={moves[index] === "take" ? "text-white" : "text-[var(--orange-light)]"}>{names[moves[index]]}</b>
              </li>
            ))}
          </ul>
          <p className="mt-5 text-lead">{answer === free ? tx("Nothing is missing. This much is really free.", "Ничего не упущено. Столько действительно свободно.") : tx("The payment is still on the card. Whose money is it really?", "Платёж пока лежит на карте. Чьи это деньги на самом деле?")}</p>
        </div>
      </div>
    </section>
  );
}

function Classes() {
  const tx = useText();
  return (
    <section className="land-section">
      <Reveal className="land-wrap grid items-start gap-x-16 gap-y-10 lg:grid-cols-[1fr_minmax(0,520px)]">
        <div>
          <Title first={tx("For a class:", "Для класса:")} second={tx("before and after.", "до и после.")} />
          <p className="land-lead mt-5">{tx("The same kind of check stands before and after the stories. Each learner gets a short code with the result and no name. A teacher pastes the codes and sees which ideas moved.", "До и после историй стоит похожая проверка. Каждый ученик получает короткий код с результатом, без имени. Учитель вставляет коды и видит, какие идеи сдвинулись.")}</p>
          <ul className="mt-7 space-y-4">
            {[
              tx("The site never receives the answers: a learner decides whether to pass the code on.", "Сайт не получает ответы: ученик сам решает, передавать ли код."),
              tx("The two checks have different months and swap places at random.", "В двух проверках разные месяцы, и их порядок случаен."),
              tx("The table can be downloaded for a study.", "Таблицу можно скачать для исследования."),
            ].map((line, index) => <li key={line} className="land-in land-text border-l-2 border-orange pl-4" style={turn(index)}>{line}</li>)}
          </ul>
          <KeepLanguageLink href="/learn/teachers" className="btn-outline mt-9">{tx("Open the page for teachers", "Открыть страницу учителя")} <ArrowRight size={20} strokeWidth={1.75} aria-hidden="true" /></KeepLanguageLink>
        </div>
        <figure className="land-card">
          <figcaption className="mb-5 text-body text-ink-soft"><b className="text-ink">{tx("How many of eight learners had the idea right", "Сколько из восьми учеников применили идею верно")}</b><br />{tx("A made-up class, to show the table.", "Вымышленный класс, чтобы показать таблицу.")}</figcaption>
          <IdeaBars results={MADE_UP} />
        </figure>
      </Reveal>
    </section>
  );
}

function Known() {
  const tx = useText();
  const rows: [string, string][] = [
    [tx("We know", "Мы знаем"), tx("Two recognised mistakes never give the same number: tests check all seven stories and 700 generated situations.", "Две распознаваемые ошибки не дают одно число: тесты проверяют все семь историй и 700 созданных ситуаций.")],
    [tx("We measure", "Мы измеряем"), tx("Which ideas are right before the stories, right after them, and in a check a week later.", "Какие идеи верны до историй, сразу после них и в проверке через неделю.")],
    [tx("We do not know yet", "Мы пока не знаем"), tx("Whether the skill stays and changes what people do with real money. That needs real classes and a comparison group.", "Остаётся ли навык и меняет ли он поступки с настоящими деньгами. Для этого нужны настоящие классы и группа для сравнения.")],
  ];
  return (
    <section className="border-t border-border bg-cream">
      <div className="land-wrap py-16 lg:py-20">
        <Title first={tx("What we know,", "Что мы знаем")} second={tx("and what we do not.", "и чего не знаем.")} />
        <dl className="mt-9 grid gap-x-12 gap-y-8 md:grid-cols-3">
          {rows.map(([name, text]) => <div key={name}><dt className="land-h3">{name}</dt><dd className="land-text mt-2">{text}</dd></div>)}
        </dl>
        <a href="https://github.com/rauan16/arqau/blob/main/docs/LEARNING_METHOD.md" className="land-link mt-8 inline-block">{tx("Read the method", "Прочитать о методе")}</a>
      </div>
    </section>
  );
}
