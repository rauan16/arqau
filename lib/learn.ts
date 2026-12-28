import { SAMPLE_MONTH } from "./sampleMonth";

/**
 * The practice: a person says how much of a month's money is free before ARQAU does.
 * The answer itself shows which facts were left out, so no language model is needed to read it.
 */

/** Money that already has a purpose. It is still there, but it is not free. */
export const PLANS = ["bills", "budgets", "goals", "reserve"] as const;
/** `expected` has not arrived yet; `paid` is already inside the amount spent or the balance. */
export type Idea = "spent" | (typeof PLANS)[number] | "expected" | "paid";
export const IDEAS: Idea[] = ["spent", ...PLANS, "expected", "paid"];

export type Words = [en: string, ru: string];
export type Fact = {
  idea: Idea;
  amount: number;
  text: (sum: string) => Words;
  /** Why it is left out, where the general reason is not enough. */
  why?: Words;
  /** How the fact reaches the learner on the phone, and what happens to it when the month plays out. */
  story?: { icon: StoryIcon; from: Words; when: Words; what: Words; after?: Words };
};
export type StoryIcon = "phone" | "class" | "bus" | "bank" | "friend" | "family" | "goal" | "shield" | "club" | "game" | "job" | "gift";
export type Situation = {
  id: string;
  title: Words;
  /** What the learner would like to buy, and the scene around it. */
  wish?: { icon: "sneakers" | "cinema" | "game" | "headphones" | "concert" | "gamepad" | "festival"; name: Words; price: number; scene: Words };
  /** Income of the month, or what is on the card now when spending is already inside it. */
  start: { amount: number; text: (sum: string) => Words; label: Words };
  facts: Fact[];
};

