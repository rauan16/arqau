import { act, type ReactElement } from "react";
import { NextRequest } from "next/server";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as signOut } from "@/app/api/auth/logout/route";
import { POST as signIn } from "@/app/api/auth/login/route";
import { POST as renew } from "@/app/api/auth/refresh/route";
import { POST as signUp } from "@/app/api/auth/register/route";
import { POST as joinWaitlist } from "@/app/api/waitlist/route";
import { AuthPage } from "@/components/app/auth/AuthPage";
import WaitlistPage from "@/components/app/auth/WaitlistPage";
import Onboarding from "@/components/app/auth/Onboarding";
import LanguageSync from "@/components/app/LanguageSync";
import RequireAuth from "@/components/app/RequireAuth";
import { ApiError, type FinanceSummary } from "@/lib/api";
import { AuthProvider, useAuth } from "@/lib/auth-context";
import { resetCsrfConfig } from "@/lib/csrf";
import { LanguageProvider, useLocale } from "@/lib/language-context";
import { safeNext } from "@/lib/nextPath";

const m = vi.hoisted(() => ({
  auth: { login: vi.fn(), register: vi.fn(), logout: vi.fn(), me: vi.fn(), savePreferences: vi.fn() },
  finance: { getSummary: vi.fn(), createTransaction: vi.fn() },
  waitlist: { join: vi.fn() },
  replace: vi.fn(),
}));
const router = vi.hoisted(() => ({ current: {} as object }));
router.current = { replace: m.replace, push: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router.current, usePathname: () => window.location.pathname }));
vi.mock("@/lib/api", async (original) => {
  const real = await original<typeof import("@/lib/api")>();
  return { ...real, api: { ...real.api, auth: m.auth, finance: m.finance, waitlist: m.waitlist } };
});

const PERSON = { id: "u1", email: "a@example.com", name: "Aida" };
const SUMMARY: FinanceSummary = {
  total_income_minor: 0, total_expense_minor: 0, net_balance_minor: 0, transaction_count: 0, month_start: "2026-12-01", month_end: "2026-12-31",
  month_income_minor: 0, month_expense_minor: 0, month_net_minor: 0, carried_over_minor: 0, bills_unpaid_minor: 0, budgets_set_aside_minor: 0,
  goals_set_aside_minor: 0, reserve_minor: null, safe_to_spend_minor: null, safe_to_spend_per_day_minor: null, days_left_in_month: 7,
};
const SAVED = { ...SUMMARY, transaction_count: 1, month_income_minor: 30_000_000, month_net_minor: 30_000_000, safe_to_spend_minor: 30_000_000, safe_to_spend_per_day_minor: 4_285_714 };

