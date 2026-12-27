import { act, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import AssistantPage from "@/components/app/assistant/AssistantPage";
import { startQuestions } from "@/components/app/assistant/questions";
import { ApiError, type Budget, type CopilotResponse, type FinanceSummary, type Goal, type PlannedBill, type PurchaseAnalysis } from "@/lib/api";
import { ANSWER_LIMIT_MS, clearConversation } from "@/lib/assistant";
import { AuthProvider, useAuth } from "@/lib/auth-context";
import { LanguageProvider } from "@/lib/language-context";

const m = vi.hoisted(() => ({
  chat: vi.fn(), me: vi.fn(), logout: vi.fn(),
  finance: { getSummary: vi.fn(), getBills: vi.fn(), getGoals: vi.fn(), getBudgets: vi.fn() },
}));
vi.mock("@/lib/api", async (original) => {
  const real = await original<typeof import("@/lib/api")>();
  return { ...real, getToken: () => "token", api: { ...real.api, ai: { chat: m.chat }, finance: m.finance, auth: { me: m.me, logout: m.logout } } };
});

const TODAY = "2026-12-25";
const SUMMARY: FinanceSummary = {
  total_income_minor: 0, total_expense_minor: 0, net_balance_minor: 0, transaction_count: 4, month_start: "2026-12-01", month_end: "2026-12-31",
  month_income_minor: 42_000_000, month_expense_minor: 23_323_400, month_net_minor: 18_676_600, carried_over_minor: 0,
  bills_unpaid_minor: 4_000_000, budgets_set_aside_minor: 2_250_000, goals_set_aside_minor: 2_500_000, reserve_minor: 6_000_000,
  safe_to_spend_minor: 3_926_600, safe_to_spend_per_day_minor: 560_942, days_left_in_month: 7,
};
const BILL: PlannedBill = { id: "b", title: "SECRET Loan", amount_minor: 1_500_000, category: null, due_date: "2026-12-20", repeats_monthly: false, paid_on: null, status: "overdue" };
const GOAL: Goal = { id: "g", user_id: "u", title: "SECRET Trip", target_minor: 10_000_000, current_minor: 0, status: "active", progress_pct: 0, monthly_plan_minor: 1_000_000, saved_this_month_minor: 0 };
const BUDGET: Budget = { id: "l", user_id: "u", category: "Food", limit_minor: 9_000_000, spent_minor: 7_850_000, remaining_minor: 1_150_000, period: "monthly" };
const PURCHASE: PurchaseAnalysis = {
  outcome: "fits", verdict: "covered", safer_amount_minor: 3_926_600, protections: [], reasons: [], missing_data: [], purchase_amount_minor: 2_000_000, category: null,
  unbudgeted_category: null, period_start: "2026-12-01", period_end: "2026-12-31", income_minor: 42_000_000, carried_over_minor: 0, expense_minor: 23_323_400,
  net_before_minor: 18_676_600, net_after_minor: 16_676_600, set_aside_in_budgets_minor: 2_250_000, safe_to_spend_before_minor: 3_926_600, safe_to_spend_after_minor: 1_926_600,
  shortfall_minor: 0, category_budget_remaining_before_minor: null, category_budget_remaining_after_minor: null,
};
const reply = (over: Partial<CopilotResponse> = {}, reason: string | null = null): CopilotResponse => ({
  response: "You can spend **39,266 ₸**.", key_facts: [{ code: "spending", text: "Spent this month: 233,234 ₸." }], data_limitations: [], suggested_questions: [],
  disclaimer: "This is illustrative guidance, not financial advice.", authoritative_facts: {} as CopilotResponse["authoritative_facts"], withdrawal_analysis: null, product_search_results: null,
  conversation_id: null, conversation_persisted: false, read_only: true, snapshot_only: true,
  ai_metadata: { generated: reason === null, fallback_used: reason !== null, provider: "openrouter", model: "some/model", fallback_reason: reason }, ...over,
});

let host: HTMLDivElement;
let unmount = () => {};
const session: { logout?: () => Promise<void> } = {};
function SignOut() { const { logout } = useAuth(); useEffect(() => { session.logout = logout; }, [logout]); return null; }

beforeAll(() => { (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true; });
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-24T20:00:00Z") });
  m.chat.mockReset().mockResolvedValue(reply());
  m.me.mockReset().mockResolvedValue({ id: "u", name: "Aida", email: "a@example.com" });
  m.logout.mockReset().mockResolvedValue(undefined);
  m.finance.getSummary.mockReset().mockResolvedValue(SUMMARY);
  m.finance.getBills.mockReset().mockResolvedValue([BILL]);
  m.finance.getGoals.mockReset().mockResolvedValue([GOAL]);
  m.finance.getBudgets.mockReset().mockResolvedValue([BUDGET]);
  host = document.body.appendChild(document.createElement("div"));
});
afterEach(() => { unmount(); act(clearConversation); host.remove(); localStorage.clear(); window.history.replaceState(null, "", "/"); vi.useRealTimers(); });

