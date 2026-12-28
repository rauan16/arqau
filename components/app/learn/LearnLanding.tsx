"use client";

import { useState } from "react";
import { ArrowRight, RotateCcw } from "lucide-react";
import Reveal, { turn } from "@/components/landing/Reveal";
import { Title } from "@/components/landing/parts";
import { judge } from "@/lib/battle";
import { CHAPTERS } from "@/lib/course";
import { useText } from "@/lib/language-context";
import { freeAmount, type Idea, IDEAS, type Move } from "@/lib/learn";
import KeepLanguageLink from "../KeepLanguageLink";
import { FILL } from "../tones";
import { Stars } from "./Battle";
import { Message, MoveButtons, SplitBar, useMoves } from "./Card";
import { IdeaBars, MADE_UP } from "./ClassResults";
import { Dragon, Leopard, Monster, Steppe } from "./Creatures";
import { TONES, useAmount, useDragon, useIdeas } from "./ideas";
import Yurt from "./Yurt";

const [first] = CHAPTERS;
const [phone, trip] = first.facts;

function StartLink({ className = "btn-primary" }: { className?: string }) {
  const tx = useText();
  return <KeepLanguageLink href="/learn/course" className={className}>{tx("Start the path", "Начать путь")} <ArrowRight size={20} strokeWidth={1.75} aria-hidden="true" /></KeepLanguageLink>;
}

/** Says what the site is, for whom and how it works, and lets a visitor strike the first blow before starting. */
export default function LearnLanding() {
  const tx = useText();
  return (
    <>
      <Hero />
      <How />
      <Free />
      <Monsters />
      <Rewards />
      <Pupils />
      <Classes />
      <Questions />
      <section className="land-dark bg-near-black">
        <div className="land-wrap grid items-center gap-10 py-16 lg:grid-cols-[1.1fr_1fr] lg:py-20">
          <div>
            <Title first={tx("Billbiter is", "Счетогрыз")} second={tx("waiting for you.", "уже ждёт тебя.")} />
            <p className="land-lead mt-5">{tx("No account, no payment. Stop whenever you like: the path remembers where you are.", "Без аккаунта и оплаты. Можно прерваться в любой момент: путь запомнит, где ты.")}</p>
            <div className="mt-8"><StartLink /></div>
          </div>
          <div className="relative h-[260px] overflow-hidden rounded-[28px] bg-cream sm:h-[300px]"><Steppe className="absolute inset-0 h-full w-full" /><Leopard className="absolute bottom-6 left-[8%] w-[34%] max-w-[150px]" /><Monster idea="bills" className="beast absolute bottom-5 right-[8%] w-[42%] max-w-[190px]" /></div>
        </div>
      </section>
    </>
  );
}

function Hero() {
  const tx = useText();
  return (
    <section className="bg-cream">
      <div className="land-wrap grid items-center gap-x-12 gap-y-10 py-10 lg:grid-cols-[1.05fr_1fr] lg:py-16">
        <div>
          <h1 className="land-h1">
            <span className="block">{tx("Monsters eat your money.", "Твои деньги едят монстры.")}</span>{" "}
            <span className="land-accent block">{tx("Learn to beat them.", "Научись их побеждать.")}</span>
          </h1>
          <p className="land-lead mt-6 max-w-[48ch]">{tx(
            "ARQAU Practice is a free game about money for teenagers. You walk along a path, fight seven monsters and learn to see how much of your money you can really spend.",
            "ARQAU Practice — бесплатная игра о деньгах для подростков. Ты идёшь по карте, сражаешься с семью монстрами и учишься видеть, сколько денег на самом деле можно потратить.",
          )}</p>
          <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-4">
            <StartLink />
            <KeepLanguageLink href="/learn/teachers" className="land-link inline-flex min-h-11 items-center text-[17px]">{tx("I am a teacher", "Я учитель")}</KeepLanguageLink>
          </div>
          <p className="land-note mt-6">{tx("From 13 years. About 15 minutes for the whole path. Works on a phone, without an account.", "С 13 лет. Весь путь занимает около 15 минут. Работает на телефоне, без аккаунта.")}</p>
        </div>
        <div className="relative aspect-[6/5] overflow-hidden rounded-[32px] bg-canvas">
          <Steppe className="absolute inset-0 h-full w-full" />
          <Dragon className="absolute bottom-[14%] right-[1%] w-[80%]" />
          <Leopard className="absolute bottom-[5%] left-[4%] w-[29%]" />
        </div>
      </div>
    </section>
  );
}

