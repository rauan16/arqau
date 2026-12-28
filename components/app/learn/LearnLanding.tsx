"use client";

import { useState } from "react";
import { ArrowRight, RotateCcw } from "lucide-react";
import Reveal, { turn } from "@/components/landing/Reveal";
import { judge } from "@/lib/battle";
import { CHAPTERS } from "@/lib/course";
import { useText } from "@/lib/language-context";
import { type Idea, IDEAS, type Move } from "@/lib/learn";
import KeepLanguageLink from "../KeepLanguageLink";
import { Stars } from "./Battle";
import { Message, MoveButtons, useMoves } from "./Card";
import { IdeaBars, MADE_UP } from "./ClassResults";
import Arena from "./Arena";
import { Dragon, Leopard, Monster } from "./Creatures";
import { useAmount, useDragon, useIdeas } from "./ideas";
import Show from "./Show";
import Yurt from "./Yurt";

const [first] = CHAPTERS;
const [phone] = first.facts;

function StartLink() {
  const tx = useText();
  return <KeepLanguageLink href="/learn/course" className="play-button play-dark !w-fit !px-7">{tx("Start the path", "Начать путь")} <ArrowRight size={20} aria-hidden="true" /></KeepLanguageLink>;
}
/** A heading in the large letters of the first screens. */
function Big({ children }: { children: React.ReactNode }) {
  return <h2 className="big-title">{children}</h2>;
}

/** Says what the site is, for whom and how it works, and lets a visitor strike the first blow before starting. */
export default function LearnLanding() {
  const tx = useText();
  const dragon = useDragon();
  return (
    <>
      <Show />
      <How />
      <Rewards />
      <Pupils />
      <Classes />
      <Questions />
      <section data-block="hero" className="block-section overflow-hidden">
        <div className="land-wrap grid items-end gap-x-10 gap-y-6 pt-16 lg:grid-cols-[1fr_1.2fr] lg:pt-20">
          <div className="lg:pb-20">
            <Big>{tx("He is waiting for you", "Он уже ждёт тебя")}</Big>
            <p className="mt-5 max-w-[44ch] text-title font-semibold leading-snug">{dragon.title}. {tx("He has all seven tricks, and you meet him first and last.", "У него все семь уловок, и встретишься ты с ним в начале и в конце.")}</p>
            <p className="mt-3 max-w-[52ch] text-lead">{tx("No account, no payment. Stop whenever you like: the path remembers where you are.", "Без аккаунта и оплаты. Можно прерваться в любой момент: путь запомнит, где ты.")}</p>
            <div className="mt-7"><StartLink /></div>
          </div>
          <div className="relative -mb-4"><Dragon alive className="ml-auto w-full max-w-[640px]" /><Leopard className="absolute bottom-[3%] left-0 w-[24%]" /></div>
        </div>
      </section>
    </>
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
          <Big>{tx("One message, one blow", "Одно сообщение\u00a0— один удар")}</Big>
          <ol className="mt-8 space-y-6">
            {steps.map(([name, text], index) => <li key={name} className="grid grid-cols-[44px_1fr] gap-x-4"><b aria-hidden="true" className="grid h-11 w-11 place-items-center rounded-full bg-near-black text-title text-white">{index + 1}</b><div><h3 className="land-h3">{name}</h3><p className="land-text mt-1">{text}</p></div></li>)}
          </ol>
        </div>
        <div className="rounded-[36px] bg-cream p-3 sm:p-5">
          <Arena block="bills" word={move ? [right ? tx("POW!", "БАЦ!") : tx("CHOMP!", "КУСЬ!")] : ideas.bills.big} className={`h-[230px] rounded-[24px] sm:h-[280px] ${move && !right ? "arena-shake" : ""}`}>
            <p className="absolute left-0 right-0 top-3 text-center text-label font-bold">{tx("Try it: a battle with Billbiter", "Попробуй: бой со Счетогрызом")}</p>
            <div key={`hero-${move}`} className={`absolute bottom-3 left-[4%] w-[30%] max-w-[150px] ${move ? (right ? "hero-hop" : "hero-hurt") : ""}`}><Leopard mood={move ? (right ? "happy" : "hurt") : "calm"} className="w-full" /></div>
            <div className="absolute bottom-3 right-[3%] w-[46%] max-w-[230px]"><div key={`beast-${move}`} className={move ? (right ? "beast-hit" : "beast-bite") : "beast"}><Monster idea="bills" mood={move ? (right ? "hurt" : "bite") : "calm"} className="w-full" /></div></div>
          </Arena>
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
    <section data-block="reserve" className="block-section">
      <Reveal className="land-wrap grid items-center gap-x-16 gap-y-10 py-[72px] lg:grid-cols-2 lg:py-[104px]">
        <div className="relative"><Yurt stages={GOLD} label={tx("Parts of the yurt shown", "Показано частей юрты")} className="w-full" /><Stars count={3} size={34} className="absolute left-[4%] top-[4%]" /></div>
        <div>
          <Big>{tx("What you bring back", "Что ты принесёшь с пути")}</Big>
          <dl className="mt-8 space-y-5">{rows.map(([name, text], index) => <div key={name} className="land-in" style={turn(index)}><dt className="text-title font-extrabold">{name}</dt><dd className="mt-0.5 max-w-[52ch] text-lead">{text}</dd></div>)}</dl>
        </div>
      </Reveal>
    </section>
  );
}