async function show(locale: "en" | "ru" = "en") {
  localStorage.setItem("arqau-locale", locale);
  const root = createRoot(host);
  unmount = () => act(() => root.unmount());
  await act(async () => root.render(<LanguageProvider><AuthProvider><SignOut /><AssistantPage /></AuthProvider></LanguageProvider>));
}
const text = (root: Element = host) => root.textContent!.replace(/\s/g, " ");
const button = (label: string) => [...host.querySelectorAll("button")].find((item) => text(item).trim() === label)!;
const click = (label: string) => act(async () => button(label).click());
const box = () => host.querySelector("textarea")!;
const type = (value: string) => act(async () => {
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(box(), value);
  box().dispatchEvent(new Event("input", { bubbles: true }));
});
const key = (init: KeyboardEventInit) => act(async () => { box().dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init })); });
const send = async (value: string) => { await type(value); await key({ key: "Enter" }); };
const turns = () => host.querySelectorAll('[role="log"] > li');

describe("who wrote the answer", () => {
  it.each([["en", "Written by AI, amounts checked"], ["ru", "Ответ написан ИИ, суммы сверены"]] as const)("an AI answer says so (%s)", async (locale, label) => {
    await show(locale);
    await send("How much?");
    expect(text()).toContain(label);
    expect(text()).not.toContain(locale === "en" ? "without AI" : "без ИИ");
  });

  it.each([
    ["provider_no_credit", "The AI is not available right now."], ["not_configured", "The AI is not available right now."], ["something_new", "The AI is not available right now."],
    ["provider_timeout", "The AI took too long."], ["local_rate_limit", "You have used this hour's AI answers."],
    ["unsupported_amount", "did not pass our check"], ["malformed_response", "did not pass our check"],
  ])("a calculated answer is never called AI: %s", async (reason, words) => {
    m.chat.mockResolvedValue(reply({}, reason));
    await show();
    await send("How much?");
    expect(text()).toContain("Calculated by ARQAU, without AI");
    expect(text()).toContain(words);
    expect(text()).not.toContain("Written by AI");
    expect(text()).not.toMatch(/openrouter|some\/model|provider_|_/); // nothing internal
  });
});

