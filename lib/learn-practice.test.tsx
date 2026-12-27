import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import LearnPractice from "@/components/app/LearnPractice";
import { LanguageProvider } from "@/lib/language-context";

vi.mock("next/navigation", () => ({ usePathname: () => "/learn" }));

let host: HTMLDivElement;
let unmount: () => void = () => {};
const text = () => host.textContent!.replace(/[\u00a0\u202f]/g, " ");

async function show(locale: "en" | "ru") {
  localStorage.setItem("arqau-locale", locale);
  const root = createRoot(host);
  unmount = () => act(() => root.unmount());
  await act(async () => root.render(<LanguageProvider><LearnPractice next="/demo" /></LanguageProvider>));
}

async function answer(value: string) {
  const input = host.querySelector("input")!;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
  await act(async () => { input.dispatchEvent(new Event("input", { bubbles: true })); });
  await act(async () => { host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
}

async function press(name: RegExp) {
  const button = [...host.querySelectorAll("button")].find((item) => name.test(item.textContent!))!;
  await act(async () => { button.click(); });
}

beforeAll(() => { (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true; });
beforeEach(() => { host = document.body.appendChild(document.createElement("div")); });
afterEach(() => { unmount(); host.remove(); localStorage.clear(); });

describe("the practice", () => {
  it("never shows the free amount before it is found or asked for", async () => {
    await show("en");
    expect(text()).not.toContain("34,500");
    expect(text()).not.toContain("Show the calculation");
    await answer("182 000");
    expect(text()).toContain("This is what is left, not what is free.");
    expect(text()).not.toContain("34,500");
    await press(/Show the calculation/);
    expect(text()).toContain("34,500 ₸ is free to spend.");
  });

  it("does not guess when a number matches no known mistake, and takes zero as an answer", async () => {
    await show("en");
    await answer("77 777");
    expect(text()).toContain("77,777 ₸ is more than what is free.");
    expect(text()).toContain("we will not guess");
    await answer("0");
    expect(text()).toContain("0 ₸ is less than what is free.");
    await answer("abc");
    expect(host.querySelector('[role="alert"]')).not.toBeNull();
  });

  it("the results count first answers only, and start over cleanly", async () => {
    await show("en");
    await answer("94 500"); // The reserve is forgotten.
    expect(text()).toContain("The reserve.");
    await answer("34 500");
    expect(text()).toContain("That is right");
    await press(/Next situation/);
    await answer("30 000");
    await press(/Next situation/);
    await answer("46 500"); // The money a friend promised is counted.
    await press(/Show the calculation/);
    expect(text()).toContain("the next pay is smaller by the same amount");
    await press(/See my results/);
    expect(text()).toContain("Right on the first try: 1 of 3");
    expect(text()).toContain("Missed at first, right in a later situation: The reserve.");
    expect(text()).toContain("Worth another look: Money that has not arrived.");
    await press(/Start again/);
    expect(text()).toContain("Situation 1 of 3");
  });

  it("is wholly in Russian when Russian is chosen", async () => {
    await show("ru");
    await answer("182 000");
    expect(text().replaceAll("ARQAU", "")).not.toMatch(/[a-z]{2,}/i);
    await press(/Показать расчёт/);
    expect(text()).toContain("Свободно можно потратить 34 500 ₸.");
    expect(text().replaceAll("ARQAU", "")).not.toMatch(/[a-z]{2,}/i);
  });
});
