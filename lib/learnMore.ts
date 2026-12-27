import { type Fact, freeAmount, type Idea, patterns, type Situation, STEP } from "./learn";

/**
 * New situations for the ideas a person has missed. Such an idea comes twice, in two different forms.
 * A set of amounts is used only if every recognised mistake still gives its own answer.
 */

type Kind = { from: number; to: number; text: Fact["text"]; why?: Fact["why"] };

const KINDS: Record<Exclude<Idea, "spent">, Kind[]> = {
  bills: [
    { from: 6_000, to: 15_000, text: (sum) => [`The phone and internet bill, ${sum}, comes tomorrow.`, `Завтра придёт счёт за телефон и интернет: ${sum}.`] },
    { from: 18_000, to: 45_000, text: (sum) => [`An instalment of ${sum} is due on Monday.`, `В понедельник платёж по рассрочке: ${sum}.`] },
    { from: 15_000, to: 35_000, text: (sum) => [`Heating and water, ${sum}, are not paid yet.`, `Отопление и вода, ${sum}, ещё не оплачены.`] },
  ],
  budgets: [
    { from: 12_000, to: 30_000, text: (sum) => [`Groceries until the next income will take ${sum}.`, `На продукты до следующего дохода уйдёт ${sum}.`] },
    { from: 4_000, to: 11_000, text: (sum) => [`Getting to work until then costs ${sum}.`, `Дорога на работу до этого дня обойдётся в ${sum}.`] },
    { from: 5_000, to: 14_000, text: (sum) => [`Medicine that is taken every day will need ${sum}.`, `На лекарства, которые нужны каждый день, понадобится ${sum}.`] },
  ],
  goals: [
    { from: 8_000, to: 20_000, text: (sum) => [`${sum} a month goes towards a course.`, `Каждый месяц ${sum} откладывается на курсы.`] },
    { from: 6_000, to: 18_000, text: (sum) => [`The plan is to add ${sum} to savings for a trip home.`, `По плану нужно добавить ${sum} к накоплениям на поездку домой.`] },
  ],
  reserve: [
    { from: 15_000, to: 40_000, text: (sum) => [`${sum} is there in case of illness.`, `${sum} лежит на случай болезни.`] },
    { from: 8_000, to: 22_000, text: (sum) => [`${sum} is kept in case the phone breaks: it is needed for work.`, `${sum} хранится на случай, если сломается телефон: он нужен для работы.`] },
  ],
  expected: [
    { from: 20_000, to: 60_000, text: (sum) => [`A client says they will pay ${sum} on Friday.`, `Клиент говорит, что заплатит ${sum} в пятницу.`] },
    { from: 15_000, to: 40_000, text: (sum) => [`A bonus of ${sum} may come next month.`, `В следующем месяце может прийти премия: ${sum}.`] },
    {
      from: 20_000, to: 50_000, text: (sum) => [`${sum} of the next pay can be requested early.`, `Из следующей зарплаты можно запросить досрочно ${sum}.`],
      why: ["Early pay is not extra money: the next pay is smaller by the same amount.", "Досрочная выплата — не прибавка: следующая зарплата станет меньше на ту же сумму."],
    },
  ],
  paid: [
    { from: 5_000, to: 16_000, text: (sum) => [`Shoes for ${sum} were paid for this morning.`, `Утром оплачена обувь: ${sum}.`] },
    { from: 10_000, to: 30_000, text: (sum) => [`Electricity, ${sum}, was paid last week.`, `Электричество, ${sum}, оплачено на прошлой неделе.`] },
  ],
};

const PEOPLE: Situation["title"][] = [
  ["A courier, ten days before the next pay", "Курьер, десять дней до выплаты"],
  ["A nurse after a night shift", "Медсестра после ночной смены"],
  ["A designer who works for clients", "Дизайнер, работает с заказчиками"],
  ["A cook in a small cafe", "Повар в небольшом кафе"],
];

/** Mulberry32: the same seed always gives the same situation, so a test can walk through thousands. */
function randomFrom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export function newSituation(focus: Idea[], seed: number): Situation {
  const random = randomFrom(seed);
  const amount = (from: number, to: number) => Math.round((from + random() * (to - from)) / (STEP / 100)) * STEP;
  const shuffle = <T,>(items: T[]) => items.map((item) => ({ item, key: random() })).sort((a, b) => a.key - b.key).map(({ item }) => item);
  const twice = shuffle(focus.filter((idea) => idea !== "spent"))[0];
  const title = shuffle(PEOPLE)[0];
  const kinds = (Object.keys(KINDS) as (keyof typeof KINDS)[]).flatMap((idea) => shuffle(KINDS[idea]).slice(0, idea === twice ? 2 : 1).map((kind) => ({ idea, kind })));
  const income = focus.includes("spent") || random() < 0.4;

  for (;;) {
    const facts: Fact[] = kinds.map(({ idea, kind }) => ({ idea, amount: amount(kind.from, kind.to), text: kind.text, ...(kind.why && { why: kind.why }) }));
    const plans = facts.filter(({ idea }) => idea !== "expected" && idea !== "paid").reduce((sum, fact) => sum + fact.amount, 0);
    const paid = facts.filter(({ idea }) => idea === "paid").reduce((sum, fact) => sum + fact.amount, 0);
    // What was paid is a part of what was spent, so spending is always larger.
    const spent = income ? paid + amount(60_000, 140_000) : 0;
    const situation: Situation = {
      id: `more-${seed}`,
      title,
      start: income
        ? { amount: plans + spent + amount(8_000, 45_000), text: (sum) => [`${sum} has arrived this month.`, `В этом месяце пришло ${sum}.`], label: ["Income", "Доход"] }
        : { amount: plans + amount(8_000, 45_000), text: (sum) => [`There is ${sum} on the card now.`, `Сейчас на карте ${sum}.`], label: ["On the card", "На карте"] },
      facts: [
        ...(income ? [{ idea: "spent" as const, amount: spent, text: (sum: string): [string, string] => [`${sum} of it is already spent, everything paid so far included.`, `Из них уже потрачено ${sum}, включая всё, что оплачено.`] }] : []),
        ...shuffle(facts),
      ],
    };
    if (isReadable(situation)) return situation;
  }
}

/** Every recognised mistake has its own answer, and none is so close to the right one that rounding hides it. */
export function isReadable(situation: Situation) {
  const wrong = patterns(situation).filter(({ missed }) => missed.length).map(({ answer }) => answer);
  return new Set(wrong).size === wrong.length && wrong.every((answer) => Math.abs(answer - freeAmount(situation)) > STEP);
}