describe("the conversation", () => {
  it("sends once while waiting, keeps what is being typed, and passes only earlier questions on", async () => {
    let answer!: (value: CopilotResponse) => void;
    m.chat.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));
    await show();
    await send("Can I buy it for 20,000?");
    await send("And for 30,000?");
    await key({ key: "Enter" });
    expect(m.chat).toHaveBeenCalledTimes(1);
    expect(m.chat.mock.calls[0].slice(0, 2)).toEqual(["Can I buy it for 20,000?", []]);
    expect(box().value).toBe("And for 30,000?");
    await act(async () => answer(reply()));
    await key({ key: "Enter" });
    expect(m.chat.mock.calls[1].slice(0, 2)).toEqual(["And for 30,000?", ["Can I buy it for 20,000?"]]);
    expect(box().value).toBe("");
  });

  it("starts a new line with Shift+Enter and never sends an empty question", async () => {
    await show();
    await type("How");
    await key({ key: "Enter", shiftKey: true });
    await type("   ");
    await key({ key: "Enter" });
    expect(m.chat).not.toHaveBeenCalled();
    expect(button("Ask").disabled).toBe(true);
  });

  it("retries in the same place", async () => {
    m.chat.mockRejectedValueOnce(new ApiError("Server error", 503));
    await show();
    await send("How much?");
    expect(host.querySelector('[role="alert"]')).not.toBeNull();
    await click("Try again");
    expect(turns()).toHaveLength(1);
    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(m.chat.mock.calls[1].slice(0, 2)).toEqual(["How much?", []]);
  });

  it("can be stopped, and a late answer changes nothing", async () => {
    let answer!: (value: CopilotResponse) => void;
    m.chat.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));
    await show();
    await send("How much?");
    await click("Stop");
    expect(m.chat.mock.calls[0][2].aborted).toBe(true);
    await act(async () => answer(reply()));
    expect(text()).toContain("You stopped this question.");
    expect(text()).not.toContain("Written by AI");
    await click("Ask again");
    expect(text()).toContain("Written by AI");
  });

  it("gives up after a limit instead of waiting for ever", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"], now: new Date("2026-12-24T20:00:00Z") });
    m.chat.mockImplementation(() => new Promise(() => {}));
    await show();
    await send("How much?");
    await act(async () => { vi.advanceTimersByTime(9_000); });
    expect(text()).toContain("Still working");
    await act(async () => { vi.advanceTimersByTime(ANSWER_LIMIT_MS); });
    expect(text()).toContain("No answer arrived in time");
    expect(m.chat.mock.calls[0][2].aborted).toBe(true);
  });

  it("stays while moving between pages, and ends with a new one or a sign-out", async () => {
    await show();
    await send("How much?");
    unmount();
    await show();
    expect(turns()).toHaveLength(1);
    await click("New conversation");
    expect(turns()).toHaveLength(0);
    await send("How much?");
    await act(async () => { await session.logout!(); });
    expect(turns()).toHaveLength(0);
  });

  it("is never shown to another account", async () => {
    await show();
    await send("How much?");
    unmount();
    m.me.mockResolvedValue({ id: "other", name: "B", email: "b@example.com" });
    await show();
    expect(turns()).toHaveLength(0);
  });

  it("asks a question from the dashboard once", async () => {
    window.history.replaceState(null, "", "/dashboard/ai?q=How%20much%3F");
    await show();
    expect(m.chat).toHaveBeenCalledTimes(1);
    expect(window.location.search).toBe("");
  });
});

describe("a question tapped on the dashboard", () => {
  it("waits for the answer on its way instead of getting lost", async () => {
    let answer!: (value: CopilotResponse) => void;
    m.chat.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));
    await show();
    await send("How much?");
    unmount();
    window.history.replaceState(null, "", "/dashboard/ai?q=And%20why%3F");
    await show();
    expect(m.chat).toHaveBeenCalledTimes(1);
    await act(async () => answer(reply()));
    expect(m.chat).toHaveBeenCalledTimes(2);
    expect(m.chat.mock.calls[1].slice(0, 2)).toEqual(["And why?", ["How much?"]]);
    expect(turns()).toHaveLength(2);
  });

  it("is dropped with a new conversation", async () => {
    m.chat.mockImplementationOnce(() => new Promise(() => {}));
    await show();
    await send("How much?");
    unmount();
    window.history.replaceState(null, "", "/dashboard/ai?q=And%20why%3F");
    await show();
    await click("New conversation");
    expect(m.chat).toHaveBeenCalledTimes(1);
    expect(turns()).toHaveLength(0);
  });
});

