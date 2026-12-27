import { describe, expect, it } from "vitest";
import { amountOf, chanceMatches, freeAmount, type Idea, IDEAS, patterns, readAnswer, readClass, readMoves, reconstruct, rightMove, SITUATIONS } from "./learn";
import { isReadable, newSituation } from "./learnMore";

const tenge = (value: number) => value * 100;

describe("new situations", () => {
  it("700 of them: every recognised mistake has its own answer, and the missed idea comes twice", () => {
    for (let seed = 0; seed < 700; seed++) {
      const idea = IDEAS[seed % IDEAS.length];
      const situation = newSituation([idea], seed);
      expect(isReadable(situation)).toBe(true);
      expect(freeAmount(situation)).toBeGreaterThanOrEqual(tenge(8_000));
      expect(situation.facts.filter((fact) => fact.idea === idea)).toHaveLength(idea === "spent" ? 1 : 2);
      expect([situation.start, ...situation.facts].every(({ amount }) => amount > 0 && amount % tenge(500) === 0)).toBe(true);
    }
  });

  it("are the same for the same seed and work with nothing missed", () => {
    const amounts = (focus: Idea[], seed: number) => newSituation(focus, seed).facts.map(({ amount }) => amount);
    expect(amounts(["bills"], 7)).toEqual(amounts(["bills"], 7));
    expect(amounts([], 7).length).toBeGreaterThanOrEqual(6);
  });
});

describe("the way an answer was reached", () => {
  it.each(SITUATIONS)("$id: rebuilding any recognised answer gives that answer and the same reading", (situation) => {
    for (const { answer } of patterns(situation)) {
      const moves = reconstruct(situation, answer)!;
      expect(amountOf(situation, moves)).toBe(answer);
      expect(readMoves(situation, moves)).toEqual(readAnswer(situation, answer));
    }
    expect(reconstruct(situation, 1)).toBeNull();
    expect(amountOf(situation, situation.facts.map(rightMove))).toBe(freeAmount(situation));
  });

  it("how often a random number is taken for a mistake is known", () => {
    // Quoted in docs/LEARNING_METHOD.md.
    expect(SITUATIONS.map((situation) => Math.round(chanceMatches(situation) * 1000) / 10)).toEqual([3.8, 8.6, 27.4]);
  });
});

it("a class is counted by idea, and unknown numbers stay apart", () => {
  const result = readClass(SITUATIONS[0], [34_500, 35_000, 94_500, 94_500, 182_000, 77_777].map(tenge));
  expect(result).toMatchObject({ total: 6, right: 2, unclear: 1 });
  expect(result.ideas[0]).toEqual({ idea: "reserve", count: 3 });
  expect(result.ideas.find(({ idea }) => idea === "bills")!.count).toBe(1);
});
