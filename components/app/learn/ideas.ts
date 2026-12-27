import { useLocale, useText } from "@/lib/language-context";
import { type Idea, PLANS, type Situation } from "@/lib/learn";
import { formatMinorAsTenge } from "@/lib/money";
import type { Tone } from "../tones";

export const TONES: Record<Idea, Tone> = { spent: "stone", bills: "blue", budgets: "amber", goals: "teal", reserve: "green", expected: "rose", paid: "stone" };

/** The names of the ideas, and what to think about when one of them was missed. The hint never gives the amount. */
export function useIdeas() {
  const tx = useText();
  const words: Record<Idea, { name: string; hint: string }> = {
    spent: {
      name: tx("Money already spent", "Уже потраченные деньги"),
      hint: tx("Part of the income is already gone. How much of it is still there?", "Часть дохода уже ушла. Сколько от него осталось на самом деле?"),
    },
    bills: {
      name: tx("Bills that are still to come", "Предстоящие счета"),
      hint: tx("A bill that is not paid yet is still in the balance. Whose money is it really?", "Неоплаченный счёт ещё лежит в остатке. Можно ли считать эти деньги свободными?"),
    },
    budgets: {
      name: tx("Everyday costs until the next income", "Повседневные расходы до следующего дохода"),
      hint: tx("Everyday costs do not stop today. What will they still need?", "Повседневные расходы сегодня не заканчиваются. Сколько ещё на них понадобится?"),
    },
    goals: {
      name: tx("Money for a goal", "Деньги на цель"),
      hint: tx("There is a plan to save. What happens to it if this money is spent?", "Есть план накопить. Что с ним будет, если потратить эти деньги?"),
    },
    reserve: {
      name: tx("The reserve", "Резерв"),
      hint: tx("A reserve helps only while nobody plans to spend it. Is it free money?", "Резерв помогает, только пока его не планируют тратить. Это свободные деньги?"),
    },
    expected: {
      name: tx("Money that has not arrived", "Деньги, которые ещё не пришли"),
      hint: tx("Some of this money is not here yet. What if it comes late, or has to cover next month?", "Часть этих денег ещё не пришла. А если они задержатся или понадобятся в следующем месяце?"),
    },
    paid: {
      name: tx("Payments already made", "Уже сделанные платежи"),
      hint: tx("One payment was already made. Is it perhaps subtracted twice?", "Один платёж уже сделан. Не вычтен ли он дважды?"),
    },
  };
  return words;
}

export function useAmount() {
  const locale = useLocale();
  return (minor: number) => formatMinorAsTenge(minor, locale).replaceAll(" ", "\u00a0");
}

/** With every plan missing, one thought explains them all better than four hints. */
export function useHints(situation: Situation, missed: Idea[]) {
  const tx = useText();
  const ideas = useIdeas();
  const plans = PLANS.filter((idea) => situation.facts.some((fact) => fact.idea === idea));
  const all = plans.every((idea) => missed.includes(idea));
  return [
    ...(all ? [{ name: tx("Money with a purpose", "Деньги с назначением"), hint: tx("This is what is left, not what is free. Which part of it is already promised to something?", "Это то, что осталось, а не то, что свободно. Какая часть уже кому-то или чему-то обещана?") }] : []),
    ...missed.filter((idea) => !all || !plans.some((plan) => plan === idea)).map((idea) => ideas[idea]),
  ];
}
