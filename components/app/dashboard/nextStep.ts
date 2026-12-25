import type { Budget, FinanceSummary, Goal, PlannedBill } from "@/lib/api";
import { owedPayments, sortBills } from "../finance/Plans";

const DAY = 86_400_000;
/** Whole days from one YYYY-MM-DD to another. */
export const daysUntil = (day: string, today: string) =>
  Math.round((Date.parse(day.slice(0, 10)) - Date.parse(today.slice(0, 10))) / DAY);

/** Still to be paid: overdue, due this month, or due within a week. A payment already made is not one. */
export const upcomingBills = (bills: PlannedBill[], today: string) => sortBills(bills).filter((bill) =>
  bill.status === "overdue" || (bill.status === "due" && (bill.due_date.slice(0, 7) <= today.slice(0, 7) || daysUntil(bill.due_date, today) <= 7)));

export type NextStep =
  | { kind: "overdue"; name: string; minor: number }
  | { kind: "over_budget"; name: string; minor: number }
  | { kind: "due_soon"; name: string; minor: number; days: number }
  | { kind: "near_limit"; name: string; minor: number; weekly: boolean }
  | { kind: "goal_behind"; name: string; minor: number }
  | { kind: "no_reserve" }
  | { kind: "goal_done"; name: string; minor: number };

/** The one thing worth doing now, from recorded data only. The first rule that matches wins. */
export function nextStep({ summary, bills, budgets, goals, today }: {
  summary: FinanceSummary; bills: PlannedBill[]; budgets: Budget[]; goals: Goal[]; today: string;
}): NextStep | null {
  const [bill] = upcomingBills(bills, today);
  if (bill?.status === "overdue") return { kind: "overdue", name: bill.title, minor: bill.amount_minor * owedPayments(bill, today.slice(0, 7)) };

  const limits = [...budgets].sort((a, b) => a.remaining_minor / Math.max(1, a.limit_minor) - b.remaining_minor / Math.max(1, b.limit_minor));
  const [tight] = limits;
  if (tight && tight.remaining_minor < 0) return { kind: "over_budget", name: tight.category, minor: -tight.remaining_minor };

  if (bill && daysUntil(bill.due_date, today) <= 7) return { kind: "due_soon", name: bill.title, minor: bill.amount_minor, days: daysUntil(bill.due_date, today) };
  if (tight && tight.remaining_minor * 5 <= tight.limit_minor) return { kind: "near_limit", name: tight.category, minor: tight.remaining_minor, weekly: tight.period === "weekly" };

  const planned = goals.filter((goal) => goal.status === "active" && (goal.monthly_plan_minor ?? 0) > 0 && goal.current_minor < goal.target_minor);
  // Near the target, what is missing may be less than the plan.
  const missing = (goal: Goal) => Math.min((goal.monthly_plan_minor ?? 0) - goal.saved_this_month_minor, goal.target_minor - goal.current_minor);
  const behind = planned.find((goal) => missing(goal) > 0);
  if (behind && summary.days_left_in_month <= 7) return { kind: "goal_behind", name: behind.title, minor: missing(behind) };
  // Advice about a month without any recorded money would be guessing.
  if (summary.safe_to_spend_minor === null) return null;
  if (summary.reserve_minor === null) return { kind: "no_reserve" };
  const done = planned.find((goal) => missing(goal) <= 0);
  return done ? { kind: "goal_done", name: done.title, minor: done.saved_this_month_minor } : null;
}
