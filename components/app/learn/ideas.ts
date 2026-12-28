import { useMemo } from "react";
import { useLocale, useText } from "@/lib/language-context";
import { type Idea, PLANS, type Situation } from "@/lib/learn";
import { formatMinorAsTenge } from "@/lib/money";
import type { Tone } from "../tones";

export const TONES: Record<Idea, Tone> = { spent: "stone", bills: "blue", budgets: "amber", goals: "teal", reserve: "green", expected: "rose", paid: "stone" };

/** The names of the ideas, what to think about when one was missed, and the part of the yurt that stands for it. The hint never gives the amount. */
export function useIdeas() {
  const tx = useText();
  return useMemo<Record<Idea, { name: string; hint: string; part: string; rule: string }>>(() => ({
    bills: {
      name: tx("Payments still to come", "Предстоящие платежи"),
      hint: tx("A payment that is not made yet is still in the balance. Whose money is it really?", "Платёж, который ещё не сделан, пока лежит на карте. Чьи это деньги на самом деле?"),
      part: tx("Kerege, the lattice walls", "Кереге, решётчатые стены"),
      rule: tx("The walls go up first. Payments you have promised come first too.", "Стены ставят первыми. Обещанные платежи тоже идут первыми."),
    },
    budgets: {
      name: tx("Everyday costs", "Повседневные расходы"),
      hint: tx("Food and transport do not stop today. What will they still need before the next money comes?", "Еда и транспорт сегодня не заканчиваются. Сколько на них уйдёт до следующих денег?"),
      part: tx("Oshaq, the hearth", "Ошақ, очаг"),
      rule: tx("A hearth needs fuel every day. So do lunches and buses.", "Очагу каждый день нужны дрова. Обедам и автобусу каждый день нужны деньги."),
    },
    paid: {
      name: tx("Payments already made", "Уже сделанные платежи"),
      hint: tx("One payment was already made, so it has left the balance. Is it perhaps subtracted twice?", "Один платёж уже сделан, и в остатке его нет. Не вычтен ли он дважды?"),
      part: tx("Esik, the door", "Есік, дверь"),
      rule: tx("That money has already gone out of the door. It is not counted twice.", "Эти деньги уже вышли за дверь. Дважды их не считают."),
    },
    expected: {
      name: tx("Money that has not arrived", "Деньги, которые ещё не пришли"),
      hint: tx("Some of this money is not here yet. What if it comes late, or not at all?", "Часть этих денег ещё не пришла. А если они придут поздно или не придут совсем?"),
      part: tx("Uyq, the roof poles", "Уық, жерди купола"),
      rule: tx("A pole holds the roof only when it is in place. Money counts only when it has arrived.", "Жердь держит купол, только когда стоит на месте. Деньги считаются, только когда пришли."),
    },
    goals: {
      name: tx("Money for a goal", "Деньги на цель"),
      hint: tx("There is a plan to save. What happens to it if this money is spent?", "Есть план накопить. Что с ним будет, если потратить эти деньги?"),
      part: tx("Shanyraq, the crown", "Шаңырақ, верх юрты"),
      rule: tx("The crown holds everything together and is kept for years. A goal needs the same patience.", "Шаңырақ держит всю юрту, и его хранят годами. Цель требует такого же терпения."),
    },
    reserve: {
      name: tx("The reserve", "Резерв"),
      hint: tx("A reserve helps only while nobody plans to spend it. Is it free money?", "Резерв помогает, только пока его не планируют тратить. Это свободные деньги?"),
      part: tx("Kiiz, the felt cover", "Киіз, войлок"),
      rule: tx("Felt is there for bad weather, even on a sunny day. So is a reserve.", "Войлок нужен на случай непогоды, даже если сегодня солнце. Резерв тоже."),
    },
    spent: {
      name: tx("Money already spent", "Уже потраченные деньги"),
      hint: tx("Part of the income is already gone. How much of it is still there?", "Часть дохода уже ушла. Сколько от него осталось на самом деле?"),
      part: tx("Syrmaq, the felt floor", "Сырмақ, войлочный ковёр"),
      rule: tx("Look at the floor you stand on: start from what is left, not from what came.", "Сначала посмотри, на чём стоишь: считай от того, что осталось, а не от того, что пришло."),
    },
  }), [tx]);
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
  const all = plans.length > 1 && plans.every((idea) => missed.includes(idea));
  return [
    ...(all ? [{ name: tx("Money with a purpose", "Деньги с назначением"), hint: tx("This is what is left, not what is free. Which part of it is already promised to something?", "Это то, что осталось, а не то, что свободно. Какая часть уже кому-то или чему-то обещана?") }] : []),
    ...missed.filter((idea) => !all || !plans.some((plan) => plan === idea)).map((idea) => ideas[idea]),
  ];
}