describe("the answer", () => {
  it("shows the server's result before and after", async () => {
    m.chat.mockResolvedValue(reply({ purchase_analysis: PURCHASE }));
    await show();
    await send("Can I afford 20,000?");
    const cells = [...host.querySelectorAll("table tbody tr")].map((row) => [...row.children].map((cell) => text(cell)));
    expect(cells).toEqual([["Safe to spend", "39,266 ₸", "19,266 ₸"], ["Left this month", "186,766 ₸", "166,766 ₸"]]);
  });

  it("lists bills by name, overdue ones marked", async () => {
    m.chat.mockResolvedValue(reply({
      related_records: ["bills"],
      authoritative_facts: { bills: [{ title: "Loan", amount_minor: 3_000_000, due_date: "2026-11-20", overdue: true, payments: 2 }, { title: "Internet", amount_minor: 1_200_000, due_date: "2026-12-31", overdue: false, payments: 1 }] } as CopilotResponse["authoritative_facts"],
    }));
    await show("ru");
    await send("Какие счета оплатить первыми?");
    const rows = [...host.querySelectorAll('[role="log"] ul li')].map((row) => text(row));
    expect(rows[0]).toContain("Просрочен с 20 нояб. 2026 г., платежей: 2");
    expect(rows[1]).toContain("Оплатить до 31 дек. 2026 г.");
  });

  it("formats text, keeps amounts whole and shows no markup or HTML", async () => {
    m.chat.mockResolvedValue(reply({ response: "Two **steps** by 29 December 2026, 28 000 ₸:\n\n1. Pay **1 200,50 ₸**\n2. Wait\n\n<img src=x onerror=alert(1)>" }));
    await show();
    await send("How?");
    expect([...turns()[0].querySelectorAll("strong")].map((item) => text(item))).toEqual(["steps", "28 000 ₸", "1 200,50 ₸"]);
    expect(turns()[0].querySelectorAll(".list-decimal li")).toHaveLength(2);
    expect(turns()[0].querySelector("img")).toBeNull();
    expect(text()).not.toContain("**");
  });

  it("offers up to three ways to go on, never one already asked, and no disclaimer in every answer", async () => {
    m.chat.mockResolvedValue(reply({ suggested_questions: ["how much? ", "A?", "B?", "B?", "C?", "D?"] }));
    await show();
    await send("How much?");
    expect([...host.querySelectorAll('[aria-label="Continue with"] button')].map((item) => item.textContent)).toEqual(["A?", "B?", "C?"]);
    expect(text()).not.toContain("illustrative guidance");
  });
});

describe("the start", () => {
  it("asks about this person's month without giving away the names they wrote", async () => {
    const records = { summary: SUMMARY, bills: [BILL], goals: [GOAL], budgets: [BUDGET] };
    const questions = startQuestions(records, TODAY, "en");
    expect(questions).toEqual(["Which bills should I pay first?", "How much can I spend this week?", "How is my Food budget?", "Am I on track with my savings goal?"]);
    expect(startQuestions({ summary: SUMMARY }, TODAY, "ru").map((item) => item.replace(/\s/g, " "))).toContain("Могу ли я позволить себе покупку за 15 000 ₸?");
    expect(startQuestions({ summary: { ...SUMMARY, reserve_minor: 30_000_000, safe_to_spend_minor: 0 } }, TODAY, "en")[0]).toBe("Why is nothing left to spend this month?");
    expect(questions.join()).not.toContain("SECRET");
  });

  it("works when the figures cannot be loaded, and hides the questions once the conversation starts", async () => {
    for (const load of Object.values(m.finance)) load.mockRejectedValue(new ApiError("down", 503));
    await show();
    const first = "How much can I spend this week?";
    expect(button(first)).toBeDefined();
    await click(first);
    expect(m.chat).toHaveBeenCalledTimes(1);
    expect(button("What do I spend the most on?")).toBeUndefined();
  });

  it("shows the same figures as Finance", async () => {
    await show();
    expect(text(host.querySelector("aside")!)).toContain("39,266 ₸About 5,609 ₸ a day");
  });
});