/** Three steps on the left, and the same three steps to do on the right. */
function How() {
  const tx = useText();
  const fmt = useAmount();
  const ideas = useIdeas();
  const moves = useMoves();
  const [move, setMove] = useState<Move | null>(null);
  const right = move !== null && judge(phone, move);
  const steps: [string, string][] = [
    [tx("A message comes", "Приходит сообщение"), tx("From the bank, a friend, the class chat. There is a sum in each one.", "От банка, друга, из чата класса. В каждом есть сумма.")],
    [tx("You decide what to do with the money", "Ты решаешь, что сделать с деньгами"), moves.map(({ name }) => name.toLowerCase()).join(", ").replace(/^./, (letter) => letter.toUpperCase()) + "."],
    [tx("A right decision hits the monster", "Верное решение бьёт монстра"), tx("A wrong one lets it bite, and you get a hint. You have three hearts.", "Неверное — и монстр кусается, а ты получаешь подсказку. У тебя три сердца.")],
  ];
  return (
    <section className="land-section" id="how">
      <div className="land-wrap grid items-start gap-x-16 gap-y-10 lg:grid-cols-2">
        <div>
          <Title first={tx("One message,", "Одно сообщение\u00a0—")} second={tx("one blow.", "один удар.")} />
          <ol className="mt-8 space-y-6">
            {steps.map(([name, text], index) => <li key={name} className="grid grid-cols-[44px_1fr] gap-x-4"><b aria-hidden="true" className="grid h-11 w-11 place-items-center rounded-full bg-orange text-title text-near-black">{index + 1}</b><div><h3 className="land-h3">{name}</h3><p className="land-text mt-1">{text}</p></div></li>)}
          </ol>
        </div>
        <div className="rounded-[28px] border-2 border-border p-4 sm:p-6">
          <div className="relative h-[170px] overflow-hidden rounded-[20px] bg-cream">
            <Steppe className="absolute inset-0 h-full w-full" />
            <p className="absolute left-0 right-0 top-3 text-center text-label font-bold">{tx("Try it: a battle with Billbiter", "Попробуй: бой со Счетогрызом")}</p>
            <div key={`hero-${move}`} className={`absolute bottom-3 left-4 w-[88px] ${move ? (right ? "hero-hop" : "hero-hurt") : ""}`}><Leopard mood={move ? (right ? "happy" : "hurt") : "calm"} className="w-full" /></div>
            <div className="absolute bottom-3 right-4 w-[116px]"><div key={`beast-${move}`} className={move ? (right ? "beast-hit" : "beast-bite") : "beast"}><Monster idea="bills" className="w-full" /></div></div>
          </div>
          <div className="mt-4 space-y-4">
            <Message fact={phone} />
            {move === null
              ? <><p className="text-title font-bold">{tx(`What do you do with these ${fmt(phone.amount)}?`, `Что сделать с этими ${fmt(phone.amount)}?`)}</p><MoveButtons label={tx("What to do with the money", "Что сделать с деньгами")} onChoose={setMove} /></>
              : (
                <div role="status" className={`land-rise rounded-[20px] p-4 sm:p-5 ${right ? "bg-success-soft" : "bg-danger-soft"}`}>
                  <p className={`text-title font-bold ${right ? "text-success" : "text-danger"}`}>{right ? tx("A hit!", "Точно в цель!") : tx("The monster bites!", "Монстр кусается!")}</p>
                  <p className="mt-1.5 text-lead">{right ? ideas.bills.why : ideas.bills.hint}</p>
                  {right
                    ? <KeepLanguageLink href="/learn/course" className="play-button play-main mt-4">{tx("Go on to the map", "Дальше, к карте")} <ArrowRight size={20} aria-hidden="true" /></KeepLanguageLink>
                    : <button type="button" onClick={() => setMove(null)} className="play-button play-main mt-4"><RotateCcw size={18} aria-hidden="true" /> {tx("Try again", "Попробовать ещё")}</button>}
                </div>
              )}
          </div>
        </div>
      </div>
    </section>
  );
}

