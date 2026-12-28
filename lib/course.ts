import { amountOf, type Fact, type Idea, IDEAS, type Move, rightMove, type Situation, type StoryIcon, type Words } from "./learn";

/**
 * The course: a check, seven stories from a teenager's month, and a second check of the same shape.
 * Every story brings one new idea and repeats earlier ones. Whoever uses an idea earns its part of the yurt.
 */

type Told = NonNullable<Fact["story"]>;
const tenge = (value: number) => value * 100;
const fact = (idea: Idea, amount: number, text: Fact["text"], icon: StoryIcon, from: Words, when: Words, what: Words, more: { after?: Words; why?: Words } = {}): Fact => {
  const story: Told = { icon, from, when, what, ...(more.after && { after: more.after }) };
  return { idea, amount: tenge(amount), text, story, ...(more.why && { why: more.why }) };
};
const onCard = (amount: number): Situation["start"] => ({
  amount: tenge(amount),
  text: (sum) => [`There is ${sum} on your card.`, `На твоей карте ${sum}.`],
  label: ["On the card", "На карте"],
});
const arrived = (amount: number): Situation["start"] => ({
  amount: tenge(amount),
  text: (sum) => [`${sum} has arrived this month.`, `В этом месяце пришло ${sum}.`],
  label: ["Arrived this month", "Пришло за месяц"],
});

const TODAY: Words = ["Today", "Сегодня"];
const TOMORROW: Words = ["Tomorrow", "Завтра"];
const BANK: Words = ["Bank", "Банк"];
const OPERATOR: Words = ["Mobile operator", "Мобильный оператор"];
const YOU: Words = ["Your own note", "Твоя заметка"];

export type Chapter = Situation & { teaches: Idea; wish: NonNullable<Situation["wish"]> };

