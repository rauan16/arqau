import { act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import Course from "@/components/app/learn/Course";
import LearnLanding from "@/components/app/learn/LearnLanding";
import TeacherSheet from "@/components/app/learn/TeacherSheet";
import { LanguageProvider } from "@/lib/language-context";
import { lieOf } from "./battle";
import { CHAPTERS, CHECKS, type Progress } from "./course";
import { type Fact, type Move, rightMove, type Situation } from "./learn";
import { formatMinorAsTenge } from "./money";
import { decodeResult, readCodes } from "./resultCode";

vi.mock("next/navigation", () => ({ usePathname: () => "/learn" }));

let host: HTMLDivElement;
let unmount: () => void = () => {};
const text = () => host.textContent!.replace(/[\u00a0\u202f]/g, " ");
const noLatin = () => expect(text().replaceAll("ARQAU", "").replaceAll("Practice", "").replace(/ARQ-[0-9A-Z-]+/g, "").replaceAll("CSV", "").replaceAll("PDF", "")).not.toMatch(/[a-z]{2,}/i);

async function show(element: ReactElement, locale: "en" | "ru" = "en") {
  localStorage.setItem("arqau-locale", locale);
  const root = createRoot(host);
  unmount = () => act(() => root.unmount());
  await act(async () => root.render(<LanguageProvider>{element}</LanguageProvider>));
}

async function type(field: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
  Object.getOwnPropertyDescriptor(proto.prototype, "value")!.set!.call(field, value);
  await act(async () => { field.dispatchEvent(new Event("input", { bubbles: true })); });
}

async function press(name: RegExp, within: ParentNode = host) {
  const button = [...within.querySelectorAll("button")].find((item) => name.test(item.textContent!))!;
  await act(async () => { button.click(); });
}

const fmt = (sum: number, locale: "en" | "ru") => formatMinorAsTenge(sum, locale).replace(/[\u00a0\u202f]/g, " ");
const MOVE: Record<Move, RegExp> = { take: /^(Put aside|Отложить)/, leave: /^(Do not count|Не считать)/, add: /^(Add|Прибавить)/ };
const GO = /^(Go on|Got it|Try again|Дальше|Понятно|Попробовать ещё)/;
/** The fact of a situation that is on the screen now. */
const shown = ({ facts }: Situation, locale: "en" | "ru") => facts.find((fact) => text().includes(fact.text(fmt(fact.amount, locale))[locale === "en" ? 0 : 1].replace(/[\u00a0\u202f]/g, " ")))!;

/** Fights one story to the end. `wrong` decides which cards are missed the first time. */
async function fight(index: number, { wrong = () => false, locale = "en", each = () => {} }: { wrong?: (fact: Fact) => boolean; locale?: "en" | "ru"; each?: () => void } = {}) {
  const chapter = CHAPTERS[index];
  const missed = new Set<Fact>();
  await press(/^(Fight|В бой)/);
  for (;;) {
    each();
    const buttons = [...host.querySelectorAll("button")].map((button) => button.textContent!);
    if (buttons.some((name) => MOVE.take.test(name))) {
      const fact = shown(chapter, locale);
      const miss = wrong(fact) && !missed.has(fact);
      if (miss) missed.add(fact);
      const right = rightMove(fact);
      await press(MOVE[miss ? (right === "take" ? "add" : "take") : right]);
    } else if (/A lie!|Это обман!/.test(text())) {
      const { what } = chapter.facts[lieOf(chapter, chapter.teaches)!.index].story!;
      await press(new RegExp(`^${what[locale === "en" ? 0 : 1]}`));
    } else if (buttons.some((name) => /^(Not today|Не сегодня)/.test(name))) await press(/^(Not today|Не сегодня)/);
    else return;
    each();
    await press(GO);
  }
}
/** Meets the dragon with the given move for each message. */
async function meet(check: Situation, move: (fact: Fact) => Move, sure: RegExp, locale: "en" | "ru" = "en") {
  await press(/^(I am ready|Начнём)/);
  for (let index = 0; index < check.facts.length; index++) await press(MOVE[move(shown(check, locale))]);
  await press(sure);
}
const saved = () => JSON.parse(localStorage.getItem("arqau-course-1")!) as Progress;
const ON = /^(Start|Continue|Начать|Продолжить)$/;

beforeAll(() => { (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true; });
beforeEach(() => { window.scrollTo = () => {}; host = document.body.appendChild(document.createElement("div")); });
afterEach(() => { unmount(); host.remove(); localStorage.clear(); });

describe("a battle", () => {
  it("costs a heart for a wrong move, asks a question, and brings the message back", async () => {
    await show(<Course next="/demo" />);
    await press(/Skip the dragon/);
    await press(ON);
    expect(text()).toContain("Bills? Think about them later. Spend now!");
    await press(/^Fight/);
    expect(text()).toContain("What do you do with these 4,500 ₸?");
    expect(host.querySelector('[aria-label="Hearts left: 3"]')).toBeTruthy();
    await press(MOVE.add);
    expect(text()).toContain("The monster bites!");
    expect(text()).toContain("Whose money is it really?");
    expect(text()).not.toContain("25,500");
    await press(GO);
    expect(host.querySelector('[aria-label="Hearts left: 2"]')).toBeTruthy();
    expect(text()).toContain("What do you do with these 15,000 ₸?");
    await press(MOVE.take);
    await press(GO);
    expect(text()).toContain("What do you do with these 4,500 ₸?");
    await press(MOVE.take);
    await press(GO);
    expect(text()).toContain("You can spend 30,000 ₸!");
    await press(/^Phone plan/);
    expect(text()).toContain("Every trick leaves its own number.");
    await press(GO);
    await press(/^Not today/);
    expect(text()).toContain("that is 4,500 ₸ short");
    await press(GO);
    expect(text()).toContain("Victory! Billbiter runs away");
    expect(host.querySelector('[aria-label="2 of 3 stars"]')).toBeTruthy();
    expect(saved().chapters).toEqual([{ missed: ["bills"], unclear: false, found: true, stars: 2 }]);
  });

  it("starts at once for those who have only a few minutes, and the path is kept", async () => {
    await show(<Course next="/demo" />);
    await press(/^Only a few minutes/);
    expect(text()).toContain("Bills? Think about them later. Spend now!");
    expect(saved().checks).toBe(false);
    await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="Back to the map"]')!.click());
    expect(text()).not.toContain("Your path is ready");
    await press(ON);
    expect(text()).toContain("Bills? Think about them later. Spend now!");
  });

  it("can be lost and fought again, and the first mistakes stay in the result", async () => {
    await show(<Course next="/demo" />);
    await press(/Skip the dragon/);
    await press(ON);
    await press(/^Fight/);
    for (let turn = 0; turn < 3; turn++) { await press(MOVE.leave); await press(GO); }
    expect(text()).toContain("The monster got away this time");
    expect(saved().chapters).toEqual([]);
    await press(/Fight again/);
    for (let card = 0; card < CHAPTERS[0].facts.length; card++) { await press(MOVE.take); await press(GO); }
    await press(/^Phone plan/);
    await press(GO);
    await press(/^Buy/);
    expect(text()).toContain("Only 25,500 ₸ was free.");
    expect(text()).toContain("Not enough money");
    await press(GO);
    await press(/^Not today/);
    await press(GO);
    expect(saved().chapters[0]).toMatchObject({ missed: ["bills"], stars: 2 });
    // Won once more without a mistake: more stars, the same record of the first try.
    await press(/Back to the path/);
    await act(async () => { host.querySelector<HTMLButtonElement>('button[aria-label^="Billbiter"]')!.click(); });
    await fight(0);
    expect(saved().chapters).toEqual([{ missed: ["bills"], unclear: false, found: true, stars: 3 }]);
  });
});

describe("the path", () => {
  it("goes from the dragon through seven monsters to the dragon, and ends with a code", async () => {
    await show(<Course next="/demo" />);
    await press(/14–17/);
    await press(/Open the map/);
    const [first, last] = [CHECKS[saved().form], CHECKS[1 - saved().form]];
    expect(host.querySelectorAll("ol button:not(:disabled)")).toHaveLength(1);
    await press(ON);
    // Everything put aside, as someone does who only sees sums: two ideas are wrong. Nothing says so.
    await meet(first, () => "take", /^Certain/);
    expect(text()).toContain("The dragon flew off to the pass");
    expect(text()).not.toMatch(/Right|wrong|of 7/);
    await press(/Go on along the path/);
    for (const index of CHAPTERS.keys()) {
      await press(ON);
      await fight(index, { wrong: (fact) => index === 6 && fact.idea === "paid" });
      expect(text()).toContain("A part of your yurt");
      await press(/Back to the path/);
    }
    expect(text()).toContain("20/21");
    await press(ON);
    await meet(last, (fact) => (fact.idea === "paid" ? "take" : rightMove(fact)), /^Fairly sure/);
    expect(text()).toContain("Heads beaten: 6 of 7");
    await press(/See my yurt/);
    expect(text()).toContain("Your yurt is standing");
    expect(text()).toContain("5 → 6 of 7 ideas");
    expect(text()).toContain("Still without one: payments already made.");
    const { results } = readCodes(text());
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ version: 2, age: 2, russian: false, firstTry: 6, before: { missed: ["expected", "paid"], sure: "certain" }, after: { missed: ["paid"], sure: "fairly" }, later: null });
    await press(/Back to the map/);
    expect(text()).toContain("The path is done");
    await press(/Into the arena/);
    expect(text()).toContain("Paid already? Take it away once more!");
  });

  it("goes on where it was left, and forgets everything when started again", async () => {
    await show(<Course next="/demo" />);
    await press(/Skip the dragon/);
    await press(ON);
    await fight(0);
    await unmount();
    await show(<Course next="/demo" />);
    expect(text()).toContain("Now" + "Lunchgulp · Saturday with friends");
    for (const index of [1, 2, 3, 4, 5, 6]) { await press(ON); await fight(index); await press(/Back to the path/); }
    await press(/My yurt and certificate/);
    expect(text()).toContain("Your yurt is standing");
    expect(text()).not.toContain("Your result as a code");
    await press(/Start again/);
    expect(text()).toContain("Your path is ready");
    expect(localStorage.getItem("arqau-course-1")).toBeNull();
  });

  it("keeps a finished first version and its code, and starts an unfinished one again", async () => {
    const none = { missed: [], sure: "fairly" };
    const old = { id: 7, form: 0, age: 2, checks: true, before: none, chapters: CHAPTERS.map(() => ({ missed: [], unclear: false, found: true })), after: none, extra: [], finishedAt: 1, later: null };
    localStorage.setItem("arqau-course-1", JSON.stringify(old));
    await show(<Course next="/demo" />);
    await press(/My yurt and certificate/);
    expect(readCodes(text()).results[0]).toMatchObject({ version: 1, id: 7 });
    await unmount();
    localStorage.setItem("arqau-course-1", JSON.stringify({ ...old, after: null, finishedAt: null }));
    await show(<Course next="/demo" />);
    expect(text()).toContain("Your path is ready");
  });

  it("is wholly in Russian when Russian is chosen", async () => {
    await show(<Course next="/demo" />, "ru");
    noLatin();
    await press(/^Открыть карту/);
    const [first, last] = [CHECKS[saved().form], CHECKS[1 - saved().form]];
    noLatin();
    await press(ON);
    noLatin();
    await meet(first, () => "take", /Наугад/, "ru");
    noLatin();
    await press(/Отправиться в путь/);
    for (const index of CHAPTERS.keys()) {
      await press(ON);
      await fight(index, { locale: "ru", wrong: (fact) => fact.idea === CHAPTERS[index].teaches && index % 3 === 0, each: noLatin });
      noLatin();
      await press(/Дальше по пути/);
    }
    await press(ON);
    await meet(last, rightMove, /Точно верно/, "ru");
    expect(text()).toContain("Все семь голов побеждены!");
    noLatin();
    await press(/Посмотреть мою юрту/);
    noLatin();
    expect(decodeResult(text().match(/ARQ(-[0-9A-Z]{5}){3}/)![0])).toMatchObject({ version: 2, russian: true });
  });
});