let host: HTMLDivElement;
let unmount = () => {};
async function show(element: ReactElement, url = "/login", locale: "en" | "ru" | null = "en") {
  window.history.replaceState(null, "", url);
  if (locale) localStorage.setItem("arqau-locale", locale);
  const root = createRoot(host);
  unmount = () => { act(() => root.unmount()); unmount = () => {}; };
  await act(async () => root.render(<AuthProvider><LanguageProvider><LanguageSync />{element}</LanguageProvider></AuthProvider>));
  await act(async () => {});
}
const text = () => host.textContent!.replace(/\s/g, " ");
const input = (name: string) => host.querySelector(`input[name=${name}]`) as HTMLInputElement;
const type = (name: string, value: string) => act(async () => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input(name), value);
  input(name).dispatchEvent(new Event("input", { bubbles: true }));
});
const submit = () => act(async () => { host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
const press = (name: string) => act(async () => { ([...host.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === name) as HTMLElement).click(); });
const signedIn = () => { localStorage.setItem("arqau_token", "token"); m.auth.me.mockResolvedValue(PERSON); };
const fill = async (email = "a@example.com", password = "long-enough") => { await type("email", email); await type("password", password); };
const otherTab = (token: string | null) => act(async () => {
  if (token) localStorage.setItem("arqau_token", token); else localStorage.removeItem("arqau_token");
  window.dispatchEvent(new StorageEvent("storage", { key: "arqau_token", newValue: token, storageArea: localStorage }));
});

beforeAll(() => { (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true; window.scrollTo = () => {}; });
beforeEach(() => {
  [...Object.values(m.auth), ...Object.values(m.finance), m.waitlist.join, m.replace].forEach((mock) => mock.mockReset());
  const start = async () => { signedIn(); return { access_token: "token" }; };
  m.auth.login.mockImplementation(start);
  m.auth.register.mockImplementation(start);
  m.auth.logout.mockImplementation(async () => localStorage.removeItem("arqau_token"));
  m.auth.savePreferences.mockResolvedValue({});
  m.finance.getSummary.mockResolvedValue(SUMMARY);
  host = document.body.appendChild(document.createElement("div"));
});
afterEach(() => { unmount(); host.remove(); localStorage.clear(); sessionStorage.clear(); window.history.replaceState(null, "", "/"); });

describe("signing in", () => {
  it("opens the dashboard, or the page that was asked for", async () => {
    for (const [url, target] of [["/login", "/dashboard"], ["/login?next=%2Fdashboard%2Fai%3Fq%3Dhi", "/dashboard/ai?q=hi"], ["/login?next=https%3A%2F%2Fevil.example", "/dashboard"], ["/login?next=%2F%2Fevil.example", "/dashboard"]]) {
      localStorage.clear(); m.replace.mockReset();
      await show(<AuthPage mode="login" />, url);
      await fill();
      await submit();
      expect(m.replace).toHaveBeenCalledExactlyOnceWith(target);
      unmount();
    }
    expect(m.auth.login).toHaveBeenCalledWith("a@example.com", "long-enough");
  });

  it("asks for what is missing before sending, and moves there", async () => {
    await show(<AuthPage mode="login" />);
    expect(text()).not.toContain("Enter your");
    await submit();
    expect(text()).toContain("Enter your email");
    expect(text()).toContain("Enter your password");
    expect(document.activeElement).toBe(input("email"));
    expect(input("email").getAttribute("aria-invalid")).toBe("true");
    await fill("a@example", "x");
    await submit();
    expect(text()).toContain("Check the address");
    expect(m.auth.login).not.toHaveBeenCalled();
  });

  it("says the same for an unknown email and a wrong password, and can be repeated", async () => {
    m.auth.login.mockRejectedValueOnce(new ApiError("Invalid credentials", 401));
    await show(<AuthPage mode="login" />, "/login", "ru");
    await fill();
    await submit();
    expect(text()).toContain("Неверный email или пароль");
    expect(document.activeElement).toBe(input("password"));
    expect(input("email").value).toBe("a@example.com");
    await submit();
    expect(m.replace).toHaveBeenCalledExactlyOnceWith("/dashboard");
  });

  it("sends once, and stays busy until the next page is there", async () => {
    let answer: (value: unknown) => void = () => {};
    m.auth.login.mockReturnValue(new Promise((done) => { answer = done; }));
    await show(<AuthPage mode="login" />);
    await fill();
    await submit();
    await submit();
    expect(m.auth.login).toHaveBeenCalledOnce();
    const button = () => host.querySelector("button[type=submit]") as HTMLButtonElement;
    expect(button().disabled).toBe(true);
    expect(button().textContent).toBe("Signing in…");
    signedIn();
    await act(async () => answer({ access_token: "token" }));
    expect(button().disabled).toBe(true);
    expect(m.replace).toHaveBeenCalledOnce();
  });

  it("tells how long to wait, and never shows a technical text", async () => {
    await show(<AuthPage mode="login" />);
    await fill();
    for (const [error, words] of [
      [new ApiError("Too many login attempts.", 429, 841), "Try again in 15 min"],
      [new ApiError("Too many login attempts.", 429), "Try again later"],
      [new ApiError("value is not a valid email address: xyz", 422), "Check the address"],
      [new ApiError("Traceback", 500), "server is not responding"],
      [new TypeError("Failed to fetch"), "Could not reach the server"],
    ] as const) {
      m.auth.login.mockRejectedValueOnce(error);
      await submit();
      expect(host.querySelector("[role=alert]")!.textContent).toContain(words);
      expect(text()).not.toMatch(/Traceback|fetch|xyz/);
    }
  });

  it("shows and hides the password without sending", async () => {
    await show(<AuthPage mode="login" />);
    expect(input("password").type).toBe("password");
    await press("Show password");
    expect(input("password").type).toBe("text");
    await press("Show password");
    expect(input("password").type).toBe("password");
    expect(m.auth.login).not.toHaveBeenCalled();
    expect(input("password").autocomplete).toBe("current-password");
  });

  it("offers nothing that does not exist", async () => {
    await show(<AuthPage mode="login" />);
    expect(text()).not.toMatch(/forgot|reset|remember me/i);
    expect(text()).not.toMatch(/\d ₸/);
  });

  it("sends a signed-in visitor on", async () => {
    signedIn();
    await show(<AuthPage mode="login" />, "/login?next=/business");
    expect(m.replace).toHaveBeenCalledExactlyOnceWith("/business");
    expect(host.querySelector("form")).toBeNull();
  });
});

describe("registration", () => {
  beforeEach(() => sessionStorage.setItem("arqau-invitation", "token-from-the-link"));

  it("is closed without an invitation", async () => {
    sessionStorage.clear();
    await show(<AuthPage mode="signup" />, "/invite/register");
    expect(m.replace).toHaveBeenCalledExactlyOnceWith("/signup");
    expect(host.querySelector("form")).toBeNull();
  });

  it("sends the invitation and returns to it", async () => {
    await show(<AuthPage mode="signup" />, "/invite/register");
    await fill(" a@example.com ");
    await submit();
    expect(m.auth.register).toHaveBeenCalledExactlyOnceWith("a@example.com", "long-enough", undefined, "token-from-the-link");
    expect(m.replace).toHaveBeenCalledExactlyOnceWith("/invite");
  });

  it("explains that the address must be the invited one", async () => {
    m.auth.register.mockRejectedValue(new ApiError("Registration is by invitation only", 403));
    await show(<AuthPage mode="signup" />, "/invite/register");
    await fill();
    await submit();
    expect(text()).toContain("Use the email the invitation was sent to");
  });

  it("checks the password like the server and never cuts it", async () => {
    await show(<AuthPage mode="signup" />, "/invite/register");
    expect(text()).toContain("At least 8 characters");
    expect(input("password").maxLength).toBe(-1);
    for (const [password, words] of [["short", "At least 8 characters are needed"], ["п".repeat(37), "too long"], ["x".repeat(73), "too long"]]) {
      await fill("a@example.com", password);
      await submit();
      expect(text()).toContain(words);
      expect(document.activeElement).toBe(input("password"));
    }
    expect(m.auth.register).not.toHaveBeenCalled();
    await type("password", "п".repeat(36));
    await submit();
    expect(m.auth.register).toHaveBeenCalledExactlyOnceWith("a@example.com", "п".repeat(36), undefined, "token-from-the-link");
  });

  it("does not confirm that an address has an account", async () => {
    m.auth.register.mockRejectedValue(new ApiError("Could not create an account with this email", 400));
    await show(<AuthPage mode="signup" />, "/invite/register");
    await fill();
    await submit();
    expect(text()).toContain("Could not create an account with this email");
    expect(m.replace).not.toHaveBeenCalled();
  });
});

describe("early access", () => {
  const THANKS = /We received your request|Мы получили вашу заявку/;

  it.each([["en", "The demo is open. Early access is not open yet.", "Join the waitlist", "Explore the product demo"], ["ru", "Демо уже открыто. Ранний доступ ещё закрыт.", "Оставить заявку", "Посмотреть демо продукта"]] as const)("collects an email in %s", async (locale, title, action, demo) => {
    await show(<WaitlistPage />, "/signup", locale);
    for (const part of [title, action, demo]) expect(text()).toContain(part);
    expect(host.querySelector("input[type=password]")).toBeNull();
    // Nothing else is offered: no way to sign in, no mention of an account.
    expect([...host.querySelectorAll("main a")].map((a) => a.getAttribute("href"))).toEqual(["/privacy", "/demo"]);
    expect(text()).not.toMatch(/account|sign in|log in|аккаунт|войти|регистрац/i);
    await type("email", " a@example.com ");
    await submit();
    expect(m.waitlist.join).toHaveBeenCalledExactlyOnceWith("a@example.com", locale);
    expect(text()).toMatch(THANKS);
    expect(host.querySelector("form")).toBeNull();
    expect(host.querySelector('a[href="/demo"]')).not.toBeNull();
  });

  it("asks for a valid address before sending", async () => {
    await show(<WaitlistPage />, "/signup");
    for (const [value, words] of [["", "Enter your email"], ["a@example", "Check the address"]]) {
      await type("email", value);
      await submit();
      expect(text()).toContain(words);
    }
    expect(document.activeElement).toBe(input("email"));
    expect(m.waitlist.join).not.toHaveBeenCalled();
  });

  it("never thanks for a request that was not saved, and can be repeated", async () => {
    await show(<WaitlistPage />, "/signup");
    await type("email", "a@example.com");
    for (const [error, words] of [
      [new ApiError("x", 503), "was not saved"], [new ApiError("x", 422), "not accepted"], [new ApiError("x", 429, 600), "in 10 min"], [new TypeError("Failed to fetch"), "Could not reach the server"],
    ] as const) {
      m.waitlist.join.mockRejectedValueOnce(error);
      await submit();
      expect(host.querySelector("[role=alert]")!.textContent).toContain(words);
      expect(text()).not.toMatch(THANKS);
      expect(input("email").value).toBe("a@example.com");
    }
    await submit();
    expect(text()).toMatch(THANKS);
  });

  it("the route confirms only what the server confirmed", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://arqau.example");
    resetCsrfConfig();
    const ask = (origin = "https://arqau.example", body: unknown = { email: "a@example.com" }) => joinWaitlist(new NextRequest("https://arqau.example/api/waitlist", { method: "POST", body: JSON.stringify(body), headers: { origin } }));
    const server = vi.fn();
    vi.stubGlobal("fetch", server);
    try {
      expect((await ask("https://evil.example")).status).toBe(403);
      expect((await ask(undefined, { email: 5 })).status).toBe(400);
      expect(server).not.toHaveBeenCalled();
      for (const [answer, status] of [
        [Response.json({ status: "received" }), 200], [new Response("<html>"), 502], [Response.json({ detail: "secret table" }, { status: 503 }), 503], [Response.json({}, { status: 429, headers: { "Retry-After": "60" } }), 429],
      ] as const) {
        server.mockResolvedValueOnce(answer);
        const response = await ask();
        expect(response.status).toBe(status);
        expect(await response.text()).not.toContain("secret");
      }
      server.mockRejectedValue(new TypeError("down")); // also the second try
      expect((await ask()).status).toBe(503);
    } finally { vi.unstubAllGlobals(); vi.unstubAllEnvs(); resetCsrfConfig(); }
  });
});

describe("a session", () => {
  function Person() {
    const { user, logout } = useAuth();
    return <><p>Private data of {user?.name}</p><input name="draft" /><button onClick={() => void logout()}>Sign out</button></>;
  }
  const page = <RequireAuth><Person /></RequireAuth>;

  it("survives a reload, and a server that is down", async () => {
    signedIn();
    await show(page, "/dashboard");
    expect(text()).toContain("Private data of Aida");
    unmount();
    m.auth.me.mockRejectedValue(new ApiError("down", 503));
    await show(page, "/dashboard");
    expect(text()).toContain("You are still signed in");
    expect(text()).not.toContain("Private data");
    expect(localStorage.getItem("arqau_token")).toBe("token");
    expect(m.replace).not.toHaveBeenCalled();
  });

  it("is required, and the whole address is kept", async () => {
    await show(page, "/dashboard/ai?q=a+b");
    expect(text()).not.toContain("Private data");
    expect(m.replace).toHaveBeenCalledExactlyOnceWith("/login?next=%2Fdashboard%2Fai%3Fq%3Da%2Bb");
  });

  it("says so when it has ended", async () => {
    localStorage.setItem("arqau_token", "old");
    m.auth.me.mockRejectedValue(new ApiError("Invalid token", 401));
    await show(page, "/dashboard");
    expect(m.replace).toHaveBeenLastCalledWith("/login?next=%2Fdashboard&ended=1");
    expect(localStorage.getItem("arqau_token")).toBeNull();
    unmount();
    await show(<AuthPage mode="login" />, "/login?next=%2Fdashboard&ended=1");
    expect(text()).toContain("Your session has ended");
  });

  it("ends here after signing out, without leading the next person to the same page", async () => {
    signedIn();
    await show(page, "/dashboard/settings");
    await press("Sign out");
    expect(text()).not.toContain("Private data");
    expect(m.replace).toHaveBeenCalledExactlyOnceWith("/login");
  });

  it("follows another tab that signs out or changes the account", async () => {
    signedIn();
    await show(page, "/dashboard");
    await type("draft", "written by Aida");
    // Aida's own token was renewed there: nothing is lost here.
    await otherTab("renewed");
    expect(input("draft").value).toBe("written by Aida");
    m.auth.me.mockResolvedValue({ id: "u2", email: "b@example.com", name: "Berik" });
    await otherTab("token of another person");
    expect(text()).toContain("Private data of Berik");
    expect(input("draft").value).toBe("");
    await otherTab(null);
    expect(text()).not.toContain("Private data");
  });
});

describe("the first steps", () => {
  const start = async (locale: "en" | "ru" = "en") => { signedIn(); await show(<Onboarding />, "/onboarding", locale); };

  it("lead to the person's own figure, and invent none before it", async () => {
    await start();
    expect(text()).not.toMatch(/\d ₸/);
    await press("Continue");
    await submit();
    expect(host.querySelector("[aria-invalid=true]")).not.toBeNull();
    expect(m.finance.createTransaction).not.toHaveBeenCalled();
    await type("amount", "300 000");
    m.finance.getSummary.mockResolvedValue(SAVED);
    await submit();
    expect(m.finance.createTransaction).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ type: "income", amount_minor: 30_000_000 }));
    expect(text()).toMatch(/You can spend 300,000 ₸/);
    expect(text()).toContain("not added");
    expect([...host.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual(expect.arrayContaining(["/dashboard", "/dashboard/finance#plans"]));
  });

  it("can be skipped at every step", async () => {
    await start("ru");
    const skip = () => [...host.querySelectorAll("a")].find((a) => a.textContent === "Пропустить")?.getAttribute("href");
    expect(skip()).toBe("/dashboard");
    await press("Продолжить");
    expect(skip()).toBe("/dashboard");
  });

  it("are not shown to somebody with records", async () => {
    m.finance.getSummary.mockResolvedValue(SAVED);
    await start();
    expect(m.replace).toHaveBeenCalledExactlyOnceWith("/dashboard");
  });

  it("keep the amount when it is not saved, and never save it twice", async () => {
    await start();
    await press("Continue");
    await type("amount", "300000");
    m.finance.createTransaction.mockRejectedValueOnce(new ApiError("x", 503));
    await submit();
    expect(host.querySelector("[role=alert]")).not.toBeNull();
    expect(input("amount").value).toBe("300000");
    // Saved, but the answer was lost on the way.
    m.finance.createTransaction.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    m.finance.getSummary.mockResolvedValue(SAVED);
    await submit();
    expect(text()).toMatch(/You can spend 300,000 ₸/);
    expect(m.finance.createTransaction).toHaveBeenCalledTimes(2);
  });

  it("say that the income is saved when only the result is missing", async () => {
    await start();
    await press("Continue");
    await type("amount", "300000");
    m.finance.getSummary.mockRejectedValueOnce(new ApiError("x", 503));
    await submit();
    expect(text()).toContain("Your income is saved");
    m.finance.getSummary.mockResolvedValue(SAVED);
    await press("Try again");
    expect(text()).toMatch(/You can spend 300,000 ₸/);
    expect(m.finance.createTransaction).toHaveBeenCalledOnce();
  });
});

describe("the session routes", () => {
  const ask = (path: string, body?: object) => {
    const request = new NextRequest(`http://localhost:3000/api/auth/${path}`, { method: "POST", body: body && JSON.stringify(body) });
    request.headers.set("origin", "http://localhost:3000");
    request.cookies.set("arqau_refresh", "secret");
    return request;
  };
  const server = vi.fn();
  beforeEach(() => { vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000"); resetCsrfConfig(); vi.stubGlobal("fetch", server.mockReset()); });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); resetCsrfConfig(); });

  it("signing out removes the cookie from both paths, even when the server is down", async () => {
    server.mockRejectedValue(new TypeError("down"));
    const cookies = (await signOut(ask("logout"))).headers.getSetCookie();
    for (const path of ["/api/auth", "/api/auth/refresh"]) {
      expect(cookies.some((cookie) => cookie.startsWith("arqau_refresh=;") && cookie.split("; ").includes(`Path=${path}`) && /1970/.test(cookie))).toBe(true);
    }
  });

  it("a limit says how long it lasts", async () => {
    server.mockResolvedValue(Response.json({ detail: "Too many login attempts." }, { status: 429, headers: { "Retry-After": "841" } }));
    const response = await signIn(ask("login", { email: "a@example.com", password: "x" }));
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("841");
  });
});

it("only pages of this app are a destination", () => {
  for (const bad of [null, "", "//evil.example", "/\\evil.example", "https://evil.example", "/dashboardevil", "javascript:alert(1)", "/login"]) expect(safeNext(bad)).toBeNull();
  for (const good of ["/dashboard", "/dashboard/ai?q=1", "/business/register", "/invite", "/onboarding"]) expect(safeNext(good)).toBe(good);
});

describe("the first language", () => {
  const saved = () => localStorage.getItem("arqau-locale");
  const Language = () => <i>{useLocale()}</i>;

  it("is Russian on the pages around signing in, and English elsewhere", async () => {
    for (const [url, locale] of [["/login", "ru"], ["/signup", "ru"], ["/invite", "ru"], ["/invite/register", "ru"], ["/onboarding", "ru"], ["/", "en"], ["/demo", "en"]]) {
      await show(<Language />, url, null);
      expect(text(), url).toBe(locale);
      expect(document.documentElement.lang).toBe(locale);
      expect(saved(), "a visit is not a choice").toBeNull();
      unmount();
    }
  });

  it("gives way to the visitor's choice", async () => {
    await show(<Language />, "/login", "en");
    expect(text()).toBe("en");
    unmount();
    await show(<Language />, "/", "ru");
    expect(text()).toBe("ru");
  });

  it("stays English for someone who has used ARQAU in English without choosing", async () => {
    localStorage.setItem("arqau-locale-synced", "u1:en");
    await show(<Language />, "/login", null);
    expect(text()).toBe("en");
  });

  it("is kept after signing in, also for emails", async () => {
    await show(<AuthPage mode="login" />, "/login", null);
    expect(text()).toContain("Вход");
    await fill();
    m.auth.login.mockRejectedValueOnce(new ApiError("Invalid credentials", 401));
    await submit();
    expect(saved()).toBeNull();
    await submit();
    expect(saved()).toBe("ru");
    expect(m.auth.savePreferences).toHaveBeenCalledExactlyOnceWith({ language: "ru" });
  });
});

describe("the visitor's address", () => {
  const sent = async (route: typeof signIn) => {
    const backend = vi.fn(async () => Response.json({ access_token: "a" }));
    vi.stubGlobal("fetch", backend);
    await route(new NextRequest("https://arqau.example/api/auth/x", {
      method: "POST", body: JSON.stringify({ email: "a@example.com", password: "long-enough" }),
      headers: { origin: "https://arqau.example", cookie: "arqau_refresh=r", "x-forwarded-for": "198.51.100.7", "x-vercel-forwarded-for": "203.0.113.1", "X-Arqau-Visitor-Address": "198.51.100.8" },
    }));
    return (backend.mock.calls as unknown as [string, RequestInit][])[0][1].headers;
  };
  beforeEach(() => { vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://arqau.example"); resetCsrfConfig(); });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); resetCsrfConfig(); });

  it("goes to the backend with the shared secret, as Vercel reports it", async () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("PROXY_SHARED_SECRET", "s3cret");
    for (const route of [signIn, signUp, renew]) {
      expect(await sent(route)).toEqual({ "Content-Type": "application/json", "X-Arqau-Visitor-Address": "203.0.113.1", "X-Arqau-Proxy-Secret": "s3cret" });
    }
  });

  it("is not sent without the secret, or where a visitor could have written the header", async () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("PROXY_SHARED_SECRET", "");
    expect(await sent(signIn)).toEqual({ "Content-Type": "application/json" });
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("PROXY_SHARED_SECRET", "s3cret");
    expect(await sent(signIn)).toEqual({ "Content-Type": "application/json" });
  });
});
