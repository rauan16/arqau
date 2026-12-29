import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import PersonalFinancePage from "@/components/app/PersonalFinance";
import { owedPayments } from "@/components/app/finance/Plans";
import { decode } from "@/components/app/finance/Statement";
import { ApiError, type PlannedBill, type Transaction } from "@/lib/api";
import { LanguageProvider } from "@/lib/language-context";

const server = vi.hoisted(() => {
  const names = ["getSummary", "getTransactions", "getBudgets", "getGoals", "getBills", "getSettings", "createTransaction", "updateTransaction", "deleteTransaction", "createBudget", "updateBudget", "deleteBudget", "createGoal", "updateGoal", "deleteGoal", "createBill", "updateBill", "payBill", "deleteBill", "updateSettings", "getReserveAdvice", "getStatementExample", "previewStatement", "importStatement"];
  return Object.fromEntries(names.map((name) => [name, vi.fn()]));
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }));
vi.mock("@/lib/api", async (original) => {
  const real = await original<typeof import("@/lib/api")>();
  return { ...real, api: { ...real.api, finance: server, financial: server } };
});

// 1 March in Kazakhstan, still 28 February in UTC.
const NOW = new Date("2026-02-28T20:00:00Z");
const SUMMARY = {
  total_income_minor: 0, total_expense_minor: 0, net_balance_minor: 0, transaction_count: 4,
  month_start: "2026-03-01", month_end: "2026-03-31",
  month_income_minor: 30_000_000, month_expense_minor: 5_000_000, month_net_minor: 25_000_000, carried_over_minor: 1_000_000,
  bills_unpaid_minor: 4_000_000, budgets_set_aside_minor: 2_000_000, goals_set_aside_minor: 1_000_000, reserve_minor: 3_000_000,
  safe_to_spend_minor: 16_000_000 as number | null, safe_to_spend_per_day_minor: 516_000 as number | null, days_left_in_month: 31,
};
const ITEMS: Transaction[] = [
  { id: "t1", user_id: "u", type: "expense", amount_minor: 5_000_000, category: "Food", description: "market", date: "2026-03-01T00:00:00" },
  { id: "t2", user_id: "u", type: "income", amount_minor: 30_000_000, category: "Salary", date: "2026-03-01T00:00:00" },
  { id: "t3", user_id: "u", type: "expense", amount_minor: 700_000, category: "food ", description: "old", date: "2026-02-10T00:00:00" },
  // No date: made on 1 March in Kazakhstan.
  { id: "t4", user_id: "u", type: "expense", amount_minor: 100, category: "Undated", created_at: "2026-02-28T19:30:00" },
];
const RENT: PlannedBill = { id: "b1", title: "Rent", amount_minor: 2_000_000, category: "Home", due_date: "2026-02-15", repeats_monthly: true, paid_on: null, status: "overdue" };
const NET: PlannedBill = { id: "b2", title: "Net", amount_minor: 500_000, category: null, due_date: "2026-04-01", repeats_monthly: true, paid_on: "2026-03-01", status: "due" };
const GOAL = { id: "g1", user_id: "u", title: "Trip", target_minor: 10_000_000, current_minor: 2_500_000, status: "active", progress_pct: 25, monthly_plan_minor: 1_000_000, saved_this_month_minor: 0 };
const ADVICE = { status: "ready", next_pay: "2026-03-10", usual_pay_minor: 30_000_000, need_minor: 9_000_000, covered_minor: 6_000_000, reserve_minor: 3_000_000, safe_to_spend_minor: 15_500_000 };
const FOUND = {
  first_day: "2025-08-01", last_day: "2026-03-01", found: 12, new: 11, duplicates: 1, skipped: 0, income_minor: 40_000_000, expense_minor: 9_000_000,
  balance_minor: 7_700_000, pay_status: "ready", usual_pay_minor: 30_000_000, next_pay: "2026-03-10", replaces: false,
  bills: [{ title: "Flat", amount_minor: 1_400_000, due_date: "2026-03-05" }, { title: "Loan", amount_minor: 200_000, due_date: "2026-03-07" }],
  newest: [{ date: "2026-03-01", amount_minor: -90_000, text: "Bakery", category: "Food" }],
};
const BUDGET = { id: "l1", user_id: "u", category: "Food", limit_minor: 7_000_000, spent_minor: 5_000_000, remaining_minor: 2_000_000, period: "monthly" };

