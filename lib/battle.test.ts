import { describe, expect, it } from "vitest";
import { type Battle, HEARTS, lieOf, newBattle, plan, starsOf, streak, strike, suspects } from "./battle";
import { CHAPTERS } from "./course";
import { freeAmount, IDEAS, patterns } from "./learn";
import { newSituation } from "./learnMore";

const [first] = CHAPTERS;

describe("a battle", () => {
  it("has every message once, then the lie, then the purchase", () => {
    for (const chapter of CHAPTERS) expect(plan(chapter, chapter.teaches).map(({ kind }) => kind)).toEqual([...chapter.facts.map(() => "card"), "lie", "wish"]);
  });

  it("the monster's number is one mistake in its own idea, in the stories and in the arena", () => {
    const battles = [...CHAPTERS.map((chapter) => [chapter, chapter.teaches] as const), ...IDEAS.flatMap((idea) => Array.from({ length: 60 }, (_, seed) => [newSituation([idea], seed), idea] as const))];
    let lies = 0;
    for (const [situation, idea] of battles) {
      const lie = lieOf(situation, idea);
      if (!lie) continue;
      lies++;
      expect(lie.amount).not.toBe(freeAmount(situation));
      expect(situation.facts[lie.index].idea).toBe(idea);
      expect(patterns(situation).some(({ answer }) => answer === lie.amount)).toBe(true);
      // Nothing else among the choices explains the number, so the question has one answer.
      const choices = suspects(situation, lie.index);
      expect(choices).toContain(lie.index);
      expect(choices.length).toBeLessThanOrEqual(4);
      expect(choices.filter((at) => situation.facts[at].amount === Math.abs(lie.amount - freeAmount(situation)))).toEqual([lie.index]);
    }
    expect(lies).toBeGreaterThan(300);
  });

  it("brings a missed message back after the others and counts it once", () => {
    let battle: Battle = strike(newBattle(first, "bills"), first, false);
    expect(battle).toMatchObject({ hearts: HEARTS - 1, missed: ["bills"], aside: [] });
    expect(battle.queue.map((blow) => (blow.kind === "card" ? blow.index : blow.kind))).toEqual([1, 0, "lie", "wish"]);
    battle = strike(strike(battle, first, true), first, false);
    expect(battle).toMatchObject({ hearts: 1, missed: ["bills"], aside: [1] });
    for (let turn = 0; turn < 3; turn++) battle = strike(battle, first, true);
    expect(battle).toMatchObject({ queue: [], hearts: 1, aside: [1, 0] });
    expect(starsOf(battle)).toBe(1);
  });
});

it("a streak counts days in a row and survives until the end of the next day", () => {
  expect(streak([], "2027-01-01")).toBe(0);
  expect(streak(["2026-12-30", "2026-12-31", "2027-01-01"], "2027-01-01")).toBe(3);
  expect(streak(["2026-12-30", "2026-12-31"], "2027-01-01")).toBe(2);
  expect(streak(["2026-12-30"], "2027-01-01")).toBe(0);
});
