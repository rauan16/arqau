import { act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import Home from "@/app/page";
import { WhatIfPage } from "@/components/app/AuthenticatedPages";
import SmartOnboarding from "@/components/app/SmartOnboarding";
import { LanguageProvider } from "@/lib/language-context";

const analyzePurchase = vi.hoisted(() => vi.fn());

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
beforeEach(() => { host = document.body.appendChild(document.createElement("div")); });
afterEach(() => { unmount(); host.remove(); localStorage.clear(); });

describe.each(["en", "ru"] as const)("screens in %s", (locale) => {
  it("never show an unfilled placeholder", async () => {
    for (const element of [<Home key="home" />, <SmartOnboarding key="onboarding" />]) {
      await show(element, locale);
      expect(host.textContent!.length).toBeGreaterThan(100);
      expect(host.textContent).not.toMatch(/\{\w+\}/);
      unmount();
    }
    unmount = () => {};
  });

  it("landing links to the demo and makes no unsupported promise", async () => {
    await show(<Home />, locale);
    expect(host.querySelector('#top a[href="/demo"]')).not.toBeNull();
    expect(host.textContent).not.toMatch(
      /within a few minutes|optimal|personal manager|priority support|join the companies|120 ₸|450 ₸|в течение нескольких минут|оптимальн|персональный менеджер|приоритетная поддержка|присоединяйтесь к компаниям/i,
    );
  });

  it("purchase check names the budget it uses and forgets a stale answer", async () => {
    const base = {
      outcome: "fits", category: "Food", unbudgeted_category: null, purchase_amount_minor: 5_000_000,
      net_before_minor: 30_000_000, net_after_minor: 25_000_000,
      safe_to_spend_before_minor: 28_000_000, safe_to_spend_after_minor: 25_000_000, shortfall_minor: 0,
      category_budget_remaining_before_minor: 2_000_000, category_budget_remaining_after_minor: -3_000_000,
    };
    await show(<WhatIfPage />, locale);
    const check = async (result: object) => {
      analyzePurchase.mockResolvedValueOnce(result);
      await type(host.querySelector("input")!, "50000");
      await act(async () => { host.querySelector("form")!.requestSubmit(); });
      return host.textContent!.replace(/\s/g, " ");
    };
    const untouched = locale === "en" ? "budgets stay untouched" : "Бюджеты не пострадают";

    const over = await check(base);
    expect(over).toContain(locale === "en" ? "over its limit" : "будет превышен");
    expect(over).not.toContain(untouched);

    const inside = await check({ ...base, category_budget_remaining_after_minor: 0 });
    expect(inside).toContain(locale === "en" ? "inside the Food budget" : "Укладывается в бюджет");

    expect(await check({ ...base, category: null, category_budget_remaining_after_minor: null })).toContain(untouched);
    await type(host.querySelector("input")!, "90000");
    expect(host.textContent).not.toContain(untouched);
  });
});