/** The one thing the game teaches, on one sum. */
function Free() {
  const tx = useText();
  const fmt = useAmount();
  const free = freeAmount(first);
  const rows: [string, number, string][] = [
    [tx(...phone.story!.what), phone.amount, FILL[TONES.bills]],
    [tx(...trip.story!.what), trip.amount, FILL[TONES.bills]],
    [tx("Really free", "Действительно свободно"), free, "bg-orange"],
  ];
  return (
    <section className="land-dark bg-near-black">
      <div className="land-wrap grid items-center gap-x-16 gap-y-10 py-[72px] lg:grid-cols-2 lg:py-[104px]">
        <div>
          <Title first={tx("The money is there.", "Деньги есть.")} second={tx("Is it free?", "А свободны ли они?")} />
          <p className="land-lead mt-5">{tx("The card shows how much there is. It does not show how much is already promised to bills, lunches and your own goals. People spend the first number and then wonder where the money went.", "Карта показывает, сколько денег есть. Но не показывает, сколько из них уже обещано платежам, обедам и твоим целям. Люди тратят первое число, а потом не понимают, куда всё делось.")}</p>
          <p className="land-lead mt-4">{tx("The game trains you to see the second number.", "Игра учит видеть второе число.")}</p>
        </div>
        <div>
          <p className="flex items-baseline justify-between gap-4"><span className="text-lead text-white/75">{tx(...first.start.label)}</span><span className="text-display font-bold tracking-[-0.03em] numbers">{fmt(first.start.amount)}</span></p>
          <SplitBar className="mt-4 h-7" parts={first.facts.map(({ amount, idea }) => ({ amount, tone: TONES[idea] }))} free={free} />
          <dl className="mt-5 divide-y divide-white/15">
            {rows.map(([name, amount, fill], index) => <div key={name} className="flex items-center justify-between gap-4 py-3.5 text-lead"><dt className="flex items-center gap-3"><span aria-hidden="true" className={`h-3.5 w-3.5 rounded-[4px] ${fill}`} />{name}</dt><dd className={`font-bold numbers ${index === 2 ? "text-title text-[var(--orange-light)]" : ""}`}>{fmt(amount)}</dd></div>)}
          </dl>
        </div>
      </div>
    </section>
  );
}

function Monsters() {
  const tx = useText();
  const ideas = useIdeas();
  const dragon = useDragon();
  return (
    <section className="land-section">
      <div className="land-wrap">
        <Title first={tx("Seven monsters,", "Семь монстров\u00a0—")} second={tx("seven mistakes.", "семь ошибок.")} />
        <p className="land-lead mt-5">{tx("Each monster is a mistake that people really make with money. Learn its trick, and it stops working on you.", "Каждый монстр — это ошибка, которую люди правда делают с деньгами. Разгадай уловку, и она перестанет на тебя действовать.")}</p>
        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {CHAPTERS.map(({ teaches }) => (
            <li key={teaches} className="flex items-center gap-4 rounded-[24px] bg-cream p-5 sm:flex-col sm:items-start">
              <Monster idea={teaches} className="w-[92px] shrink-0 sm:w-[128px]" />
              <div><h3 className="land-h3">{ideas[teaches].monster}</h3><p className="land-text mt-1">{ideas[teaches].habit}</p></div>
            </li>
          ))}
          <li className="flex items-center gap-4 rounded-[24px] bg-orange-soft p-5 sm:flex-col sm:items-start">
            <Dragon className="w-[104px] shrink-0 sm:h-[119px] sm:w-auto" />
            <div><h3 className="land-h3">{dragon.name}</h3><p className="land-text mt-1">{tx("A dragon with all seven tricks. You meet him first and last.", "Дракон со всеми семью уловками. С ним ты встретишься в начале и в конце.")}</p></div>
          </li>
        </ul>
      </div>
    </section>
  );
}

