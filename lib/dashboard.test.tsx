import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import DashboardHome from "@/components/app/DashboardHome";
import { nextStep, upcomingBills } from "@/components/app/dashboard/nextStep";
import { ApiError, type Budget, type FinanceSummary, type Goal, type PlannedBill } from "@/lib/api";
import { LanguageProvider } from "@/lib/language-context";

const server = vi.hoisted(() => Object.fromEntries(["getSummary", "getBills", "getGoals", "getBudgets", "getTransactions", "getCalculation", "getRequests", "mine", "invitations"].map((name) => [name, vi.fn()])));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/dashboard" }));
vi.mock("@/lib/api", async (original) => {
  const real = await original<typeof import("@/lib/api")>();
  return { ...real, api: { ...real.api, finance: server, ewa: server, invitations: server, employments: server } };
});

// 25 December in Kazakhstan, still 24 December in UTC.
const NOW = new Date("2026-12-24T20:00:00Z");
const TODAY = "2026-12-25";
const SUMMARY: FinanceSummary = {
  total_income_minor: 0, total_expense_minor: 0, net_balance_minor: 0, transaction_count: 4, month_start: "2026-12-01", month_end: "2026-12-31",
  month_income_minor: 30_000_000, month_expense_minor: 5_000_000, month_net_minor: 25_000_000, carried_over_minor: 1_000_000,
  bills_unpaid_minor: 4_000_000, budgets_set_aside_minor: 2_000_000, goals_set_aside_minor: 1_000_000, reserve_minor: 3_000_000,
  safe_to_spend_minor: 16_000_000, safe_to_spend_per_day_minor: 2_285_714, days_left_in_month: 7,
};
const bill = (over: Partial<PlannedBill> = {}): PlannedBill => ({ id: "b1", title: "Rent", amount_minor: 2_000_000, category: null, due_date: "2026-12-30", repeats_monthly: false, paid_on: null, status: "due", ...over });
const budget = (over: Partial<Budget> = {}): Budget => ({ id: "l1", user_id: "u", category: "Food", limit_minor: 1_000_000, spent_minor: 500_000, remaining_minor: 500_000, period: "monthly", ...over });
const goal = (over: Partial<Goal> = {}): Goal => ({ id: "g1", user_id: "u", title: "Trip", target_minor: 10_000_000, current_minor: 2_500_000, status: "active", progress_pct: 25, monthly_plan_minor: 1_000_000, saved_this_month_minor: 400_000, ...over });
const WAGES = {
  salary_amount_minor: 42_000_000, earned_amount_minor: 30_000_000, policy_limit_minor: 15_000_000, reserved_amount_minor: 0, paid_amount_minor: 0, available_amount_minor: 15_000_000,
  pay_period_start: "2026-12-01", pay_period_end: "2026-12-31", calculation_date: TODAY, eligible: true, eligibility_reasons: [] as string[], can_request_withdrawal: true,
};

let host: HTMLDivElement;
let unmount = () => {};
beforeAll(() => { (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true; });
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  for (const call of Object.values(server)) call.mockReset().mockResolvedValue([]);
  server.getSummary.mockResolvedValue(SUMMARY);
  server.getBills.mockResolvedValue([bill(), bill({ id: "b2", title: "Paid one", status: "paid", paid_on: "2026-12-02" })]);
  server.getGoals.mockResolvedValue([goal()]);
  server.getBudgets.mockResolvedValue([budget()]);
  server.getTransactions.mockResolvedValue([
    { id: "t1", user_id: "u", type: "expense", amount_minor: 123_400, category: "Taxi", created_at: "2026-12-24T19:30:00" },
    { id: "t2", user_id: "u", type: "income", amount_minor: 30_000_000, category: "Salary", date: "2026-12-05T00:00:00" },
  ]);
  server.getCalculation.mockResolvedValue(WAGES);
  host = document.body.appendChild(document.createElement("div"));
});
afterEach(() => { unmount(); host.remove(); localStorage.clear(); vi.useRealTimers(); });

