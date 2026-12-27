import { describe, expect, it } from "vitest";
import { freeAmount, markIdea, patterns, readAnswer, SITUATIONS } from "./learn";
import { SAMPLE_SAFE_TO_SPEND } from "./sampleMonth";

const [waiter, shop, student] = SITUATIONS;
const tenge = (value: number) => value * 100;

describe("the situations", () => {
  it("have the expected free amounts, the first one from the product's own sample month", () => {
    expect(freeAmount(waiter)).toBe(SAMPLE_SAFE_TO_SPEND);
    expect(SITUATIONS.map(freeAmount)).toEqual([34_500, 30_000, 21_500].map(tenge));
  });

  it.each(SITUATIONS)("$id: an answer never fits two different mistakes, nor a mistake and the right amount", (situation) => {
    const answers = patterns(situation).map(({ answer }) => answer);
    expect(new Set(answers).size).toBe(answers.length);
    for (const { answer, missed } of patterns(situation)) {
      expect(readAnswer(situation, answer).kind).toBe(missed.length ? "pattern" : "right");
    }
  });
});

describe("reading an answer", () => {
  it("recognises what was left out", () => {
    expect(readAnswer(waiter, tenge(182_000))).toEqual({ kind: "pattern", missed: ["bills", "budgets", "goals", "reserve"] });
    expect(readAnswer(waiter, tenge(94_500))).toEqual({ kind: "pattern", missed: ["reserve"] });
    expect(readAnswer(waiter, tenge(257_500))).toEqual({ kind: "pattern", missed: ["spent"] });
  });

  it("recognises money that has not arrived and a payment counted twice", () => {
    expect(readAnswer(shop, tenge(185_000))).toEqual({ kind: "pattern", missed: ["expected"] });
    expect(readAnswer(student, tenge(51_500))).toEqual({ kind: "pattern", missed: ["expected"] });
    expect(readAnswer(student, tenge(14_500))).toEqual({ kind: "pattern", missed: ["paid"] });
  });

  it("accepts rounding and does not guess about other numbers", () => {
    expect(readAnswer(waiter, tenge(35_000))).toEqual({ kind: "right" });
    expect(readAnswer(waiter, tenge(36_000))).toEqual({ kind: "unknown", tooHigh: true });
    expect(readAnswer(waiter, tenge(1_000))).toEqual({ kind: "unknown", tooHigh: false });
  });
});

it("marks ideas only where the answer shows them", () => {
  const forgotReserve = readAnswer(waiter, tenge(94_500));
  expect(markIdea(waiter, forgotReserve, "reserve")).toBe("missed");
  expect(markIdea(waiter, forgotReserve, "bills")).toBe("used");
  expect(markIdea(waiter, forgotReserve, "expected")).toBe("absent");
  expect(markIdea(waiter, readAnswer(waiter, tenge(1_000)), "bills")).toBe("unclear");
  expect(markIdea(student, { kind: "right" }, "spent")).toBe("absent");
});
