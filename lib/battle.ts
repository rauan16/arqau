import { type Fact, freeAmount, type Idea, type Move, rightMove, type Situation } from "./learn";

/**
 * A battle with one monster. Each monster is one mistake in thinking about money.
 * The learner decides what to do with each amount, then finds what the monster hides, then decides whether to buy.
 */

export const HEARTS = 3;

export type Blow = { kind: "card"; index: number } | { kind: "lie" } | { kind: "wish" };

/** The amount a monster names as free: everything counted rightly except one fact of its own idea. */
export function lieOf(situation: Situation, idea: Idea): { amount: number; index: number } | null {
  const index = situation.facts.findIndex((fact) => fact.idea === idea);
  if (index < 0) return null;
  const { amount } = situation.facts[index];
  const said = freeAmount(situation) + (idea === "paid" ? -amount : amount);
  return said > 0 ? { amount: said, index } : null;
}

/** Up to four things the monster could have meddled with, the right one among them, in the order they came. No other has the same sum, or the question would have two answers. */
export function suspects(situation: Situation, index: number) {
  const others = situation.facts.map((_, at) => at).filter((at) => at !== index && situation.facts[at].amount !== situation.facts[index].amount).slice(0, 3);
  return [...others, index].sort((a, b) => a - b);
}

export const plan = (situation: Situation, idea: Idea): Blow[] => [
  ...situation.facts.map((_, index) => ({ kind: "card" as const, index })),
  ...(lieOf(situation, idea) ? [{ kind: "lie" as const }] : []),
  ...(situation.wish ? [{ kind: "wish" as const }] : []),
];

export type Battle = {
  /** What is still to be done. A card that was wrong comes back after the other cards. */
  queue: Blow[];
  hearts: number;
  /** Facts whose amount has been put aside. */
  aside: number[];
  /** Ideas whose first card was wrong. Later tries had a hint, so they do not count. */
  missed: Idea[];
  /** Cards that were wrong once: they are not judged a second time. */
  seen: number[];
  /** Right answers in a row. */
  row: number;
};

export const newBattle = (situation: Situation, idea: Idea): Battle => ({ queue: plan(situation, idea), hearts: HEARTS, aside: [], missed: [], seen: [], row: 0 });

export function strike(battle: Battle, situation: Situation, right: boolean): Battle {
  const [blow, ...rest] = battle.queue;
  if (!right) {
    const hurt = { ...battle, hearts: battle.hearts - 1, row: 0 };
    if (blow.kind !== "card") return hurt;
    const { idea } = situation.facts[blow.index];
    const cards = rest.filter(({ kind }) => kind === "card");
    return {
      ...hurt, seen: [...battle.seen, blow.index],
      queue: [...cards, blow, ...rest.filter(({ kind }) => kind !== "card")],
      missed: battle.seen.includes(blow.index) || battle.missed.includes(idea) ? battle.missed : [...battle.missed, idea],
    };
  }
  const aside = blow.kind === "card" && rightMove(situation.facts[blow.index]) === "take" ? [...battle.aside, blow.index] : battle.aside;
  return { ...battle, queue: rest, aside, row: battle.row + 1 };
}

export const judge = (fact: Fact, move: Move) => rightMove(fact) === move;
/** One star for winning, one more for each heart that is still whole. */
export const starsOf = ({ hearts }: Pick<Battle, "hearts">) => Math.max(1, hearts);

/** Days in a row with at least one battle, counted back from today or yesterday. */
export function streak(days: string[], today: string) {
  const at = (day: string) => Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
  const played = new Set(days.map(at));
  let day = at(today);
  if (!played.has(day)) day--;
  let count = 0;
  while (played.has(day)) { count++; day--; }
  return count;
}
