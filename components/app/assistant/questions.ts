import type { Budget, CopilotResponse, FinanceSummary, Goal, PlannedBill } from "@/lib/api";
import type { Locale } from "@/lib/i18n";
import { formatMinorAsTenge } from "@/lib/money";
import { monthFigures } from "@/lib/month";
import { upcomingBills } from "../dashboard/nextStep";

export interface Records {
  summary?: FinanceSummary;
  bills?: PlannedBill[];
  goals?: Goal[];
  budgets?: Budget[];
}

const MOST = 4;

/** A round price below what is free, so that the question is about this person's month. */
function examplePrice(safe: number): number {
  const half = Math.floor(safe / 200); // tenge
  const step = half >= 100_000 ? 50_000 : half >= 10_000 ? 5_000 : 1_000;
  return Math.floor(half / step) * step * 100;
}

/** First questions, from what is really recorded. Names of bills and goals stay out: the question goes to the AI. */
export function startQuestions({ summary, bills = [], goals = [], budgets = [] }: Records, today: string, locale: Locale): string[] {
  const tx = (en: string, ru: string) => (locale === "ru" ? ru : en);
  const questions: string[] = [];
  if (upcomingBills(bills, today).length) questions.push(tx("Which bills should I pay first?", "Какие счета оплатить первыми?"));

  const safe = summary?.safe_to_spend_minor ?? null;
  if (summary && safe === 0 && monthFigures(summary).short > 0) {
    questions.push(tx("Why is nothing left to spend this month?", "Почему в этом месяце нечего тратить?"));
  } else {
    questions.push(tx("How much can I spend this week?", "Сколько я могу потратить на этой неделе?"));
  }
  const tight = budgets.find((item) => item.remaining_minor * 5 <= item.limit_minor);
  if (tight) questions.push(tx(`How is my ${tight.category} budget?`, `Как дела с бюджетом «${tight.category}»?`));
  if (goals.some((goal) => goal.status === "active")) {
    questions.push(tx("Am I on track with my savings goal?", "Успеваю ли я накопить на цель?"));
  }
  const price = safe ? examplePrice(safe) : 0;
  if (price) {
    const amount = formatMinorAsTenge(price, locale);
    questions.push(tx(`Can I afford a purchase of ${amount}?`, `Могу ли я позволить себе покупку за ${amount}?`));
  }
  questions.push(tx("What do I spend the most on?", "На что я трачу больше всего?"));
  questions.push(tx("How much can I get before payday?", "Сколько я могу получить до зарплаты?"));
  return questions.slice(0, MOST);
}

/** Up to three ways to go on, never a question that was already asked. */
export function followUps(reply: CopilotResponse, asked: string[]): string[] {
  const same = (text: string) => text.trim().toLowerCase();
  const known = new Set(asked.map(same));
  return [...new Set(reply.suggested_questions)].filter((text) => !known.has(same(text))).slice(0, 3);
}