async function show(locale: "en" | "ru" = "en") {
  localStorage.setItem("arqau-locale", locale);
  const root = createRoot(host);
  unmount = () => act(() => root.unmount());
  await act(async () => root.render(<LanguageProvider><DashboardHome /></LanguageProvider>));
}
const text = (root: Element = host) => root.textContent!.replace(/\s/g, " ").replace(/(\d)[, ](?=\d{3})/g, "$1 ");
const section = (label: string) => host.querySelector(`section[aria-label="${label}"]`)!;

describe.each(["en", "ru"] as const)("the dashboard in %s", (locale) => {
  const T = (en: string, ru: string) => (locale === "en" ? en : ru);

  it("shows the server's safe to spend first, and parts that add up to the money of the month", async () => {
    await show(locale);
    const month = section(T("This month", "Этот месяц"));
    expect(host.querySelector("h1")!.textContent).toBe(T("December 2026", "Декабрь 2026"));
    expect(text(month)).toContain("160 000 ₸");
    expect(text(month)).toContain("22 857 ₸"); // the same rounded day as in Finance
    expect(text(month)).toContain("260 000 ₸"); // left
    const parts = [...month.querySelectorAll("ul li")].map((li) => Number(text(li).replace(/\D/g, "")));
    expect(parts).toEqual([50_000, 40_000, 20_000, 10_000, 30_000, 160_000]);
    expect(parts.reduce((a, b) => a + b)).toBe(310_000);
    expect(text(month)).toContain("310 000 ₸");
    expect(host.querySelectorAll(".sm\\:text-display")).toHaveLength(1);
    expect(host.textContent).not.toMatch(/undefined|NaN|null|\{\w+\}/);
  });

  it("lists what is left to pay, never what is paid, and dates in Kazakhstan", async () => {
    await show(locale);
    expect(text()).toContain("Rent");
    expect(text()).not.toContain("Paid one");
    expect(text()).toContain(T("25 Dec 2026", "25 дек. 2026 г."));
    expect(text()).toContain("+300 000 ₸");
    expect(text()).toContain("−1 234 ₸");
  });
});

describe("the dashboard", () => {
  it("does not invent a figure without income", async () => {
    server.getSummary.mockResolvedValue({ ...SUMMARY, month_income_minor: 0, carried_over_minor: 0, month_net_minor: -5_000_000, safe_to_spend_minor: null, safe_to_spend_per_day_minor: null });
    await show();
    const month = section("This month");
    expect(month.querySelector(".sm\\:text-display")!.textContent).toBe("—");
    expect(text(month)).toContain("Unknown until");
    expect(month.querySelector("ul")).toBeNull();
  });

  it("starts with a message, not with zeros, when nothing is recorded", async () => {
    server.getSummary.mockResolvedValue({ ...SUMMARY, transaction_count: 0, month_income_minor: 0, month_expense_minor: 0, month_net_minor: 0, carried_over_minor: 0, bills_unpaid_minor: 0, budgets_set_aside_minor: 0, goals_set_aside_minor: 0, reserve_minor: null, safe_to_spend_minor: null, safe_to_spend_per_day_minor: null });
    for (const call of [server.getBills, server.getGoals, server.getBudgets, server.getTransactions]) call.mockResolvedValue([]);
    server.getCalculation.mockResolvedValue({ ...WAGES, eligible: false, can_request_withdrawal: false, available_amount_minor: 0, earned_amount_minor: 0, eligibility_reasons: ["NO_EMPLOYMENT"] });
    await show();
    expect(text()).toContain("Nothing is recorded yet");
    expect(text()).toContain("No active employer is linked");
    expect(text()).not.toMatch(/₸/);
    expect(host.querySelector('a[href="/dashboard/get-money"]')).toBeNull();
  });

  it("says by how much the month is short", async () => {
    server.getSummary.mockResolvedValue({ ...SUMMARY, month_expense_minor: 23_000_000, month_net_minor: 7_000_000, safe_to_spend_minor: 0, safe_to_spend_per_day_minor: 0 });
    await show();
    expect(text()).toContain("20 000 ₸ short");
    expect(text()).toContain("Needed this month: 330 000 ₸. Available: 310 000 ₸");
  });

  it("keeps the rest when one part fails, and asks again on demand", async () => {
    server.getBills.mockRejectedValueOnce(new ApiError("x", 503));
    server.getCalculation.mockRejectedValueOnce(new ApiError("x", 503));
    await show();
    expect(host.querySelectorAll("[role=alert]")).toHaveLength(2);
    expect(text()).toContain("160 000 ₸");
    expect(text()).not.toMatch(/No bills yet|Next:/);
    await act(async () => (host.querySelector("[role=alert] button") as HTMLButtonElement).click());
    expect(host.querySelectorAll("[role=alert]")).toHaveLength(0);
    expect(text()).toContain("Rent");
  });

  it("shows one error, not seven, when the server is down", async () => {
    for (const name of ["getSummary", "getBills", "getGoals", "getBudgets", "getTransactions", "getCalculation", "getRequests"]) server[name].mockRejectedValue(new ApiError("x", 503));
    await show();
    expect(host.querySelectorAll("[role=alert]")).toHaveLength(1);
    expect(text()).not.toMatch(/₸/);
  });

  it("asks for each part once", async () => {
    await show();
    for (const name of ["getSummary", "getBills", "getGoals", "getBudgets", "getTransactions", "getCalculation", "getRequests"]) expect(server[name], name).toHaveBeenCalledOnce();
    expect(server.getTransactions).toHaveBeenCalledWith(6);
  });
});

