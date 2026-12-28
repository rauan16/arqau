import { describe, expect, it } from "vitest";
import { CHAPTERS, CHECKS, checkResult, pieces, playMonth, type Progress } from "./course";
import { chanceMatches, counted, freeAmount, IDEAS, patterns, rightMove, type Situation } from "./learn";
import { isReadable } from "./learnMore";
import { decodeResult, encodeResult, readCodes, type Result, resultOf, score, summarise, toCsv } from "./resultCode";

const tenge = (value: number) => value * 100;

describe("the stories", () => {
  it("each bring one new idea, and all seven are covered", () => {
    expect(new Set(CHAPTERS.map(({ teaches }) => teaches))).toEqual(new Set(IDEAS));
    CHAPTERS.forEach(({ teaches, facts }, index) => {
      const known = CHAPTERS.slice(0, index + 1).map((chapter) => chapter.teaches);
      expect(facts.some(({ idea }) => idea === teaches)).toBe(true);
      expect(facts.every(({ idea }) => known.includes(idea))).toBe(true);
    });
  });

  it.each(CHAPTERS)("$id: every recognised mistake has its own number", (chapter) => {
    expect(isReadable(chapter)).toBe(true);
    expect(freeAmount(chapter)).toBeGreaterThan(0);
  });

  it("have the free amounts and the endings that the texts promise", () => {
    expect(CHAPTERS.map(freeAmount)).toEqual([25_500, 8_500, 8_000, 7_500, 16_000, 23_000, 21_500].map(tenge));
    expect(CHAPTERS.map((chapter) => chapter.wish.price <= freeAmount(chapter))).toEqual([false, false, true, false, false, false, true]);
  });

  it("know how often a random number looks like a mistake", () => {
    // Quoted in docs/LEARNING_METHOD.md.
    expect(CHAPTERS.map((chapter) => Math.round(chanceMatches(chapter) * 100))).toMatchInlineSnapshot(`
      [
        3,
        7,
        20,
        10,
        7,
        13,
        26,
      ]
    `);
  });

  it("the two checks have the same shape: every idea once, never in the same order", () => {
    for (const check of CHECKS) expect(new Set(check.facts.map(({ idea }) => idea)).size).toBe(7);
    expect(CHECKS.map(({ facts }) => facts.length)).toEqual([7, 7]);
    expect(CHECKS[0].facts.map(({ idea }) => idea)).not.toEqual(CHECKS[1].facts.map(({ idea }) => idea));
    for (const check of CHECKS) expect(freeAmount(check)).toBeGreaterThan(0);
  });
});

describe("the month that plays out", () => {
  it.each(CHAPTERS)("$id: the right answer pays for everything and leaves nothing, a higher one does not", (chapter) => {
    const lines = playMonth(chapter, freeAmount(chapter));
    expect(lines.every(({ ok }) => ok)).toBe(true);
    expect(lines.at(-1)!.left).toBe(0);
    expect(lines.filter(({ kind }) => kind === "pay")).toHaveLength(counted(chapter).filter(({ idea }) => idea !== "spent").length);
    for (const { answer } of patterns(chapter).filter((item) => item.answer > freeAmount(chapter))) expect(playMonth(chapter, answer).some(({ ok }) => !ok)).toBe(true);
  });

  it("stops a payment that is larger than the balance", () => {
    const lines = playMonth(CHAPTERS[3], tenge(26_000));
    expect(lines[0]).toMatchObject({ kind: "spend", ok: false });
    expect(lines.slice(1).every(({ kind }) => kind === "wait")).toBe(true);
  });
});

