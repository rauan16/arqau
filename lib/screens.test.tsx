import { act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import Home from "@/app/page";
import { GetMoneyPage, WhatIfPage } from "@/components/app/AuthenticatedPages";
import { AuthPage } from "@/components/app/auth/AuthPage";
import WaitlistPage from "@/components/app/auth/WaitlistPage";
import { LanguageProvider } from "@/lib/language-context";

const analyzePurchase = vi.hoisted(() => vi.fn());
const ewa = vi.hoisted(() => ({ getCalculation: vi.fn(), getRequests: vi.fn(), cancelRequest: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/auth-context", () => ({ useAuth: () => ({ user: { name: "Aida", email: "a@example.com" } }) }));
vi.mock("@/lib/api", async (original) => {
  const real = await original<typeof import("@/lib/api")>();
  return {
    ...real,
    api: {
      ...real.api,
      finance: { ...real.api.finance, getBudgets: async () => [{ id: "b", category: "Food" }] },
      financial: { ...real.api.financial, analyzePurchase },
      ewa: { ...real.api.ewa, ...ewa },
      invitations: { ...real.api.invitations, mine: async () => [] },
      employments: { ...real.api.employments, invitations: async () => [] },
    },
  };
});

let host: HTMLDivElement;
let unmount: () => void = () => {};

async function show(element: ReactElement, locale: "en" | "ru") {
  localStorage.setItem("arqau-locale", locale);
  const root = createRoot(host);
  unmount = () => act(() => root.unmount());
  await act(async () => root.render(<LanguageProvider>{element}</LanguageProvider>));
}

function type(input: HTMLInputElement | HTMLSelectElement, value: string) {
  const proto = input instanceof HTMLSelectElement ? HTMLSelectElement : HTMLInputElement;
  Object.getOwnPropertyDescriptor(proto.prototype, "value")!.set!.call(input, value);
  return act(async () => {
    input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
  });
}

beforeAll(() => {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
  const observer = class { observe() {} unobserve() {} disconnect() {} };
  vi.stubGlobal("IntersectionObserver", observer);
  vi.stubGlobal("ResizeObserver", observer);
  window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as never;
});
beforeEach(() => { analyzePurchase.mockReset(); host = document.body.appendChild(document.createElement("div")); });
afterEach(() => { unmount(); host.remove(); localStorage.clear(); });

describe.each(["en", "ru"] as const)("screens in %s", (locale) => {
  it("never show an unfilled placeholder", async () => {
    for (const element of [<Home key="home" />, <WaitlistPage key="signup" />, <AuthPage key="login" mode="login" />]) {
      await show(element, locale);
      expect(host.textContent!.length).toBeGreaterThan(100);
      expect(host.textContent).not.toMatch(/\{\w+\}/);
      unmount();
    }
    unmount = () => {};
  });

  it("landing leads visitors to early access, never to an account form", async () => {
    await show(<Home />, locale);
    const targets = [...host.querySelectorAll("a")].map((a) => a.getAttribute("href")!).filter((href) => !href.startsWith("#"));
    expect(new Set(targets)).toEqual(new Set(["/signup", "/login", "/demo"]));
    expect(host.textContent).not.toMatch(/create (an )?account|register a company|new account|создать аккаунт|создайте аккаунт|новый аккаунт|зарегистрировать/i);
  });

  it("landing links to the demo and makes no unsupported promise", async () => {
    await show(<Home />, locale);
    expect(host.querySelector('#top a[href="/demo"]')).not.toBeNull();
    expect(host.textContent).not.toMatch(
      /within a few minutes|optimal|personal manager|priority support|join the companies|120 ₸|450 ₸|в течение нескольких минут|оптимальн|персональный менеджер|приоритетная поддержка|присоединяйтесь к компаниям/i,
    );
  });

  const T = (en: string, ru: string) => (locale === "en" ? en : ru);
  const text = () => host.textContent!.replace(/\s/g, " ").replace(/(\d)[, ](?=\d{3})/g, "$1 ");
  const row = (kind: string, needed_minor: number, short_minor = 0) =>
    ({ kind, needed_minor, covered_minor: needed_minor - short_minor, short_minor, short_before_minor: 0 });
  // 188,000 left; bills 40,000, budgets 22,500, goals 25,000, reserve 60,000.
  const base = {
    outcome: "uses_budgets", verdict: "uses_goals", safer_amount_minor: 4_050_000, reasons: ["uses_goals"], missing_data: [] as string[],
    protections: [row("goals", 2_500_000, 950_000), row("reserve", 6_000_000), row("budgets", 2_250_000), row("bills", 4_000_000)],
    category: null as string | null, unbudgeted_category: null, purchase_amount_minor: 5_000_000,
    income_minor: 42_000_000, carried_over_minor: 0, expense_minor: 23_200_000,
    net_before_minor: 18_800_000, net_after_minor: 13_800_000, set_aside_in_budgets_minor: 2_250_000,
    safe_to_spend_before_minor: 4_050_000, safe_to_spend_after_minor: 0, shortfall_minor: 950_000,
    category_budget_remaining_before_minor: null as number | null, category_budget_remaining_after_minor: null as number | null,
  };
  const check = async (result: object, price = "50000") => {
    analyzePurchase.mockResolvedValueOnce(result);
    await type(host.querySelector("input")!, price);
    await act(async () => { host.querySelector("form")!.requestSubmit(); });
    return text();
  };

  const wages = {
    earned_amount_minor: 0, policy_limit_minor: 0, reserved_amount_minor: 0, paid_amount_minor: 0, available_amount_minor: 0,
    max_requestable_amount_minor: 0, can_request_withdrawal: false, eligibility_reasons: [] as string[],
  };

  it("a request is cancelled only after a second question", async () => {
    ewa.getCalculation.mockResolvedValue(wages);
    ewa.getRequests.mockResolvedValue([{ id: "r", amount_minor: 2_000_000, status: "pending", created_at: "2026-09-01T00:00:00Z" }]);
    ewa.cancelRequest.mockClear().mockResolvedValue({});
    await show(<GetMoneyPage />, locale);
    const press = (label: string) => act(async () => [...host.querySelectorAll("button")].find((b) => b.textContent === label)!.click());
    await press(T("Cancel", "Отменить"));
    expect(text()).toContain(T("Cancel the request for 20 000 ₸?", "Отменить запрос на 20 000 ₸?"));
    await press(T("Back", "Назад"));
    expect(ewa.cancelRequest).not.toHaveBeenCalled();
    await press(T("Cancel", "Отменить"));
    await press(T("Yes, cancel", "Да, отменить"));
    expect(ewa.cancelRequest.mock.calls).toEqual([["r"]]);
  });

  it("without an employer early pay says what to do instead of showing zeros", async () => {
    ewa.getCalculation.mockResolvedValue({ ...wages, eligibility_reasons: ["NO_EMPLOYMENT"] });
    ewa.getRequests.mockResolvedValue([]);
    await show(<GetMoneyPage />, locale);
    expect(text()).toContain(T("Ask them to invite you", "Попросите его пригласить вас"));
    expect(text()).not.toContain("0 ₸");
  });

  it("purchase check answers every question on one screen", async () => {
    await show(<WhatIfPage />, locale);
    const shown = await check(base);
    expect(shown).toContain(T("Possible, but it uses 9 500 ₸ planned for your goals", "Можно, но придётся взять 9 500 ₸, запланированные на цели"));
    expect(shown).toMatch(/188 000 ₸ → 138 000 ₸/);
    // The same figure as on the dashboard, before and after.
    expect(shown).toContain(T("Safe to spend40 500 ₸ → 0 ₸", "Можно потратить40 500 ₸ → 0 ₸"));
    expect(shown).toContain(T("Safer amount", "Безопаснее потратить до"));
    expect(shown).toContain(T("40 000 ₸ covered", "40 000 ₸ обеспечено"));
    expect(shown).toContain(T("9 500 ₸ short of 25 000 ₸", "не хватает 9 500 ₸ из 25 000 ₸"));
    // The calculation adds up to the same missing amount.
    expect(host.querySelector("details")!.textContent!.replace(/\s/g, " ")).toMatch(new RegExp(T("Missing", "Не хватает") + "9.500 ₸"));

    analyzePurchase.mockClear();
    analyzePurchase.mockResolvedValueOnce({
      ...base, verdict: "covered", outcome: "fits", reasons: [], purchase_amount_minor: 4_050_000, shortfall_minor: 0,
      protections: base.protections.map((item) => row(item.kind, item.needed_minor)),
    });
    const use = [...host.querySelectorAll("button")].find((b) => b.textContent === T("Use this amount", "Подставить эту сумму"))!;
    await act(async () => use.click());
    expect(analyzePurchase).toHaveBeenCalledWith(4_050_000, undefined);
    expect(host.querySelector("input")!.value).toBe("40500");
    expect(text()).toContain(T("It fits. Still covered: bills, budgets, goals and reserve", "Укладывается. По-прежнему обеспечены: счета, бюджеты, цели и резерв"));
  });

  it("purchase check never calls a purchase fine for a budget it breaks", async () => {
    await show(<WhatIfPage />, locale);
    const over = await check({ ...base, outcome: "fits", verdict: "over_budget", category: "Food", category_budget_remaining_after_minor: -3_000_000 });
    expect(over).toContain(T("Food budget would be 30 000 ₸ over its limit", "«Food» будет превышен на 30 000 ₸"));
    expect(over).not.toMatch(/It fits|Укладывается/);
    expect(await check({ ...base, category: "Food", category_budget_remaining_after_minor: 0 })).toContain(T("would stay in the Food budget", "В бюджете «Food» останется"));
  });

  it("purchase check forgets a stale answer and says what it did not count", async () => {
    await show(<WhatIfPage />, locale);
    const shown = await check({
      ...base, outcome: "fits", verdict: "covered", missing_data: ["bills", "reserve", "goal_plan", "category_budget"], unbudgeted_category: "Cars",
      protections: base.protections.map((item) => row(item.kind, 0)),
    });
    expect(shown).toContain(T("Not set, so not counted", "Не указано и не учтено"));
    expect(shown).toContain("Cars");
    expect(host.querySelector('a[href="/dashboard/finance#plans"]')!.textContent).toBe(T("Add bills and a reserve", "Добавить счета и резерв"));
    await type(host.querySelector("input")!, "90000");
    expect(text()).not.toContain(T("It fits", "Укладывается"));
  });

  it.each([
    ["exceeds_money_left", "more than you have left", "больше, чем осталось"],
    ["already_short", "already 9 500 ₸ short", "уже не хватает 9 500 ₸"],
    ["unknown", "No income is recorded", "не записан"],
  ])("explains the %s result", async (verdict, en, ru) => {
    await show(<WhatIfPage />, locale);
    const unknown = verdict === "unknown" ? { safer_amount_minor: null, protections: [] } : {};
    expect(await check({ ...base, ...unknown, verdict })).toContain(T(en, ru));
  });

  it("says why an amount is not accepted", async () => {
    await show(<WhatIfPage />, locale);
    analyzePurchase.mockClear();
    expect(await check(base, "30 000 000")).toContain(T("The largest amount ARQAU accepts is 21 474 836 ₸", "Наибольшая сумма, которую принимает ARQAU: 21 474 836 ₸"));
    expect(await check(base, "0")).toContain(T("greater than zero", "больше нуля"));
    expect(analyzePurchase).not.toHaveBeenCalled();
  });
});
