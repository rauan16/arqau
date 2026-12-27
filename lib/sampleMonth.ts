import { Bus, HeartPulse, House, MonitorPlay, Utensils } from "lucide-react";
import type { ProtectionKind, PurchaseAnalysis } from "./api";

/**
 * The month of the sample employee, in minor units: the figures of backend/app/services/demo_data.py
 * from the 19th of a month on. The landing page has no account to ask the server with, so
 * `checkSamplePurchase` repeats `analyze_purchase` (backend/app/services/money_overview.py) for a price without a budget.
 */
export const SAMPLE_MONTH = {
  income: 40_500_000,
  expenses: 22_300_000,
  needs: { goals: 2_500_000, reserve: 6_000_000, budgets: 2_250_000, bills: 4_000_000 },
};

/** Missing money is taken from goals first and from bills last. */
const ORDER: ProtectionKind[] = ["goals", "reserve", "budgets", "bills"];

const left = SAMPLE_MONTH.income - SAMPLE_MONTH.expenses;
export const SAMPLE_SAFE_TO_SPEND = left - ORDER.reduce((sum, kind) => sum + SAMPLE_MONTH.needs[kind], 0);
export const SAMPLE_LEFT = left;

export function checkSamplePurchase(price: number): PurchaseAnalysis {
  const freeAfter = SAMPLE_SAFE_TO_SPEND - price;
  let shortage = Math.max(0, -freeAfter);
  const protections = ORDER.map((kind) => {
    const needed_minor = SAMPLE_MONTH.needs[kind];
    const short_minor = Math.min(needed_minor, shortage);
    shortage -= short_minor;
    return { kind, needed_minor, covered_minor: needed_minor - short_minor, short_minor, short_before_minor: 0 };
  });
  const uses = protections.filter((item) => item.short_minor > 0).map((item) => `uses_${item.kind}` as const);
  const tooMuch = price > left;
  return {
    outcome: tooMuch ? "exceeds_income" : freeAfter < 0 ? "uses_budgets" : "fits",
    verdict: tooMuch ? "exceeds_money_left" : (uses[0] ?? "covered"),
    safer_amount_minor: SAMPLE_SAFE_TO_SPEND,
    protections,
    reasons: [...(tooMuch ? ["exceeds_money_left"] : []), ...uses],
    missing_data: [],
    purchase_amount_minor: price,
    category: null,
    unbudgeted_category: null,
    period_start: "",
    period_end: "",
    income_minor: SAMPLE_MONTH.income,
    carried_over_minor: 0,
    expense_minor: SAMPLE_MONTH.expenses,
    net_before_minor: left,
    net_after_minor: left - price,
    set_aside_in_budgets_minor: SAMPLE_MONTH.needs.budgets,
    safe_to_spend_before_minor: SAMPLE_SAFE_TO_SPEND,
    safe_to_spend_after_minor: Math.max(0, freeAfter),
    shortfall_minor: Math.max(0, -freeAfter),
    category_budget_remaining_before_minor: null,
    category_budget_remaining_after_minor: null,
  };
}

/**
 * The roster and pay of the same employee: FIRST_TEAM, SHIFT_HOURS, the rate and POLICY of demo_data.py, on the 26th.
 * The shift of the day itself still waits for approval, so it is not earned yet.
 */
const SHIFT_DAYS = [1, 2, 5, 6, 9, 10, 13, 14, 17, 18, 21, 22, 25, 26];
const TODAY = 26;
const approved = SHIFT_DAYS.filter((day) => day < TODAY);
const perShift = 12 * 250_000;
export const SAMPLE_WAGES = {
  days: 31,
  today: TODAY,
  approved,
  waiting: SHIFT_DAYS.filter((day) => day >= TODAY),
  hours: 12,
  rate: 250_000,
  perShift,
  earned: approved.length * perShift,
  /** Half of what is earned: the limit the sample company has set. */
  available: (approved.length * perShift) / 2,
  request: 2_000_000,
};

/** Where the 223,000 of this month went, what is due and what is being saved: MONTHS, BILLS and GOAL of demo_data.py. */
export const SAMPLE_CATEGORIES = [
  { name: { en: "Housing", ru: "Жильё" }, amount: 12_000_000, Icon: House },
  { name: { en: "Food", ru: "Еда" }, amount: 7_850_000, Icon: Utensils },
  { name: { en: "Transport", ru: "Транспорт" }, amount: 1_400_000, Icon: Bus },
  { name: { en: "Subscriptions", ru: "Подписки" }, amount: 690_000, Icon: MonitorPlay },
  { name: { en: "Health", ru: "Здоровье" }, amount: 360_000, Icon: HeartPulse },
];
export const SAMPLE_BILLS = [
  { name: { en: "Utilities", ru: "Коммунальные услуги" }, amount: 2_800_000, days: 4 },
  { name: { en: "Internet", ru: "Интернет" }, amount: 1_200_000, days: 6 },
];
export const SAMPLE_GOAL = { target: 30_000_000, saved: 7_500_000, monthly: 2_500_000 };
/** OPEN_REQUESTS of demo_data.py, the one to decide first, then one of CLOSED_REQUESTS. */
export const SAMPLE_REQUESTS = [
  { who: { en: "Employee 3", ru: "Сотрудник 3" }, department: { en: "Kitchen", ru: "Кухня" }, amount: 2_000_000, state: "pending" },
  { who: { en: "Employee 2", ru: "Сотрудник 2" }, department: { en: "Dining room", ru: "Зал" }, amount: 3_000_000, state: "approved" },
  { who: { en: "Employee 4", ru: "Сотрудник 4" }, department: { en: "Kitchen", ru: "Кухня" }, amount: 2_000_000, state: "paid" },
] as const;