export const CHAPTERS: Chapter[] = [
  {
    id: "sneakers",
    teaches: "bills",
    title: ["Sneakers on sale", "Кроссовки со скидкой"],
    wish: { icon: "sneakers", name: ["The sneakers", "Кроссовки"], price: tenge(30_000), scene: ["The sneakers you have wanted since summer are on sale until midnight.", "На кроссовки, которые нравятся тебе с лета, скидка до полуночи."] },
    start: onCard(45_000),
    facts: [
      fact("bills", 4_500, (sum) => [`Your phone plan renews tomorrow: ${sum}.`, `Завтра спишут за тариф: ${sum}.`], "phone", OPERATOR, TOMORROW, ["Phone plan", "Тариф"]),
      fact("bills", 15_000, (sum) => [`Class trip to the lakes: ${sum} each, by Friday.`, `Поездка класса на озёра: по ${sum}, сдать до пятницы.`], "class", ["Class chat", "Чат класса"], ["Friday", "Пятница"], ["Class trip", "Поездка класса"]),
    ],
  },
  {
    id: "cinema",
    teaches: "budgets",
    title: ["Saturday with friends", "Суббота с друзьями"],
    wish: { icon: "cinema", name: ["Cinema and burgers", "Кино и бургеры"], price: tenge(9_000), scene: ["Everyone is going to the cinema on Saturday, and for burgers after it.", "В субботу все идут в кино, а потом за бургерами."] },
    start: onCard(22_000),
    facts: [
      fact("bills", 6_000, (sum) => [`The dance club fee, ${sum}, is due on Thursday.`, `В четверг нужно оплатить танцевальный кружок: ${sum}.`], "club", ["Dance club", "Танцевальный кружок"], ["Thursday", "Четверг"], ["Dance club", "Кружок"]),
      fact("budgets", 7_500, (sum) => [`Lunches and buses until the next pocket money take ${sum}.`, `Обеды и автобус до следующих карманных денег: ${sum}.`], "bus", YOU, ["All week", "Вся неделя"], ["Lunches and buses", "Обеды и автобус"]),
    ],
  },
  {
    id: "game",
    teaches: "paid",
    title: ["One more battle pass", "Ещё один боевой пропуск"],
    wish: { icon: "game", name: ["The battle pass", "Боевой пропуск"], price: tenge(7_000), scene: ["A new season starts tonight, and your team already has the pass.", "Сегодня начинается новый сезон, и у твоей команды пропуск уже есть."] },
    start: onCard(18_500),
    facts: [
      fact("paid", 3_500, (sum) => [`Paid today from this card: ${sum} for a game top-up.`, `Сегодня с этой карты оплачено ${sum} за пополнение в игре.`], "bank", BANK, TODAY, ["Game top-up", "Пополнение в игре"]),
      fact("budgets", 6_000, (sum) => [`Lunches until the next pocket money take ${sum}.`, `Обеды до следующих карманных денег: ${sum}.`], "bus", YOU, ["All week", "Вся неделя"], ["Lunches", "Обеды"]),
      fact("bills", 4_500, (sum) => [`Your phone plan renews on Sunday: ${sum}.`, `В воскресенье спишут за тариф: ${sum}.`], "phone", OPERATOR, ["Sunday", "Воскресенье"], ["Phone plan", "Тариф"]),
    ],
  },
  {
    id: "friend",
    teaches: "expected",
    title: ["“I will pay you back”", "«Я верну»"],
    wish: { icon: "headphones", name: ["The headphones", "Наушники"], price: tenge(19_000), scene: ["The last pair of the headphones you like is waiting in the shop.", "В магазине осталась последняя пара наушников, которые тебе нравятся."] },
    start: onCard(16_000),
    facts: [
      fact("expected", 10_000, (sum) => [`Arman: “I will return your ${sum} on Monday, I promise!”`, `Арман: «Верну твои ${sum} в понедельник, обещаю!»`], "friend", ["Arman", "Арман"], ["Monday", "Понедельник"], ["Arman's debt", "Долг Армана"], { after: ["“Can it be next week?”", "«Можно на следующей неделе?»"] }),
      fact("bills", 3_000, (sum) => [`A present for Aliya from the class: ${sum} each, tomorrow.`, `Подарок Алие от класса: по ${sum}, завтра.`], "gift", ["Class chat", "Чат класса"], TOMORROW, ["Present for Aliya", "Подарок Алие"]),
      fact("budgets", 5_500, (sum) => [`Lunches and buses until the next pocket money take ${sum}.`, `Обеды и автобус до следующих карманных денег: ${sum}.`], "bus", YOU, ["All week", "Вся неделя"], ["Lunches and buses", "Обеды и автобус"]),
      fact("expected", 20_000, (sum) => [`Aunt Saule: “Your birthday is coming, I am going to send you ${sum}.”`, `Тётя Сауле: «Скоро твой день рождения, хочу отправить тебе ${sum}».`], "family", ["Aunt Saule", "Тётя Сауле"], ["Next month", "Следующий месяц"], ["Birthday money", "Деньги на день рождения"], {
        after: ["Your birthday is only next month", "День рождения только в следующем месяце"],
        why: ["a present that has not come is a nice surprise, not a balance.", "подарок, который ещё не пришёл, — приятный сюрприз, а не остаток на карте."],
      }),
    ],
  },
  {
    id: "bike",
    teaches: "goals",
    title: ["A concert or a bike", "Концерт или велосипед"],
    wish: { icon: "concert", name: ["The ticket", "Билет"], price: tenge(20_000), scene: ["Your favourite band is coming. You are also saving for a bike, and it is month four.", "Приезжает твоя любимая группа. А ещё ты копишь на велосипед, уже четвёртый месяц."] },
    start: onCard(52_000),
    facts: [
      fact("goals", 15_000, (sum) => [`Bike savings: this month's ${sum} is still on the card.`, `Копилка на велосипед: ${sum} за этот месяц ещё на карте.`], "goal", ["Savings plan", "План накоплений"], ["This month", "Этот месяц"], ["Bike savings", "Копилка на велосипед"]),
      fact("bills", 12_000, (sum) => [`The English course, ${sum}, is due on Wednesday.`, `В среду нужно оплатить курсы английского: ${sum}.`], "club", ["English course", "Курсы английского"], ["Wednesday", "Среда"], ["English course", "Английский"]),
      fact("budgets", 9_000, (sum) => [`Lunches and buses until the end of the month take ${sum}.`, `Обеды и автобус до конца месяца: ${sum}.`], "bus", YOU, ["All month", "Весь месяц"], ["Lunches and buses", "Обеды и автобус"]),
    ],
  },
  {
    id: "screen",
    teaches: "reserve",
    title: ["The cracked screen", "Разбитый экран"],
    wish: { icon: "gamepad", name: ["The gamepad", "Геймпад"], price: tenge(25_000), scene: ["A classmate is selling an almost new gamepad. There is plenty on the card.", "Одноклассник продаёт почти новый геймпад. На карте вроде бы хватает."] },
    start: onCard(60_000),
    facts: [
      fact("paid", 5_000, (sum) => [`Paid yesterday from this card: ${sum} for a haircut.`, `Вчера с этой карты оплачена стрижка: ${sum}.`], "bank", BANK, ["Yesterday", "Вчера"], ["Haircut", "Стрижка"]),
      fact("bills", 6_500, (sum) => [`Home internet is your part of the bills: ${sum} by Tuesday.`, `Домашний интернет оплачиваешь ты: ${sum} до вторника.`], "family", ["Mum", "Мама"], ["Tuesday", "Вторник"], ["Home internet", "Домашний интернет"]),
      fact("reserve", 20_000, (sum) => [`${sum} is “just in case”: do not touch.`, `${sum} — «на всякий случай», не трогать.`], "shield", YOU, ["One evening", "Однажды вечером"], ["The phone falls: a new screen", "Телефон падает: новый экран"]),
      fact("budgets", 10_500, (sum) => [`Lunches and buses until the end of the month take ${sum}.`, `Обеды и автобус до конца месяца: ${sum}.`], "bus", YOU, ["All month", "Весь месяц"], ["Lunches and buses", "Обеды и автобус"]),
    ],
  },
  {
    id: "first-pay",
    teaches: "spent",
    title: ["The first pay", "Первая зарплата"],
    wish: { icon: "festival", name: ["The festival pass", "Билет на фестиваль"], price: tenge(18_000), scene: ["Your first real pay, from evenings in a cafe. It feels like a lot of money.", "Твоя первая настоящая зарплата за вечера в кафе. Кажется, что денег очень много."] },
    start: arrived(120_000),
    facts: [
      fact("spent", 46_000, (sum) => [`${sum} of it is already spent, the shoes included.`, `Из них уже потрачено ${sum}, вместе с обувью.`], "bank", BANK, ["So far", "К этому дню"], ["Already spent", "Уже потрачено"]),
      fact("paid", 7_500, (sum) => [`Work shoes for ${sum}, paid on the 3rd.`, `Обувь для работы за ${sum} оплачена 3-го числа.`], "bank", BANK, ["The 3rd", "3-е число"], ["Work shoes", "Обувь для работы"]),
      fact("bills", 13_500, (sum) => [`The tutor is paid on Friday: ${sum}.`, `В пятницу нужно заплатить репетитору: ${sum}.`], "club", ["Maths tutor", "Репетитор"], ["Friday", "Пятница"], ["Tutor", "Репетитор"]),
      fact("expected", 30_000, (sum) => [`The cafe can give ${sum} of the next pay early, if you ask.`, `Кафе может по просьбе выдать раньше ${sum} из следующей зарплаты.`], "job", ["Cafe manager", "Менеджер кафе"], ["Next month", "Следующий месяц"], ["Early pay", "Досрочная выплата"], {
        after: ["The next pay would be smaller by the same amount", "Следующая зарплата стала бы меньше на ту же сумму"],
        why: ["early pay is not extra money: the next pay is smaller by the same amount.", "досрочная выплата — не прибавка: следующая зарплата станет меньше на ту же сумму."],
      }),
      fact("goals", 12_000, (sum) => [`Bike savings: ${sum} every month.`, `Копилка на велосипед: ${sum} каждый месяц.`], "goal", ["Savings plan", "План накоплений"], ["This month", "Этот месяц"], ["Bike savings", "Копилка на велосипед"]),
      fact("budgets", 17_000, (sum) => [`Food and buses until the next pay take ${sum}.`, `Еда и автобус до следующей зарплаты: ${sum}.`], "bus", YOU, ["Until payday", "До зарплаты"], ["Food and buses", "Еда и автобус"]),
      fact("reserve", 10_000, (sum) => [`${sum} is “just in case”, as after the cracked screen.`, `${sum} — «на всякий случай», как после разбитого экрана.`], "shield", YOU, ["One rainy day", "В один дождливый день"], ["A lost bus card and a taxi home", "Потерян проездной, такси домой"]),
    ],
  },
];

