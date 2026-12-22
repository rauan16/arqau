import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  computeCurrentPeriodCategories,
  computeCurrentPeriodTotals,
  computeDemoSavings,
  evaluateDemoWhatIfScenario,
  computeUpcomingTotal,
  createSeedDemoState,
  demoStorageKey,
  getCurrentDemoPaydayDate,
  getDemoDaysToPayday,
  loadDemoState,
  upcomingBills,
} from "./demoStore";
import { buildDemoOverview } from "./demoOverview";
import { buildDemoFinancialContext } from "./demoFinancialContext";

describe("demo snapshot clock and financial consistency", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useRealTimers();
  });

  it("rebases the seed to the current 16th-to-15th pay cycle", () => {
    const today = new Date(2026, 11, 21, 12);
    const state = createSeedDemoState(today);

    expect(state.paydayDate).toBe("2026-12-16");
    expect(state.daysToPayday).toBe(25);
    expect(state.available).toBe(0);
    expect(state.salary).toBe(187400);
    expect(state.earned).toBe(187400);
    expect(state.transactions.every((tx) => tx.date <= "2026-12-21")).toBe(true);
    expect(computeCurrentPeriodTotals(state)).toEqual({
      income: 187400,
      expense: 81000,
      net: 106400,
    });
    expect(
      computeCurrentPeriodCategories(state).reduce((sum, item) => sum + item.amount, 0),
    ).toBe(81000);
  });

  it("calculates the payday countdown correctly across a month boundary", () => {
    expect(getCurrentDemoPaydayDate(new Date(2027, 0, 10, 12))).toBe("2026-12-16");
    expect(getDemoDaysToPayday("2026-12-16", new Date(2027, 0, 10, 12))).toBe(5);
    expect(getCurrentDemoPaydayDate(new Date(2027, 0, 16, 12))).toBe("2027-01-16");
  });

  it("keeps upcoming bill dates in the future and their totals reconciled", () => {
    const bills = upcomingBills("en", new Date(2026, 11, 21, 12));

    expect(bills.map((bill) => bill.dueDate)).toEqual([
      "2027-01-01",
      "2027-01-05",
      "2027-01-07",
    ]);
    expect(bills.every((bill) => bill.dueDate > "2026-12-21")).toBe(true);
    expect(computeUpcomingTotal()).toBe(57400);
    expect(bills.reduce((sum, bill) => sum + bill.amount, 0)).toBe(57400);
  });


  it("maps the public demo to the same disabled EWA policy as the backend", () => {
    const state = createSeedDemoState(new Date(2026, 11, 21, 12));
    const overview = buildDemoOverview(state);

    expect(overview.calculation.available_amount_minor).toBe(0);
    expect(overview.calculation.salary_amount_minor).toBe(18740000);
    expect(overview.calculation.earned_amount_minor).toBe(18740000);
    expect(overview.context.income.salary_amount_minor).toBe(18740000);
    expect(overview.calculation.paid_amount_minor).toBe(0);
    expect(overview.calculation.eligible).toBe(false);
    expect(overview.calculation.eligibility_reasons).toContain("NO_EWA_POLICY");
    expect(overview.context.spending.total_spending_minor).toBe(8100000);
    expect(overview.context.spending.transaction_count).toBe(3);
    expect(
      overview.context.spending.category_breakdown.reduce((sum, row) => sum + row.transaction_count, 0),
    ).toBe(3);
    expect(overview.context.ewa.available_amount_minor).toBe(0);
    expect(overview.context.ewa.paid_amount_minor).toBe(0);
    expect(overview.context.ewa.eligibility_reasons).toContain("NO_EWA_POLICY");
    expect(overview.context.data_quality.has_ewa_policy).toBe(false);
    expect(overview.context.data_quality.missing_data).toContain("ewa_policy");
  });


  it("counts unpaid bills before allocating money to the reserve", () => {
    const state = createSeedDemoState(new Date(2026, 11, 21, 12));
    const context = buildDemoFinancialContext(state, "en");

    expect(context.incomeAmount).toBe(187400);
    expect(context.expenseAmount).toBe(81000);
    expect(context.netAmount).toBe(106400);
    expect(context.upcomingBillsUnpaidTotal).toBe(57400);
    expect(context.reserveSaved).toBe(49000);
    expect(context.reserveRemaining).toBe(11000);
    expect(context.reserveProgress).toBeCloseTo(49 / 60);

    // Reserve coverage must use posted period income, not the separate EWA
    // earned-wage field, even if an old snapshot still contains its stale value.
    const staleEarnedSnapshot = { ...state, earned: 212800 };
    expect(buildDemoFinancialContext(staleEarnedSnapshot, "en").reserveSaved).toBe(49000);
  });

  it("keeps hypothetical what-if analysis usable while actual EWA is disabled", () => {
    const state = createSeedDemoState(new Date(2026, 11, 21, 12));

    expect(state.available).toBe(0);

    const baseline = evaluateDemoWhatIfScenario(state, 0);
    expect(baseline.earnedAfter).toBe(187400);
    expect(baseline.remainingAfterBills).toBe(49000);
    expect(baseline.reserveShortfall).toBe(11000);
    expect(baseline.status).toBe("caution");

    const thirtyThousand = evaluateDemoWhatIfScenario(state, 30000);
    expect(thirtyThousand.earnedAfter).toBe(157400);
    expect(thirtyThousand.remainingAfterBills).toBe(19000);
    expect(thirtyThousand.reserveShortfall).toBe(41000);
    expect(thirtyThousand.status).toBe("caution");

    const fiftyThousand = evaluateDemoWhatIfScenario(state, 50000);
    expect(fiftyThousand.remainingAfterBills).toBe(-1000);
    expect(fiftyThousand.status).toBe("high-risk");
  });

  it("migrates old browser snapshots without retaining stale dates or EWA capacity", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 21, 12));

    const oldState = createSeedDemoState(new Date(2026, 9, 24, 12));
    localStorage.setItem(
      demoStorageKey,
      JSON.stringify({
        ...oldState,
        version: 2,
        earned: 212800,
        available: 120000,
        daysToPayday: 22,
        paydayDate: "2026-10-16",
        transactions: [
          ...oldState.transactions,
          {
            id: "custom-transaction",
            type: "expense",
            amount: 1234,
            category: "Custom",
            date: "2026-10-20",
          },
        ],
      }),
    );

    const migrated = loadDemoState();

    expect(migrated.version).toBe(3);
    expect(migrated.available).toBe(0);
    expect(migrated.earned).toBe(187400);
    expect(migrated.salary).toBe(187400);
    expect(migrated.paydayDate).toBe("2026-12-16");
    expect(migrated.daysToPayday).toBe(25);
    expect(migrated.transactions.find((tx) => tx.id === "seed-21")?.date).toBe("2026-12-16");
    expect(migrated.transactions.find((tx) => tx.id === "custom-transaction")?.date).toBe("2026-10-20");
    expect(JSON.parse(localStorage.getItem(demoStorageKey) || "{}").version).toBe(3);
  });
});