const GOLD = Object.fromEntries(IDEAS.map((idea) => [idea, "gold"])) as Record<Idea, "gold">;

function Rewards() {
  const tx = useText();
  const rows: [string, string][] = [
    [tx("Stars", "Звёзды"), tx("Up to three for a battle. Lose fewer hearts, get more stars, and play any battle again.", "До трёх за бой. Чем больше сердец уцелело, тем больше звёзд. Любой бой можно повторить.")],
    [tx("A yurt", "Юрта"), tx("Every monster leaves one part. After seven battles the yurt is standing.", "Каждый монстр оставляет одну часть. После семи боёв юрта стоит целиком.")],
    [tx("A certificate", "Сертификат"), tx("With your yurt and your result. You can print it or save it.", "С твоей юртой и результатом. Его можно распечатать или сохранить.")],
    [tx("The arena", "Арена"), tx("After the dragon, new battles never end. Come every day and keep your streak.", "После дракона бои не заканчиваются. Заходи каждый день и держи серию.")],
  ];
  return (
    <section className="border-y border-border bg-cream">
      <Reveal className="land-wrap grid items-center gap-x-16 gap-y-10 py-[72px] lg:grid-cols-2 lg:py-[104px]">
        <div className="relative rounded-[28px] bg-canvas p-6 sm:p-8"><Yurt stages={GOLD} label={tx("Parts of the yurt shown", "Показано частей юрты")} className="w-full" /><Stars count={3} size={34} className="absolute left-1/2 top-5 -translate-x-1/2" /></div>
        <div>
          <Title first={tx("What you", "Что ты")} second={tx("bring back.", "принесёшь с пути.")} />
          <dl className="mt-8 space-y-5">{rows.map(([name, text], index) => <div key={name} className="land-in border-l-2 border-orange pl-4" style={turn(index)}><dt className="land-h3">{name}</dt><dd className="land-text mt-1">{text}</dd></div>)}</dl>
        </div>
      </Reveal>
    </section>
  );
}

/** What pupils said about the first version, retold and not quoted, and what was done about it. */
function Pupils() {
  const tx = useText();
  const rows: [string, string][] = [
    [tx("It is not clear what to do.", "Непонятно, что нужно делать."), tx("One screen, one message, one decision.", "Один экран, одно сообщение, одно решение.")],
    [tx("The tasks are boring.", "Задания скучные."), tx("Battles with monsters, hearts and stars.", "Бои с монстрами, сердца и звёзды.")],
    [tx("There should be a path from task to task.", "Нужен путь от задания к заданию."), tx("A map from the steppe to the pass, with a dragon at the end.", "Карта от степи до перевала, а в конце дракон.")],
  ];
  return (
    <section className="land-section">
      <div className="land-wrap">
        <Title first={tx("Pupils tried it", "Ученики попробовали")} second={tx("and we rebuilt it.", "и мы всё переделали.")} />
        <p className="land-lead mt-5 max-w-[62ch]">{tx("More than ten pupils went through the first version. They liked the idea, and told us honestly what got in the way. On a second run they began to look into their own mistakes.", "Первую версию прошли больше десяти учеников. Идея понравилась, а о том, что мешает, они сказали честно. При повторном прохождении они уже начали разбирать свои ошибки.")}</p>
        <table className="mt-9 w-full max-w-4xl text-left">
          <thead className="max-sm:sr-only"><tr className="text-label text-ink-soft"><th scope="col" className="pb-3 font-semibold">{tx("What we heard", "Что мы услышали")}</th><th scope="col" className="pb-3 font-semibold">{tx("What it is now", "Как стало")}</th></tr></thead>
          <tbody>{rows.map(([said, done]) => <tr key={said} className="border-t border-border align-top max-sm:grid max-sm:py-4 max-sm:first:border-t-0"><td className="py-4 pr-6 text-lead text-ink-soft max-sm:py-0">{said}</td><td className="py-4 text-lead font-semibold max-sm:py-1">{done}</td></tr>)}</tbody>
        </table>
      </div>
    </section>
  );
}