/** Two checks of the same shape: every idea once, each with its own story and figures. Which one comes first is random. */
export const CHECKS: [Situation, Situation] = [
  {
    id: "check-a",
    title: ["A month with a weekend job", "Месяц с подработкой по выходным"],
    start: arrived(150_000),
    facts: [
      { idea: "spent", amount: tenge(62_000), text: (sum) => [`${sum} of it is already spent, everything paid so far included.`, `Из них уже потрачено ${sum}, включая всё, что оплачено.`] },
      { idea: "bills", amount: tenge(16_000), text: (sum) => [`The programming course, ${sum}, is due on Thursday.`, `В четверг нужно оплатить курсы программирования: ${sum}.`] },
      { idea: "expected", amount: tenge(12_000), text: (sum) => [`Dias says he will return ${sum} next week.`, `Диас говорит, что вернёт ${sum} на следующей неделе.`] },
      { idea: "reserve", amount: tenge(15_000), text: (sum) => [`${sum} is kept in case something breaks.`, `${sum} отложено на случай, если что-то сломается.`] },
      { idea: "paid", amount: tenge(9_500), text: (sum) => [`A backpack for ${sum} was paid for on Monday.`, `В понедельник оплачен рюкзак за ${sum}.`] },
      { idea: "budgets", amount: tenge(14_500), text: (sum) => [`Lunches and buses until the next pay take ${sum}.`, `Обеды и автобус до следующей зарплаты: ${sum}.`] },
      { idea: "goals", amount: tenge(18_000), text: (sum) => [`${sum} a month goes towards a laptop.`, `Каждый месяц ${sum} откладывается на ноутбук.`] },
    ],
  },
  {
    id: "check-b",
    title: ["A summer month of repairing bikes", "Летний месяц с ремонтом велосипедов"],
    start: arrived(135_000),
    facts: [
      { idea: "spent", amount: tenge(54_000), text: (sum) => [`${sum} of it is already spent, everything paid so far included.`, `Из них уже потрачено ${sum}, включая всё, что оплачено.`] },
      { idea: "goals", amount: tenge(16_500), text: (sum) => [`${sum} a month goes towards a guitar.`, `Каждый месяц ${sum} откладывается на гитару.`] },
      { idea: "paid", amount: tenge(8_000), text: (sum) => [`A tool set for ${sum} was paid for last week.`, `На прошлой неделе оплачен набор инструментов за ${sum}.`] },
      { idea: "budgets", amount: tenge(13_000), text: (sum) => [`Food and transport until the next income take ${sum}.`, `Еда и транспорт до следующего дохода: ${sum}.`] },
      { idea: "expected", amount: tenge(11_000), text: (sum) => [`A customer promises to pay ${sum} on Sunday.`, `Клиент обещает заплатить ${sum} в воскресенье.`] },
      { idea: "bills", amount: tenge(14_000), text: (sum) => [`The swimming club, ${sum}, is due tomorrow.`, `Завтра нужно оплатить секцию плавания: ${sum}.`] },
      { idea: "reserve", amount: tenge(17_000), text: (sum) => [`${sum} is there for an emergency.`, `${sum} лежит на непредвиденный случай.`] },
    ],
  },
];