const nothing = { chapters: [], after: null, extra: [], later: null };
describe("the parts of the yurt", () => {
  const found = { missed: [], unclear: false, found: true };
  const shown = { missed: ["bills" as const], unclear: false, found: false };
  it("are earned by finding an idea, not by looking at the calculation", () => {
    expect(pieces({ ...nothing, chapters: [found] }).bills).toBe("plain");
    expect(pieces({ ...nothing, chapters: [shown] }).bills).toBe("none");
    expect(pieces({ ...nothing, chapters: [shown, found] })).toMatchObject({ bills: "plain", budgets: "plain", goals: "none" });
  });
  it("get their ornament when the idea is right again without a hint", () => {
    const chapters = CHAPTERS.map(() => found);
    expect(pieces({ ...nothing, chapters, after: { missed: ["reserve"], sure: "certain" } })).toMatchObject({ bills: "gold", reserve: "plain" });
    expect(pieces({ ...nothing, chapters, extra: [{ ideas: ["reserve"], missed: [] }] })).toMatchObject({ reserve: "gold", bills: "plain" });
  });
});

describe("the result code", () => {
  const result: Result = {
    version: 2, id: 765_432, form: 1, russian: true, age: 2, firstTry: 4,
    before: { missed: ["reserve", "expected", "paid"], sure: "certain" }, after: { missed: ["expected"], sure: "fairly" }, later: null,
  };

  it("gives back everything that was put in", () => {
    const later = { missed: ["paid" as const], sure: "guess" as const, days: 7 };
    for (const item of [result, { ...result, version: 1 as const }, { ...result, id: 0, form: 0 as const, russian: false, later }, { ...result, id: 2 ** 20 - 1, firstTry: 7 }]) {
      expect(encodeResult(item)).toMatch(/^ARQ(-[0-9A-HJKMNP-TV-Z]{5}){3}$/);
      expect(decodeResult(encodeResult(item))).toEqual(item);
    }
  });

  it("notices almost every wrong letter", () => {
    const code = encodeResult(result);
    let noticed = 0, tried = 0;
    for (let at = 4; at < code.length; at++) {
      if (code[at] === "-") continue;
      for (const letter of "0123456789ABCDEFGHJKMNPQRSTVWXYZ") {
        if (letter === code[at]) continue;
        tried++;
        const read = decodeResult(code.slice(0, at) + letter + code.slice(at + 1));
        if (!read || JSON.stringify(read) === JSON.stringify(result)) noticed++;
      }
    }
    expect(noticed / tried).toBeGreaterThan(0.99);
  });

  it("is found in a pasted chat, once per learner", () => {
    const second = { ...result, id: 5 };
    const chat = `[28.12, 14:05] A: my result ${encodeResult(result)}\n[28.12] B: ${encodeResult(second).toLowerCase()}!\nagain ${encodeResult(result)} ARQ-AAAAA-AAAAA-AAAAA`;
    const read = readCodes(chat);
    expect(read).toMatchObject({ broken: 1, repeated: 1 });
    expect(read.results).toEqual([result, second]);
  });

  it("is summed up for a class and written as a table", () => {
    const worse: Result = { ...result, id: 9, before: { missed: [], sure: "certain" }, after: { missed: ["paid"], sure: "certain" } };
    const summary = summarise([result, worse]);
    expect(summary).toMatchObject({ total: 2, before: 5.5, after: 6, better: 1, same: 0, worse: 1, sureAndWrong: [1, 1] });
    expect(summary.ideas.find(({ idea }) => idea === "reserve")).toEqual({ idea: "reserve", before: 1, after: 2 });
    const [head, row] = toCsv([result, worse]).split("\n");
    expect(row.split(",")).toHaveLength(head.split(",").length);
    expect(row).toContain("765432,2,14_17,ru,B,4,certain,6,fairly,4");
  });

  it("does not exist without a check before", () => {
    const progress: Progress = { id: 1, form: 0, age: 0, checks: false, before: null, chapters: [], after: null, extra: [], finishedAt: 1, later: null };
    expect(resultOf(progress, false)).toBeNull();
  });
});

it("a check is read fact by fact", () => {
  const check: Situation = CHECKS[0];
  const right = check.facts.map(rightMove);
  expect(checkResult(check, right, "certain")).toEqual({ missed: [], sure: "certain" });
  const counted = checkResult(check, right.map((move, index) => (check.facts[index].idea === "expected" ? "add" : move)), "guess");
  expect(counted.missed).toEqual(["expected"]);
  expect(score(counted)).toBe(6);
});