let host: HTMLDivElement;
let unmount = () => {};

beforeAll(() => {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
  // jsdom does not implement the dialog element's methods.
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  Element.prototype.scrollIntoView = vi.fn();
});
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  for (const call of Object.values(server)) call.mockReset().mockResolvedValue({});
  server.getSummary.mockResolvedValue(SUMMARY);
  server.getTransactions.mockResolvedValue(ITEMS);
  server.getBudgets.mockResolvedValue([BUDGET]);
  server.getGoals.mockResolvedValue([GOAL]);
  server.getBills.mockResolvedValue([NET, RENT]);
  server.getReserveAdvice.mockResolvedValue(ADVICE);
  server.getSettings.mockResolvedValue({ reserve_minor: 3_000_000, carried_over_minor: 1_000_000, month: "2026-03-01" });
  host = document.body.appendChild(document.createElement("div"));
});
afterEach(() => { unmount(); host.remove(); localStorage.clear(); window.location.hash = ""; vi.useRealTimers(); });

async function show(locale: "en" | "ru") {
  localStorage.setItem("arqau-locale", locale);
  const root = createRoot(host);
  unmount = () => act(() => root.unmount());
  await act(async () => root.render(<LanguageProvider><PersonalFinancePage /></LanguageProvider>));
}
const text = () => host.textContent!.replace(/\s/g, " ");
const dialog = () => host.querySelector("dialog");
const button = (name: string, root: ParentNode = host) => {
  const found = [...root.querySelectorAll("button")].find((item) => (item.getAttribute("aria-label") ?? item.textContent!).trim() === name);
  if (!found) throw new Error(`No button "${name}"`);
  return found;
};
const press = (name: string, root?: ParentNode) => act(async () => button(name, root).click());
const input = (label: string, root: ParentNode = dialog()!) => {
  const found = [...root.querySelectorAll("label")].find((item) => item.textContent!.trim().startsWith(label));
  if (!found) throw new Error(`No field "${label}"`);
  return found.querySelector<HTMLInputElement | HTMLSelectElement>("input, select")!;
};
const fill = (label: string, value: string, root?: ParentNode) => act(async () => {
  const element = input(label, root);
  const proto = element instanceof HTMLSelectElement ? HTMLSelectElement : HTMLInputElement;
  Object.getOwnPropertyDescriptor(proto.prototype, "value")!.set!.call(element, value);
  element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
});
const submit = () => act(async () => { dialog()!.querySelector("form")!.requestSubmit(); });
const rows = () => [...host.querySelectorAll("section:has(input[type=search]) li:has(button)")].map((row) => row.textContent!);