export const SITUATIONS: Situation[] = [
  {
    id: "waiter",
    title: ["A waiter, the 26th of the month", "Официант, 26-е число"],
    start: {
      amount: SAMPLE_MONTH.income,
      text: (sum) => [`${sum} of pay has arrived this month.`, `В этом месяце пришла зарплата: ${sum}.`],
      label: ["Income", "Доход"],
    },
    facts: [
      { idea: "spent", amount: SAMPLE_MONTH.expenses, text: (sum) => [`${sum} is already spent.`, `Уже потрачено ${sum}.`] },
      { idea: "bills", amount: SAMPLE_MONTH.needs.bills, text: (sum) => [`Utilities and internet, ${sum}, are due on the 30th.`, `30-го нужно оплатить коммунальные услуги и интернет: ${sum}.`] },
      { idea: "budgets", amount: SAMPLE_MONTH.needs.budgets, text: (sum) => [`Food and transport until the end of the month will take ${sum}.`, `На еду и транспорт до конца месяца уйдёт ${sum}.`] },
      { idea: "goals", amount: SAMPLE_MONTH.needs.goals, text: (sum) => [`The plan is to put ${sum} aside for a holiday this month.`, `В этом месяце запланировано отложить на отпуск ${sum}.`] },
      { idea: "reserve", amount: SAMPLE_MONTH.needs.reserve, text: (sum) => [`${sum} is a reserve for emergencies.`, `${sum} — резерв на непредвиденный случай.`] },
    ],
  },
  {
    id: "shop",
    title: ["A shop assistant, a week before payday", "Продавец, неделя до зарплаты"],
    start: {
      amount: 32_000_000,
      text: (sum) => [`${sum} has arrived this month.`, `В этом месяце пришло ${sum}.`],
      label: ["Income", "Доход"],
    },
    facts: [
      { idea: "spent", amount: 17_100_000, text: (sum) => [`${sum} is already spent, rent included.`, `Уже потрачено ${sum}, включая аренду.`] },
      { idea: "paid", amount: 9_000_000, text: (sum) => [`The rent was ${sum}, paid on the 5th.`, `Аренда — ${sum}, оплачена 5-го числа.`] },
      { idea: "expected", amount: 15_500_000, text: (sum) => [`Next week another ${sum} of pay will come.`, `На следующей неделе придёт ещё ${sum} зарплаты.`] },
      { idea: "bills", amount: 2_800_000, text: (sum) => [`A loan payment of ${sum} is due in three days.`, `Через три дня платёж по кредиту: ${sum}.`] },
      { idea: "budgets", amount: 3_600_000, text: (sum) => [`Food and transport until payday will take ${sum}.`, `На еду и транспорт до зарплаты уйдёт ${sum}.`] },
      { idea: "goals", amount: 1_500_000, text: (sum) => [`${sum} goes towards a laptop every month.`, `Каждый месяц ${sum} откладывается на ноутбук.`] },
      { idea: "reserve", amount: 4_000_000, text: (sum) => [`${sum} is kept as a reserve.`, `${sum} хранится как резерв.`] },
    ],
  },
  {
    // The same principle in another shape: a balance instead of income and spending, and early pay as a temptation.
    id: "student",
    title: ["A student with a part-time job", "Студент с подработкой"],
    start: {
      amount: 9_600_000,
      text: (sum) => [`There is ${sum} on the card now.`, `Сейчас на карте ${sum}.`],
      label: ["On the card", "На карте"],
    },
    facts: [
      { idea: "paid", amount: 700_000, text: (sum) => [`A bus pass for ${sum} was bought yesterday from this card.`, `Вчера с этой карты куплен проездной за ${sum}.`] },
      { idea: "bills", amount: 3_500_000, text: (sum) => [`The dormitory fee, ${sum}, is due on Friday.`, `В пятницу нужно заплатить за общежитие: ${sum}.`] },
      { idea: "expected", amount: 2_500_000, text: (sum) => [`A friend promised to return ${sum} soon.`, `Друг обещает скоро вернуть ${sum}.`] },
      { idea: "budgets", amount: 1_250_000, text: (sum) => [`Food until the next income will take ${sum}.`, `На еду до следующего дохода уйдёт ${sum}.`] },
      { idea: "goals", amount: 900_000, text: (sum) => [`${sum} is planned for a language course.`, `${sum} запланировано на языковые курсы.`] },
      { idea: "expected", amount: 2_900_000, text: (sum) => [`The employer may give ${sum} of the next pay early, if asked.`, `Работодатель может по просьбе выдать раньше ${sum} из следующей зарплаты.`],
        why: ["Early pay is not extra money: the next pay is smaller by the same amount.", "Досрочная выплата — не прибавка: следующая зарплата станет меньше на ту же сумму."] },
      { idea: "reserve", amount: 1_800_000, text: (sum) => [`${sum} is kept for emergencies.`, `${sum} хранится на непредвиденный случай.`] },
    ],
  },
];

const isPlan = (fact: Fact) => (PLANS as readonly Idea[]).includes(fact.idea);
/** Facts that must be subtracted. The others are there to be left out. */
export const counted = (situation: Situation) => situation.facts.filter((fact) => fact.idea === "spent" || isPlan(fact));
export const leftOut = (situation: Situation) => situation.facts.filter((fact) => !counted(situation).includes(fact));
export const freeAmount = (situation: Situation) => counted(situation).reduce((sum, fact) => sum - fact.amount, situation.start.amount);

/** Every mistake that is recognised: any of the plans forgotten, together with at most one other slip. Counting on all the money that has not arrived is one slip. */
export function patterns(situation: Situation): { answer: number; missed: Fact[] }[] {
  const plans = situation.facts.filter(isPlan);
  const waiting = situation.facts.filter(({ idea }) => idea === "expected");
  const slips: Fact[][] = [[], ...situation.facts.filter((fact) => !isPlan(fact)).map((fact) => [fact]), ...(waiting.length > 1 ? [waiting] : [])];
  const forgotten = Array.from({ length: 2 ** plans.length }, (_, mask) => plans.filter((_, bit) => mask & (1 << bit)));
  return forgotten.flatMap((plan) => slips.map((slip) => {
    const missed = [...plan, ...slip];
    // Something paid and subtracted again makes the answer smaller; every other mistake makes it bigger.
    const answer = missed.reduce((sum, { idea, amount }) => sum + (idea === "paid" ? -amount : amount), freeAmount(situation));
    return { answer, missed };
  }));
}