describe("the next step", () => {
  const step = (over: Partial<Parameters<typeof nextStep>[0]> = {}) => nextStep({ summary: SUMMARY, bills: [], budgets: [], goals: [], today: TODAY, ...over });
  const overdue = bill({ title: "Loan", due_date: "2026-11-10", repeats_monthly: true, status: "overdue" });
  const over = budget({ category: "Fun", spent_minor: 1_200_000, remaining_minor: -200_000 });
  const near = budget({ remaining_minor: 200_000, spent_minor: 800_000 });

  it("takes the most urgent matter first", () => {
    const all = { bills: [bill(), overdue], budgets: [near, over], goals: [goal()] };
    expect(step(all)).toEqual({ kind: "overdue", name: "Loan", minor: 4_000_000 }); // November and December
    expect(step({ ...all, bills: [bill()] })).toEqual({ kind: "over_budget", name: "Fun", minor: 200_000 });
    expect(step({ ...all, bills: [bill()], budgets: [near] })).toEqual({ kind: "due_soon", name: "Rent", minor: 2_000_000, days: 5 });
    expect(step({ budgets: [near], goals: [goal()] })).toEqual({ kind: "near_limit", name: "Food", minor: 200_000, weekly: false });
    expect(step({ goals: [goal()] })).toEqual({ kind: "goal_behind", name: "Trip", minor: 600_000 });
  });
  it("says nothing without a reason", () => {
    expect(step({ budgets: [budget()] })).toBeNull();
    expect(step({ goals: [goal()], summary: { ...SUMMARY, days_left_in_month: 20 } })).toBeNull();
    expect(step({ summary: { ...SUMMARY, reserve_minor: null, safe_to_spend_minor: null } })).toBeNull();
    expect(step({ goals: [goal({ status: "completed" })] })).toBeNull();
  });
  it("comes to setup and good news last", () => {
    const met = goal({ saved_this_month_minor: 1_000_000 });
    expect(step({ goals: [met], summary: { ...SUMMARY, reserve_minor: null } })).toEqual({ kind: "no_reserve" });
    expect(step({ goals: [met] })).toEqual({ kind: "goal_done", name: "Trip", minor: 1_000_000 });
  });
  it("counts a bill of next month only in its last week, and a paid one never", () => {
    const names = (bills: PlannedBill[]) => upcomingBills(bills, TODAY).map((item) => item.id);
    expect(names([bill({ id: "soon", due_date: "2027-01-01" }), bill({ id: "later", due_date: "2027-01-02" }), bill({ id: "paid", status: "paid" }), overdue])).toEqual(["b1", "soon"]);
  });
});