describe.each(["en", "ru"] as const)("Finance in %s", (locale) => {
  const T = (en: string, ru: string) => (locale === "en" ? en : ru);

  it("offers the reserve until pay, and turns it on only when asked", async () => {
    await show(locale);
    expect(text()).toMatch(/90.000 ₸/);
    expect(text()).toMatch(/155.000 ₸/);
    expect(server.updateSettings).not.toHaveBeenCalled();
    server.getSettings.mockResolvedValue({ reserve_minor: null, reserve_auto: true, carried_over_minor: null, month: "2026-03-01" });
    await press(T("Keep it automatic", "Считать автоматически"));
    expect(server.updateSettings).toHaveBeenCalledWith({ reserve_auto: true });
    expect(text()).toContain(T("Reserve, automatic", "Резерв, автоматический"));
    await press(T("Set it by hand", "Задать вручную"));
    expect(server.updateSettings).toHaveBeenLastCalledWith({ reserve_auto: false });
  });

  it("says why there is no advice, and works without the advice at all", async () => {
    server.getReserveAdvice.mockResolvedValue({ ...ADVICE, status: "too_short", next_pay: null, need_minor: null, reserve_minor: null, safe_to_spend_minor: null });
    await show(locale);
    expect(text()).toContain(T("three full months", "за три полных месяца"));
    expect(text()).not.toContain(T("Keep it automatic", "Считать автоматически"));
    unmount();
    server.getReserveAdvice.mockRejectedValue(new ApiError("Not Found", 404));
    await show(locale);
    expect(text()).toMatch(/160.000 ₸/);
  });

  it("shows what a statement holds before anything is added", async () => {
    server.getStatementExample.mockResolvedValue({ content: "Date;Amount" });
    server.previewStatement.mockResolvedValue(FOUND);
    await show(locale);
    await press(T("Upload a statement", "Загрузить выписку"));
    await press(T("Try an example", "Попробовать на примере"), dialog()!);
    expect(server.getStatementExample).toHaveBeenCalledWith(locale);
    expect(dialog()!.textContent).toContain("Bakery");
    expect(server.importStatement).not.toHaveBeenCalled();
    const [flat] = dialog()!.querySelectorAll<HTMLInputElement>("fieldset input");
    await act(async () => flat.click());
    await press(T("Add records: 11", "Добавить записи: 11"), dialog()!);
    expect(server.importStatement).toHaveBeenCalledWith({ content: "Date;Amount", bills: [200_000], use_balance: true });
    expect(dialog()).toBeNull();
  });

  it("explains a file that cannot be read", async () => {
    server.getStatementExample.mockResolvedValue({ content: "x" });
    server.previewStatement.mockRejectedValue(new ApiError("No complete records were found in the file.", 422));
    await show(locale);
    await press(T("Upload a statement", "Загрузить выписку"));
    await press(T("Try an example", "Попробовать на примере"), dialog()!);
    expect(dialog()!.textContent).toContain(T("No complete records were found in the file.", "В файле не нашлось ни одной полной записи."));
    server.getStatementExample.mockResolvedValue({ content: "ы".repeat(40_000) });
    await press(T("Try an example", "Попробовать на примере"), dialog()!);
    expect(server.previewStatement).toHaveBeenCalledTimes(1);
    expect(dialog()!.textContent).toContain(T("too large", "слишком большой"));
  });

  it("shows the server's figures and no form on the page", async () => {
    await show(locale);
    expect(text()).toMatch(/160.000 ₸/);
    expect(text()).toMatch(/\+300.000 ₸/);
    expect(text()).toMatch(/260.000 ₸/); // left = 250 000 + 10 000 carried over
    expect(text()).toMatch(/100.000 ₸/); // set aside
    expect(host.querySelector("form")).toBeNull();
    expect(dialog()).toBeNull();
  });

  it("adds income once, even when it is sent twice", async () => {
    let finish: (value: unknown) => void = () => {};
    server.createTransaction.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    await show(locale);
    await press(T("Add income", "Добавить доход"));
    expect(input(T("Date", "Дата")).value).toBe("2026-03-01");
    await fill(T("Amount", "Сумма"), "25 000");
    await fill(T("Category", "Категория"), " Bonus ");
    const form = dialog()!.querySelector("form")!;
    await act(async () => { form.requestSubmit(); form.requestSubmit(); });
    expect(server.createTransaction).toHaveBeenCalledTimes(1);
    expect(server.createTransaction).toHaveBeenCalledWith({ type: "income", amount_minor: 2_500_000, category: "Bonus", description: undefined, date: "2026-03-01" });
    expect(button(T("Close", "Закрыть")).disabled).toBe(true);
    await act(async () => finish({}));
    expect(dialog()).toBeNull();
    expect(host.querySelector('[role="status"].fixed')!.textContent).toContain(T("Income added.", "Доход добавлен."));
    expect(server.getSummary).toHaveBeenCalledTimes(2);
  });

  it("explains a wrong amount and sends nothing", async () => {
    await show(locale);
    await press(T("Add expense", "Добавить расход"));
    await fill(T("Amount", "Сумма"), "0");
    await submit();
    expect(input(T("Amount", "Сумма")).getAttribute("aria-invalid")).toBe("true");
    expect(dialog()!.querySelector('[role="alert"]')).not.toBeNull();
    expect(server.createTransaction).not.toHaveBeenCalled();
  });

  it("edits only what was changed and asks before deleting", async () => {
    await show(locale);
    const edit = () => act(async () => host.querySelector<HTMLButtonElement>("section:has(input[type=search]) li button")!.click());
    await edit();
    await fill(T("Amount", "Сумма"), "40 000");
    await submit();
    expect(server.updateTransaction).toHaveBeenCalledWith("t1", { amount_minor: 4_000_000 });
    await edit();
    await submit();
    expect(server.updateTransaction).toHaveBeenCalledTimes(1);
    await edit();
    await press(T("Delete", "Удалить"));
    expect(server.deleteTransaction).not.toHaveBeenCalled();
    await press(T("Yes, delete", "Да, удалить"));
    expect(server.deleteTransaction).toHaveBeenCalledWith("t1");
  });

  it("does not invite a duplicate when the answer was lost", async () => {
    server.createTransaction.mockRejectedValue(new TypeError("Failed to fetch"));
    await show(locale);
    await press(T("Add expense", "Добавить расход"));
    await fill(T("Amount", "Сумма"), "10");
    await submit();
    expect(dialog()!.textContent).toContain(T("could not confirm", "Не удалось подтвердить"));
    expect(server.getTransactions).toHaveBeenCalledTimes(2);
  });

  it("puts overdue bills first and records a payment either way", async () => {
    await show(locale);
    const list = [...host.querySelectorAll("#plans li")].filter((row) => /Rent|Net/.test(row.textContent!));
    expect(list.map((row) => row.textContent!.slice(0, 3))).toEqual(["Ren", "Net"]);
    expect(list[0].textContent).toContain(T("2 payments to make", "Платежей к оплате: 2"));
    expect(list[1].textContent).toContain(T("Paid", "Оплачен"));
    const pay = T("Mark as paid", "Отметить оплату");
    await press(pay, list[0]);
    await submit();
    expect(server.payBill).toHaveBeenLastCalledWith("b1", { due_date: "2026-02-15", record_expense: true });
    await press(pay, list[0]);
    await act(async () => dialog()!.querySelectorAll<HTMLInputElement>("input[type=radio]")[1].click());
    await submit();
    expect(server.payBill).toHaveBeenLastCalledWith("b1", { due_date: "2026-02-15", record_expense: false });
  });

  it("keeps the dialog and the reason when the server refuses", async () => {
    server.payBill.mockRejectedValue(new ApiError("This payment is already recorded", 409));
    await show(locale);
    await press(T("Mark as paid", "Отметить оплату"));
    await submit();
    expect(dialog()!.textContent).toContain(T("This payment is already recorded", "Этот платёж уже отмечен"));
    expect(server.getBills).toHaveBeenCalledTimes(2);
  });

  it("edits a bill without resending its date", async () => {
    await show(locale);
    await press(T("Edit bill Rent", "Изменить счёт «Rent»"));
    await fill(T("Category", "Категория"), "");
    await submit();
    expect(server.updateBill).toHaveBeenCalledWith("b1", { category: null });
  });

  it("saves goals, budgets, the reserve and last month's money", async () => {
    await show(locale);
    await press(T("Add savings", "Пополнить"));
    await fill(T("Amount", "Сумма"), "5 000");
    await submit();
    expect(server.updateGoal).toHaveBeenLastCalledWith("g1", { add_minor: 500_000 });
    await press(T("Edit goal Trip", "Изменить цель «Trip»"));
    await fill(T("Plan per month", "План на месяц"), "");
    await submit();
    expect(server.updateGoal).toHaveBeenLastCalledWith("g1", { monthly_plan_minor: null });
    await press(T("Edit Food budget", "Изменить бюджет «Food»"));
    await fill(T("Limit per month", "Лимит на месяц"), "80 000");
    await submit();
    expect(server.updateBudget).toHaveBeenCalledWith("l1", { limit_minor: 8_000_000 });
    await press(T("Change the reserve", "Изменить резерв"));
    await fill(T("Reserve", "Неприкосновенный"), "0");
    await submit();
    expect(server.updateSettings).toHaveBeenLastCalledWith({ reserve_minor: 0 });
    await press(T("Change what was left from last month", "Изменить остаток с прошлого месяца"));
    await fill(T("Left from", "Осталось с"), "");
    await submit();
    expect(server.updateSettings).toHaveBeenLastCalledWith({ carried_over_minor: null });
  });

  it("filters the history", async () => {
    await show(locale);
    expect(rows()).toHaveLength(3); // this month, with the undated one
    await fill(T("Period", "Период"), "last", host);
    expect(rows()).toHaveLength(1);
    await fill(T("Period", "Период"), "all", host);
    await fill(T("Category", "Категория"), "food", host);
    expect(rows()).toHaveLength(2); // "Food" and "food "
    await fill(T("Search", "Поиск"), "nothing like this", host);
    expect(rows()).toHaveLength(0);
    await press(T("Show all transactions", "Показать все операции"));
    expect(rows()).toHaveLength(4);
    await press(T("Income", "Доходы"));
    expect(rows()).toHaveLength(1);
  });

  it("loads older records on request", async () => {
    server.getSummary.mockResolvedValue({ ...SUMMARY, transaction_count: 501 });
    await show(locale);
    await press(T("Load older", "Загрузить более ранние"));
    expect(server.getTransactions).toHaveBeenLastCalledWith(500, 500);
  });

  it("explains an empty start", async () => {
    server.getSummary.mockResolvedValue({ ...SUMMARY, transaction_count: 0, safe_to_spend_minor: null, safe_to_spend_per_day_minor: null });
    for (const name of ["getTransactions", "getBills", "getGoals", "getBudgets"]) server[name].mockResolvedValue([]);
    await show(locale);
    expect(text()).toContain(T("Add this month's income to see how much you can spend.", "Добавьте доход за этот месяц"));
    for (const note of [T("No transactions yet", "Операций пока нет"), T("No bills yet", "Счетов пока нет"), T("No goals yet", "Целей пока нет"), T("No budgets yet", "Бюджетов пока нет")]) expect(text()).toContain(note);
  });

  it("says by how much the month is short", async () => {
    server.getSummary.mockResolvedValue({ ...SUMMARY, month_net_minor: 5_000_000, safe_to_spend_minor: 0, safe_to_spend_per_day_minor: 0 });
    await show(locale);
    expect(text()).toMatch(locale === "en" ? /40.000 ₸ short/ : /Не хватает 40.000 ₸/);
  });

  it("never calls a failed load empty, and recovers", async () => {
    server.getSummary.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await show(locale);
    expect(host.querySelector('[role="alert"]')).not.toBeNull();
    expect(text()).not.toContain(T("No transactions yet", "Операций пока нет"));
    await press(T("Try again", "Повторить"));
    expect(rows()).toHaveLength(3);
  });

  it("opens bills from the What-if link", async () => {
    window.location.hash = "#plans";
    await show(locale);
    expect(host.querySelector('.xl\\:hidden [aria-pressed="true"]')!.textContent).toContain(T("Bills", "Счета"));
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  });
});

it("counts the unpaid payments of a monthly bill", () => {
  expect(owedPayments({ ...RENT, due_date: "2025-12-31" }, "2026-03")).toBe(4);
  expect(owedPayments({ ...RENT, repeats_monthly: false }, "2026-03")).toBe(1);
  expect(owedPayments(NET, "2026-03")).toBe(1);
});

it("reads files in the old Windows encoding too", () => {
  expect(decode(new TextEncoder().encode("Дата").buffer as ArrayBuffer)).toBe("Дата");
  expect(decode(new Uint8Array([0xc4, 0xe0, 0xf2, 0xe0]).buffer)).toBe("Дата");
});