describe("the first page", () => {
  it("lets a visitor strike the first blow", async () => {
    await show(<LearnLanding />);
    await press(MOVE.leave);
    expect(text()).toContain("The monster bites!");
    await press(/Try again/);
    await press(MOVE.take);
    expect(text()).toContain("A hit!");
    expect(host.querySelector('[role=status] a')!.getAttribute("href")).toContain("/learn/course");
  });
  it("names all seven monsters and says that the class in the table is made up", async () => {
    await show(<LearnLanding />);
    for (const name of ["Billbiter", "Lunchgulp", "Doubler", "Soonster", "Dreamchew", "Itsfine", "Payday Ghost", "Aidahar"]) expect(text()).toContain(name);
    expect(text()).toContain("A made-up class");
  });
  it("is wholly in Russian when Russian is chosen", async () => {
    await show(<LearnLanding />, "ru");
    noLatin();
  });
});

describe("the page for teachers", () => {
  it("compares a class from pasted codes and says when the class is made up", async () => {
    await show(<TeacherSheet />);
    await press(/See a made-up class/);
    expect(text()).toContain("4.9 → 6.4");
    expect(text()).toContain("These learners are made up.");
    expect(text()).toContain("Better: 5, the same: 3, worse: 0.");
  });

  it("finds the idea a class misses most on paper and asks the question for it", async () => {
    await show(<TeacherSheet />);
    await type(host.querySelectorAll("textarea")[1], "94 500\n94500\n34,500\n182000\n77 777\nabc");
    expect(text()).toContain("1 of 5 found the free amount.");
    expect(text()).toContain("Not recognised: 1.");
    expect(text()).toContain("Not a number: 1.");
    expect(text()).toContain("The reserve3 of 5");
    expect(text()).toContain("Ask the class: A reserve helps only while nobody plans to spend it.");
  });

  it("shows an example for every situation, in Russian too", async () => {
    await show(<TeacherSheet />, "ru");
    await press(/Показать вымышленный класс/);
    for (const number of [1, 2, 3]) {
      await press(new RegExp(`Ситуация ${number}`));
      await press(/Подставить вымышленный класс/);
      expect(text()).toContain("3 из 12 нашли свободную сумму.");
      expect(text()).toContain("Не распознано: 1.");
    }
    noLatin();
  });
});
