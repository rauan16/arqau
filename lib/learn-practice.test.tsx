import { act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import Course from "@/components/app/learn/Course";
import LearnLanding from "@/components/app/learn/LearnLanding";
import TeacherSheet from "@/components/app/learn/TeacherSheet";
import { LanguageProvider } from "@/lib/language-context";
import { CHAPTERS } from "./course";
import { freeAmount } from "./learn";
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

async function answer(value: string | number, sure = /Fairly sure|Скорее верно/) {
  await type(host.querySelector("form input")!, String(value));
  await press(sure);
}

/** The row of a fact while the facts are being sorted. */
const fact = (words: string) => [...host.querySelectorAll("li")].find((item) => item.querySelector("[role=group]") && item.textContent!.includes(words))!;
const chosen = (words: string) => fact(words).querySelector('[aria-pressed="true"]')?.textContent;
/** Takes everything away, as someone does who only sees sums. Two of the seven ideas are wrong then. */
async function takeAll() {
  for (const row of host.querySelectorAll("li [role=group]")) await press(/Take away|Вычесть/, row);
}
async function solve(from: number) {
  for (const chapter of CHAPTERS.slice(from)) {
    await answer(freeAmount(chapter) / 100);
    await press(/Next story|The last check|See my yurt|Следующая история|Последняя проверка|Посмотреть мою юрту/);
  }
}

beforeAll(() => { (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true; });
beforeEach(() => { host = document.body.appendChild(document.createElement("div")); });
afterEach(() => { unmount(); host.remove(); localStorage.clear(); });

describe("a story", () => {
  it("plays the month out, rebuilds the wrong answer, and does not name the free amount before it is found", async () => {
    await show(<Course next="/demo" />);
    await press(/Only the stories/);
    expect(text()).toContain("Sneakers on sale");
    await answer("30 000");
    expect(text()).toContain("You spend 30,000 ₸. The month goes on.");
    expect(text()).toContain("Not enough money");
    expect(text()).toContain("Your 30,000 ₸ comes out if the facts are counted like this.");
    expect(chosen("phone plan")).toBe("Leave out");
    expect(chosen("Class trip")).toBe("Take away");
    expect(text()).not.toContain("25,500");
    await press(/Check again/);
    expect(text()).toContain("Not yet.");
    await press(/Take away/, fact("phone plan"));
    await press(/Check again/);
    expect(text()).toContain("25,500 ₸ is free to spend.");
    expect(text()).toContain("Not this month: 4,500 ₸ short.");
    expect(text()).toContain("You earned a part of your yurt");
    await press(/Next story/);
    expect(text()).toContain("Saturday with friends");
  });

  it("gives no part of the yurt for looking at the calculation, but a later story can still bring it", async () => {
    await show(<Course next="/demo" />);
    await press(/Only the stories/);
    await answer(45_000);
    expect(text()).toContain("2 payments were left without money");
    await press(/Show the calculation/);
    expect(text()).toContain("This part is still open");
    await press(/Next story/);
    await answer(8_500);
    expect(host.querySelector("aside")!.textContent).toContain("Kerege");
  });

  it("does not guess about an unknown number, takes zero, and needs an amount before it checks", async () => {
    await show(<Course next="/demo" />);
    await press(/Only the stories/);
    await press(/Certain/);
    expect(host.querySelector('[role="alert"]')!.textContent).toContain("Enter an amount first");
    await answer("abc");
    expect(host.querySelector('[role="alert"]')).not.toBeNull();
    await answer("0");
    expect(text()).toContain("0 ₸ is less than what is free.");
    expect(text()).toContain("we will not guess");
    expect(text()).toContain("some money is left over");
  });
});

describe("the course", () => {
  it("compares two checks, and the code a learner passes on holds the same result", async () => {
    await show(<Course next="/demo" />);
    await press(/14–17/);
    await press(/^Start/);
    await press(/^Done/);
    expect(host.querySelector('[role="alert"]')!.textContent).toContain("Still open: 7");
    await takeAll();
    await press(/^Done/);
    expect(host.querySelector('[role="alert"]')!.textContent).toContain("how sure you are");
    await press(/Certain/);
    await press(/^Done/);
    // Nothing says what was right: that would teach the second check.
    expect(text()).toContain("Story 1 of 7");
    await solve(0);
    expect(text()).toContain("Now without any hints");
    await takeAll();
    for (const row of host.querySelectorAll("li [role=group]")) if (/Dias|A customer/.test(row.getAttribute("aria-label")!)) await press(/Leave out/, row);
    await press(/Fairly sure/);
    await press(/^Done/);
    expect(text()).toContain("Your yurt is standing");
    expect(text()).toContain("5 → 6 of 7 ideas");
    expect(text()).toContain("Still without one: payments already made.");
    const { results } = readCodes(text());
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ age: 2, russian: false, firstTry: 7, before: { missed: ["expected", "paid"], sure: "certain" }, after: { missed: ["paid"], sure: "fairly" }, later: null });
  });

  it("goes on where it was left, and forgets everything when started again", async () => {
    await show(<Course next="/demo" />);
    await press(/Only the stories/);
    await answer(25_500);
    await press(/Next story/);
    await unmount();
    await show(<Course next="/demo" />);
    expect(text()).toContain("Story 2 of 7");
    await solve(1);
    expect(text()).toContain("Your yurt is standing");
    expect(text()).not.toContain("Your result as a code");
    await press(/A new situation/);
    await answer(1);
    await press(/Show the calculation/);
    await press(/Back to my yurt/);
    await press(/Start again/);
    expect(text()).toContain("Seven stories, one yurt");
    expect(localStorage.getItem("arqau-course-1")).toBeNull();
  });

  it("is wholly in Russian when Russian is chosen", async () => {
    await show(<Course next="/demo" />, "ru");
    noLatin();
    await press(/^Начать/);
    noLatin();
    await takeAll();
    await press(/Наугад/);
    await press(/^Готово/);
    for (const chapter of CHAPTERS) {
      await answer(chapter.start.amount / 100);
      noLatin();
      await press(/Показать расчёт/);
      noLatin();
      await press(/Следующая история|Последняя проверка/);
    }
    await takeAll();
    await press(/Точно верно/);
    await press(/^Готово/);
    noLatin();
    expect(decodeResult(text().match(/ARQ(-[0-9A-Z]{5}){3}/)![0])).toMatchObject({ russian: true, firstTry: 0 });
  });
});

describe("the first page", () => {
  it("lets a visitor play the first story", async () => {
    await show(<LearnLanding />);
    await press(/Buy them/);
    expect(text()).toContain("The month broke: one payment was left without money.");
    await press(/Choose again/);
    await press(/Not yet/);
    expect(text()).toContain("That number is the whole course.");
    await press(/25,500/);
    expect(text()).toContain("Nothing is missing.");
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