function Classes() {
  const tx = useText();
  return (
    <section className="border-t border-border bg-cream">
      <div className="land-wrap grid items-start gap-x-16 gap-y-10 py-[72px] lg:grid-cols-[1fr_minmax(0,520px)] lg:py-[104px]">
        <div>
          <Title first={tx("For teachers:", "Учителям:")} second={tx("before and after.", "до и после.")} />
          <p className="land-lead mt-5">{tx("The two meetings with the dragon are a check without hints: one before the path, one after it. Each pupil gets a short code with the result and no name. Paste the codes of the class and see which ideas moved.", "Две встречи с драконом — это проверка без подсказок: до пути и после него. Каждый ученик получает короткий код с результатом, без имени. Вставьте коды класса и увидите, какие идеи сдвинулись.")}</p>
          <p className="land-text mt-4">{tx("The answers never reach the site. The table can be downloaded for a study.", "Ответы не попадают на сайт. Таблицу можно скачать для исследования.")}</p>
          <KeepLanguageLink href="/learn/teachers" className="btn-outline mt-8">{tx("Open the page for teachers", "Открыть страницу учителя")} <ArrowRight size={20} strokeWidth={1.75} aria-hidden="true" /></KeepLanguageLink>
        </div>
        <figure className="land-card">
          <figcaption className="mb-5 text-body text-ink-soft"><b className="text-ink">{tx("How many of eight pupils had the idea right", "Сколько из восьми учеников применили идею верно")}</b><br />{tx("A made-up class, to show the table.", "Вымышленный класс, чтобы показать таблицу.")}</figcaption>
          <IdeaBars results={MADE_UP} />
        </figure>
      </div>
    </section>
  );
}

function Questions() {
  const tx = useText();
  const rows: [string, string][] = [
    [tx("Who is it for?", "Для кого это?"), tx("For anyone from 13 who gets pocket money, a scholarship or a first pay. You need no knowledge of finance.", "Для всех с 13 лет, у кого есть карманные деньги, стипендия или первая зарплата. Знать финансы заранее не нужно.")],
    [tx("Is it really free?", "Это правда бесплатно?"), tx("Yes. There are no payments, no ads, and no real money in the game.", "Да. В игре нет оплаты, рекламы и настоящих денег.")],
    [tx("Do I need an account?", "Нужен ли аккаунт?"), tx("No. The path is kept in your browser. On another device it starts from the beginning.", "Нет. Путь хранится в твоём браузере. На другом устройстве он начнётся с начала.")],
    [tx("Who sees my answers?", "Кто увидит мои ответы?"), tx("Nobody, unless you pass on your code yourself. The site does not receive them.", "Никто, пока ты не передашь свой код. Сайт ответы не получает.")],
    [tx("Is it proven to work?", "Доказано ли, что это работает?"), tx("Not yet. We can measure the change between the two meetings with the dragon. Whether the skill stays needs real classes and a comparison group.", "Пока нет. Мы умеем измерять, что изменилось между двумя встречами с драконом. Чтобы узнать, остаётся ли навык, нужны настоящие классы и группа для сравнения.")],
  ];
  return (
    <section className="land-section">
      <div className="land-wrap grid gap-x-16 gap-y-8 lg:grid-cols-[1fr_1.6fr]">
        <div><Title first={tx("Short", "Коротко")} second={tx("answers.", "о главном.")} /><a href="https://github.com/rauan16/arqau/blob/main/docs/LEARNING_METHOD.md" className="land-link mt-5 inline-block">{tx("Read the method", "Прочитать о методе")}</a></div>
        <dl className="divide-y divide-border border-y border-border">{rows.map(([question, reply]) => <div key={question} className="py-5"><dt className="land-h3">{question}</dt><dd className="land-text mt-1.5 max-w-[64ch]">{reply}</dd></div>)}</dl>
      </div>
    </section>
  );
}