/** What pupils said about each version, retold and not quoted, and what was done about it. */
function Pupils() {
  const tx = useText();
  const rows: [string, string][] = [
    [tx("It is not clear what to do.", "Непонятно, что нужно делать."), tx("One screen, one message, one decision.", "Один экран, одно сообщение, одно решение.")],
    [tx("The tasks are boring.", "Задания скучные."), tx("Battles with monsters, hearts and stars.", "Бои с монстрами, сердца и звёзды.")],
    [tx("There should be a path from task to task.", "Нужен путь от задания к заданию."), tx("A map from the steppe to the pass, with a dragon at the end.", "Карта от степи до перевала, а в конце дракон.")],
    [tx("The dragon and the path could look better.", "Дракон и путь могли бы быть красивее."), tx("Everything is drawn again: large, bright and three-dimensional.", "Всё нарисовано заново: крупно, ярко и объёмно.")],
    [tx("There is no time to finish it all.", "Нет времени пройти всё до конца."), tx("Start with one battle. The rest of the path waits for you.", "Начни с одного боя. Остальной путь тебя подождёт.")],
    [tx("We want more kinds of task, and AI.", "Хочется больше разных заданий и ИИ."), tx("This is our next step. It is not in the game yet.", "Это наш следующий шаг. В игре этого пока нет.")],
  ];
  return (
    <section className="land-section">
      <div className="land-wrap">
        <Big>{tx("Pupils tried it and we rebuilt it", "Ученики попробовали и мы всё переделали")}</Big>
        <p className="land-lead mt-5 max-w-[62ch]">{tx("More than 45 pupils from different schools in Kazakhstan have tried the game. They like the path and the Kazakh history in it, and say they now understand better how to put money aside. They also told us honestly what got in the way, and we changed it.", "Игру попробовали больше 45 учеников из разных школ Казахстана. Им нравятся путь и казахская история в нём, и они говорят, что теперь лучше понимают, как откладывать деньги. О том, что мешает, они тоже сказали честно, и мы это изменили.")}</p>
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
    <section data-block="paid" className="block-section">
      <div className="land-wrap grid items-start gap-x-16 gap-y-10 py-[72px] lg:grid-cols-[1fr_minmax(0,520px)] lg:py-[104px]">
        <div>
          <Big>{tx("For teachers: before and after", "Учителям: до и после")}</Big>
          <p className="land-lead mt-5">{tx("The two meetings with the dragon are a check without hints: one before the path, one after it. Each pupil gets a short code with the result and no name. Paste the codes of the class and see which ideas moved.", "Две встречи с драконом — это проверка без подсказок: до пути и после него. Каждый ученик получает короткий код с результатом, без имени. Вставьте коды класса и увидите, какие идеи сдвинулись.")}</p>
          <p className="land-text mt-4">{tx("The answers never reach the site. The table can be downloaded for a study.", "Ответы не попадают на сайт. Таблицу можно скачать для исследования.")}</p>
          <KeepLanguageLink href="/learn/teachers" className="play-button play-dark mt-8 !w-fit !px-7">{tx("Open the page for teachers", "Открыть страницу учителя")} <ArrowRight size={20} strokeWidth={1.75} aria-hidden="true" /></KeepLanguageLink>
        </div>
        <figure className="rounded-[28px] bg-canvas p-6 text-ink sm:p-8">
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
        <div><Big>{tx("Short answers", "Коротко о главном")}</Big><a href="https://github.com/rauan16/arqau/blob/main/docs/LEARNING_METHOD.md" className="land-link mt-5 inline-block">{tx("Read the method", "Прочитать о методе")}</a></div>
        <dl className="divide-y divide-border border-y border-border">{rows.map(([question, reply]) => <div key={question} className="py-5"><dt className="land-h3">{question}</dt><dd className="land-text mt-1.5 max-w-[64ch]">{reply}</dd></div>)}</dl>
      </div>
    </section>
  );
}