export type Sure = "guess" | "fairly" | "certain";
/** A check is answered fact by fact, so nothing has to be read out of a number. */
export type CheckResult = { missed: Idea[]; sure: Sure };
export const checkResult = (situation: Situation, moves: Move[], sure: Sure): CheckResult => ({
  missed: IDEAS.filter((idea) => situation.facts.some((item, index) => item.idea === idea && moves[index] !== rightMove(item))),
  sure,
});

/** One line of the month as it plays out after the learner spends the answer. */
export type Line = { kind: "gone" | "spend" | "pay" | "wait"; fact?: Fact; amount: number; left: number; ok: boolean };

/** What the days bring when the answer is spent today. Payments come in the order of the story, plans for later last. */
export function playMonth(situation: Situation, answer: number): Line[] {
  const order: Idea[] = ["bills", "budgets", "goals", "reserve"];
  const spent = situation.facts.filter(({ idea }) => idea === "spent");
  let left = amountOf(situation, situation.facts.map(({ idea }) => (idea === "spent" ? "take" : "leave")));
  const lines: Line[] = spent.map((item) => ({ kind: "gone", fact: item, amount: item.amount, left, ok: true }));
  // More than there is: the payment does not go through, and nothing else is worth playing.
  if (answer > left) return [...lines, { kind: "spend", amount: answer, left, ok: false }, ...waits(situation, left)];
  left -= answer;
  lines.push({ kind: "spend", amount: answer, left, ok: true });
  for (const item of order.flatMap((idea) => situation.facts.filter((other) => other.idea === idea))) {
    const ok = left >= item.amount;
    if (ok) left -= item.amount;
    lines.push({ kind: "pay", fact: item, amount: item.amount, left, ok });
  }
  return [...lines, ...waits(situation, left)];
}
const waits = (situation: Situation, left: number): Line[] =>
  situation.facts.filter(({ idea, story }) => idea === "expected" && story?.after).map((item) => ({ kind: "wait", fact: item, amount: item.amount, left, ok: true }));