describe("the server's verdict and pictures", () => {
  const change = (category: string, direction: "more" | "less" | "same" | "new", current: number, previous: number, percent: number | null) =>
    ({ category, direction, current_minor: current, previous_minor: previous, change_minor: Math.abs(current - previous), change_percent: percent });
  const FACTS = {
    income_amount_minor: 40_500_000, total_spending_minor: 22_300_000, upcoming_bills_unpaid_minor: 4_000_000, budgets_set_aside_minor: 2_250_000,
    goals_set_aside_minor: 2_500_000, reserve_target_minor: 6_000_000, safe_to_spend_minor: 3_450_000,
    month: { money_minor: 40_500_000, short_minor: 0, other_spending_minor: 1_050_000, days_left: 5 },
    top_spending_categories: [{ category: "Housing", amount_minor: 12_000_000, transaction_count: 1 }, { category: "Food", amount_minor: 9_250_000, transaction_count: 3 }],
    spending_comparison: {
      current_start: "2026-12-01", current_end: "2026-12-27", previous_start: "2026-11-01", previous_end: "2026-11-27", records_start: null,
      total: change("", "less", 22_300_000, 26_440_000, 16),
      categories: [change("Clothes", "less", 0, 4_800_000, 100), change("Food", "more", 7_850_000, 7_130_000, 10), change("Health", "new", 360_000, 0, null), change("Housing", "same", 12_000_000, 12_000_000, 0)],
    },
  } as unknown as CopilotResponse["authoritative_facts"];
  const NO: PurchaseAnalysis = { ...PURCHASE, outcome: "exceeds_income", verdict: "exceeds_money_left", purchase_amount_minor: 30_000_000 };
  const picture = () => host.querySelector('[role="log"] section');

  it.each([
    ["en", null, "300,000 ₸"], ["en", "contradicts_server", "300,000 ₸"], ["ru", null, "300 000 ₸"], ["ru", "contradicts_server", "300 000 ₸"],
  ] as const)("the verdict stands above the explanation, whoever wrote it (%s, %s)", async (locale, reason, amount) => {
    m.chat.mockResolvedValue(reply({ response: "EXPLANATION", purchase_analysis: NO }, reason));
    await show(locale);
    await send("Can I buy it?");
    const words = locale === "en" ? "It costs more than you have left this month." : "Это больше, чем осталось у вас в этом месяце.";
    expect(text()).toContain(amount);
    expect(text().indexOf(words)).toBeGreaterThan(-1);
    expect(text().indexOf(words)).toBeLessThan(text().indexOf("EXPLANATION"));
    if (reason) expect(text()).toContain(locale === "en" ? "did not match our calculation" : "не совпал с нашим расчётом");
  });

  it("early pay has its verdict too", async () => {
    m.chat.mockResolvedValue(reply({ withdrawal_analysis: { requested_amount_minor: 30_000_000, requestability: { requestable: false } } as CopilotResponse["withdrawal_analysis"] }));
    await show();
    await send("Can I take 300,000 early?");
    expect(text()).toContain("You cannot request this amount now.");
  });

  it.each([
    ["en", "month_breakdown", null, ["Spent223,000 ₸", "Unpaid bills40,000 ₸", "Reserve60,000 ₸", "Safe to spend34,500 ₸"]],
    ["ru", "month_breakdown", "provider_no_credit", ["Потрачено223 000 ₸", "Можно потратить34 500 ₸"]],
    ["en", "category_breakdown", "provider_no_credit", ["Expenses this month: 223,000 ₸. Income: 405,000 ₸", "Housing120,000 ₸", "Food92,500 ₸", "Everything else10,500 ₸"]],
    ["ru", "category_breakdown", null, ["Расходы за месяц: 223 000 ₸. Доходы: 405 000 ₸", "Остальное10 500 ₸"]],
    ["en", "spending_comparison", null, ["71,300 ₸ then, 78,500 ₸ now", "7,200 ₸ more (10%)", "48,000 ₸ less (100%)", "Nothing then, 3,600 ₸ now", "No change", "All spending", "41,400 ₸ less (16%)"]],
    ["ru", "spending_comparison", "provider_no_credit", ["Тогда 71 300 ₸, сейчас 78 500 ₸", "7 200 ₸ больше (10%)", "48 000 ₸ меньше (100%)", "Без изменений", "Все траты"]],
  ] as const)("draws the server's figures (%s, %s, %s)", async (locale, visual, reason, words) => {
    m.chat.mockResolvedValue(reply({ authoritative_facts: FACTS, visuals: [visual] }, reason));
    await show(locale);
    await send("Why?");
    const drawn = text(host.querySelector('[role="log"]')!);
    for (const part of words) expect(drawn).toContain(part);
    expect(drawn).not.toContain(".."); // Russian dates already end in a full stop
  });

  it("an ordinary answer has no picture, and missing figures draw nothing", async () => {
    await show();
    await send("Hello");
    expect(picture()).toBeNull();
    m.chat.mockResolvedValue(reply({ authoritative_facts: { ...FACTS, spending_comparison: null, month: null }, visuals: ["spending_comparison", "month_breakdown"] }));
    await send("Compare");
    expect(picture()).toBeNull();
    expect(text()).not.toContain("Where this month's");
    expect(turns()).toHaveLength(2);
  });
});