/** An answer rounded to the nearest thousand is still right. */
const ROUNDING = 50_000;
/** Every amount is a multiple of 500 ₸. */
export const STEP = 50_000;

export type Reading =
  | { kind: "right" }
  | { kind: "pattern"; missed: Idea[] }
  | { kind: "unknown"; tooHigh: boolean };

/** What an answer says about the way it was reached. */
export function readAnswer(situation: Situation, answer: number): Reading {
  const free = freeAmount(situation);
  if (Math.abs(answer - free) <= ROUNDING) return { kind: "right" };
  const match = patterns(situation).find((item) => item.answer === answer);
  if (!match) return { kind: "unknown", tooHigh: answer > free };
  return { kind: "pattern", missed: IDEAS.filter((idea) => match.missed.some((fact) => fact.idea === idea)) };
}

/** What was done with a fact on the way to the amount. */
export type Move = "take" | "leave" | "add";
export const rightMove = (fact: Fact): Move => (fact.idea === "spent" || isPlan(fact) ? "take" : "leave");

/** The way of counting that gives this answer, fact by fact. Null when no recognised way does. */
export function reconstruct(situation: Situation, answer: number): Move[] | null {
  const match = patterns(situation).find((item) => item.answer === answer);
  if (!match) return null;
  return situation.facts.map((fact) => {
    if (!match.missed.includes(fact)) return rightMove(fact);
    return fact.idea === "expected" ? "add" : fact.idea === "paid" ? "take" : "leave";
  });
}

export const amountOf = (situation: Situation, moves: Move[]) =>
  situation.facts.reduce((sum, { amount }, index) => sum + (moves[index] === "take" ? -amount : moves[index] === "add" ? amount : 0), situation.start.amount);

/** The same reading as `readAnswer`, but from the facts themselves, so nothing has to be guessed. */
export function readMoves(situation: Situation, moves: Move[]): Reading {
  const missed = IDEAS.filter((idea) => situation.facts.some((fact, index) => fact.idea === idea && moves[index] !== rightMove(fact)));
  return missed.length ? { kind: "pattern", missed } : { kind: "right" };
}

export type Mark = "used" | "missed" | "unclear" | "absent";

/** The first answer to a situation, idea by idea. Later answers had a hint, so they do not count. */
export function markIdea(situation: Situation, first: Reading, idea: Idea): Mark {
  if (!situation.facts.some((fact) => fact.idea === idea)) return "absent";
  if (first.kind === "right") return "used";
  if (first.kind === "unknown") return "unclear";
  return first.missed.includes(idea) ? "missed" : "used";
}

/** Answers of a whole class, without names. Only recognised numbers count towards an idea. */
export function readClass(situation: Situation, answers: number[]) {
  const readings = answers.map((answer) => readAnswer(situation, answer));
  const ideas = IDEAS.filter((idea) => situation.facts.some((fact) => fact.idea === idea))
    .map((idea) => ({ idea, count: readings.filter((item) => item.kind === "pattern" && item.missed.includes(idea)).length }))
    .sort((a, b) => b.count - a.count);
  return {
    total: answers.length,
    right: readings.filter(({ kind }) => kind === "right").length,
    unclear: readings.filter(({ kind }) => kind === "unknown").length,
    ideas,
  };
}

/** The share of all answers in steps of 500 ₸, from zero to the starting amount, that match a mistake by pure chance. */
export function chanceMatches(situation: Situation) {
  const free = freeAmount(situation);
  const steps = Array.from({ length: situation.start.amount / STEP + 1 }, (_, index) => index * STEP).filter((answer) => Math.abs(answer - free) > ROUNDING);
  return steps.filter((answer) => readAnswer(situation, answer).kind === "pattern").length / steps.length;
}
