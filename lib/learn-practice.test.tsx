import { act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import LearnPractice from "@/components/app/learn/LearnPractice";
import TeacherSheet from "@/components/app/learn/TeacherSheet";
import { LanguageProvider } from "@/lib/language-context";

vi.mock("next/navigation", () => ({ usePathname: () => "/learn" }));

let host: HTMLDivElement;
let unmount: () => void = () => {};
const text = () => host.textContent!.replace(/[\u00a0\u202f]/g, " ");

async function show(element: ReactElement, locale: "en" | "ru") {
  localStorage.setItem("arqau-locale", locale);
  const root = createRoot(host);
  unmount = () => act(() => root.unmount());
  await act(async () => root.render(<LanguageProvider>{element}</LanguageProvider>));
}
const practice = (locale: "en" | "ru") => show(<LearnPractice next="/demo" />, locale);

async function type(field: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
  Object.getOwnPropertyDescriptor(proto.prototype, "value")!.set!.call(field, value);
  await act(async () => { field.dispatchEvent(new Event("input", { bubbles: true })); });
}

async function press(name: RegExp, within: ParentNode = host) {
  const button = [...within.querySelectorAll("button")].find((item) => name.test(item.textContent!))!;
  await act(async () => { button.click(); });
}

async function answer(value: string, sure = /Fairly sure/) {
  await type(host.querySelector("input")!, value);
  await press(sure);
}

/** The row of a fact while the facts are being sorted. */
const fact = (words: string) => [...host.querySelectorAll("li")].find((item) => item.querySelector("[role=group]") && item.textContent!.includes(words))!;
const chosen = (words: string) => fact(words).querySelector('[aria-pressed="true"]')!.textContent;

beforeAll(() => { (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true; });
beforeEach(() => { host = document.body.appendChild(document.createElement("div")); });
afterEach(() => { unmount(); host.remove(); localStorage.clear(); });

describe("the practice", () => {
  it("rebuilds a wrong answer from the facts, and never shows the free amount before it is found or asked for", async () => {
    await practice("en");
    expect(text()).not.toContain("34,500");
    await answer("94 500");
    expect(text()).toContain("Your 94,500 ₸ comes out if the facts are counted like this.");
    expect(chosen("reserve")).toBe("Leave out");
    expect(chosen("already spent")).toBe("Take away");
    expect(host.querySelector("output")!.textContent).toMatch(/94,500/);
    expect(text()).not.toContain("34,500");
    await press(/Take away/, fact("reserve"));
    await press(/Check again/);
    expect(text()).toContain("That is right");
    expect(text()).toContain("34,500 ₸ is free to spend.");
  });

  it("asks again about what is still missing", async () => {
    await practice("en");
    await answer("182 000");
    expect(text()).toContain("This is what is left, not what is free.");
    for (const words of ["Utilities", "Food", "holiday"]) await press(/Take away/, fact(words));
    await press(/Check again/);
    expect(text()).toContain("Not yet.");
    expect(text()).toContain("The reserve.");
    expect(text()).not.toContain("Everyday costs do not stop today");
  });

  it("does not guess about an unknown number, takes zero, and needs an amount before it checks", async () => {
    await practice("en");
    await press(/Certain/);
    expect(host.querySelector('[role="alert"]')!.textContent).toContain("Enter an amount first");
    await answer("abc");
    expect(host.querySelector('[role="alert"]')).not.toBeNull();
    await answer("0");
    expect(text()).toContain("0 ₸ is less than what is free.");
    expect(text()).toContain("we will not guess");
    expect(chosen("Utilities")).toBe("Leave out");
  });

  it("counts first answers and how sure they were, then makes a new situation for what was missed", async () => {
    await practice("en");
    await answer("94 500", /Certain/);
    await press(/Show the calculation/);
    await press(/Next situation/);
    await answer("30 000", /A guess/);
    await press(/Next situation/);
    await answer("46 500"); // The money a friend promised is counted.
    expect(chosen("friend")).toBe("Add");
    await press(/Show the calculation/);
    expect(text()).toContain("the next pay is smaller by the same amount");
    await press(/See my results/);
    expect(text()).toContain("Right on the first try: 1 of 3");
    expect(text()).toContain("Missed at first, right in a later situation: The reserve.");
    expect(text()).toContain("Worth another look: Money that has not arrived.");
    expect(text()).toContain("You were certain, but something was missed. Situation: 1.");
    expect(text()).toContain("You called it a guess, and it was right. Situation: 2.");
    await press(/Practise what you missed/);
    expect(text()).toContain("Situation 4 of 4");
    await answer("1");
    await press(/Show the calculation/);
    await press(/See my results/);
    expect(text()).toContain("of 4");
    await press(/Start again/);
    expect(text()).toContain("Situation 1 of 3");
  });

  it("is wholly in Russian when Russian is chosen", async () => {
    const latin = () => expect(text().replaceAll("ARQAU", "")).not.toMatch(/[a-z]{2,}/i);
    await practice("ru");
    await answer("182 000", /Наугад/);
    latin();
    await press(/Показать расчёт/);
    expect(text()).toContain("Свободно можно потратить 34 500 ₸.");
    latin();
  });
});

describe("the page for teachers", () => {
  it("finds the idea a class misses most and asks the question for it", async () => {
    await show(<TeacherSheet />, "en");
    await type(host.querySelector("textarea")!, "94 500\n94500\n34,500\n182000\n77 777\nabc");
    expect(text()).toContain("1 of 5 found the free amount.");
    expect(text()).toContain("Not recognised: 1.");
    expect(text()).toContain("Not a number: 1.");
    expect(text()).toContain("The reserve3 of 5");
    expect(text()).toContain("Ask the class: A reserve helps only while nobody plans to spend it.");
  });

  it("shows an example for every situation, in Russian too", async () => {
    await show(<TeacherSheet />, "ru");
    for (const number of [1, 2, 3]) {
      await press(new RegExp(`Ситуация ${number}`));
      await press(/вымышленный класс/);
      expect(text()).toContain("3 из 12 нашли свободную сумму.");
      expect(text()).toContain("Не распознано: 1.");
    }
    expect(text().replaceAll("ARQAU", "")).not.toMatch(/[a-z]{2,}/i);
  });
});
