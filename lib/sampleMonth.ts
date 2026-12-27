import type { ProtectionKind, PurchaseAnalysis } from "./api";

/** What is known about a month, in minor units. `needs` is money that already has a purpose. */
export type Month = { income: number; expenses: number; needs: Record<ProtectionKind, number> };

/**
 * The month of the sample employee: the figures of backend/app/services/demo_data.py from the 19th of a month on.
 * The landing page has no account to ask the server with, so `checkPurchase` repeats `analyze_purchase`
 * (backend/app/services/money_overview.py) for a price without a budget.
 */
export const SAMPLE_MONTH: Month = {
  income: 40_500_000,
  expenses: 22_300_000,
  needs: { goals: 2_500_000, reserve: 6_000_000, budgets: 2_250_000, bills: 4_000_000 },
};

/** Missing money is taken from goals first and from bills last. */
const ORDER: ProtectionKind[] = ["goals", "reserve", "budgets", "bills"];

export const moneyLeft = ({ income, expenses }: Month) => income - expenses;
/** Below zero when the month does not cover its own plans. */
export const freeMoney = (month: Month) => moneyLeft(month) - ORDER.reduce((sum, kind) => sum + month.needs[kind], 0);
export const safeToSpend = (month: Month) => Math.max(0, freeMoney(month));
export const SAMPLE_SAFE_TO_SPEND = safeToSpend(SAMPLE_MONTH);

/** What stays uncovered in each plan when `missing` is taken from them in order. */
function shortfalls({ needs }: Month, missing: number): Record<ProtectionKind, number> {
  const short = { goals: 0, reserve: 0, budgets: 0, bills: 0 } as Record<ProtectionKind, number>;
  for (const kind of ORDER) {
    short[kind] = Math.min(needs[kind], missing);
    missing -= short[kind];
  }
  return short;
}

export function checkPurchase(month: Month, price: number): PurchaseAnalysis {
  const left = moneyLeft(month);
  const free = freeMoney(month);
  const before = shortfalls(month, Math.max(0, -free));
  const after = shortfalls(month, Math.max(0, price - free));
  const broken = ORDER.filter((kind) => after[kind] > before[kind]).map((kind) => `uses_${kind}` as const);
  const tooMuch = price > left;
  const short = price > free;
  return {
    outcome: tooMuch ? "exceeds_income" : short ? "uses_budgets" : "fits",
    verdict: tooMuch ? "exceeds_money_left" : short ? (broken[0] ?? "already_short") : "covered",
    safer_amount_minor: Math.max(0, free),
    protections: ORDER.map((kind) => ({
      kind, needed_minor: month.needs[kind], covered_minor: month.needs[kind] - after[kind],
      short_minor: after[kind], short_before_minor: before[kind],
    })),
    reasons: [...(free < 0 ? ["already_short"] : []), ...(tooMuch ? ["exceeds_money_left"] : []), ...broken],
    missing_data: [],
    purchase_amount_minor: price,
    category: null,
    unbudgeted_category: null,
    period_start: "",
    period_end: "",
    income_minor: month.income,
    carried_over_minor: 0,
    expense_minor: month.expenses,
    net_before_minor: left,
    net_after_minor: left - price,
    set_aside_in_budgets_minor: month.needs.budgets,
    safe_to_spend_before_minor: Math.max(0, free),
    safe_to_spend_after_minor: Math.max(0, free - price),
    shortfall_minor: Math.max(0, price - free),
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