export type Stage = "none" | "plain" | "gold";
/** What was learned in a story: which ideas were wrong at first, whether the monster was beaten, and the stars of the best battle. */
export type ChapterResult = { missed: Idea[]; unclear: boolean; found: boolean; stars?: number };
export type Progress = {
  /** The course the learner took: 1 with typed answers, 2 with the path and the monsters. Results of the two are not mixed. */
  version?: 1 | 2;
  /** Days with at least one battle, as YYYY-MM-DD. */
  days?: string[];
  id: number;
  form: 0 | 1;
  age: 0 | 1 | 2 | 3;
  /** With the checks, or only the stories. */
  checks: boolean;
  before: CheckResult | null;
  chapters: ChapterResult[];
  after: CheckResult | null;
  /** First answers to extra situations, after the end. */
  extra: { ideas: Idea[]; missed: Idea[] }[];
  finishedAt: number | null;
  later: (CheckResult & { days: number }) | null;
};

/**
 * The parts of the yurt. A part is earned by beating the monster of its idea, and gets its ornament
 * when the idea is right again with no hint: against the dragon or in the arena.
 */
export function pieces({ chapters, after, extra, later }: Pick<Progress, "chapters" | "after" | "extra" | "later">): Record<Idea, Stage> {
  const kept = (idea: Idea) => (after && !after.missed.includes(idea)) || (later && !later.missed.includes(idea)) || extra.some(({ ideas, missed }) => ideas.includes(idea) && !missed.includes(idea));
  return Object.fromEntries(IDEAS.map((idea) => {
    const own = CHAPTERS.findIndex(({ teaches }) => teaches === idea);
    const earned = chapters[own]?.found || chapters.some((result, index) => index > own && !result.unclear && !result.missed.includes(idea) && CHAPTERS[index].facts.some((item) => item.idea === idea));
    return [idea, chapters.length > own && kept(idea) ? "gold" : earned ? "plain" : "none"];
  })) as Record<Idea, Stage>;
}
