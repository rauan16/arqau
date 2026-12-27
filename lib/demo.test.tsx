import { act, type ReactElement } from "react";
import { NextRequest } from "next/server";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as openDemo } from "@/app/api/auth/demo/route";
import DemoStart from "@/components/app/auth/DemoStart";
import DemoBar from "@/components/app/DemoBar";
import { usePersonLabel } from "@/components/app/samplePeople";
import RequireAuth from "@/components/app/RequireAuth";
import { api, ApiError } from "@/lib/api";
import { AuthProvider, useAuth } from "@/lib/auth-context";
import { resetCsrfConfig } from "@/lib/csrf";
import { LanguageProvider } from "@/lib/language-context";
import { loginHref } from "@/lib/nextPath";
import nextConfig from "@/next.config";

const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => window.location.pathname }));

const REAL = { id: "u1", email: "a@example.com", name: "Aida", demo: null };
const demoUser = (role: string, id = role) => ({ id, email: `${id}@demo.invalid`, name: id, demo: { role, expires_at: "2026-12-26T00:00:00Z" } });

let host: HTMLDivElement;
let unmount = () => {};
let me: () => unknown;
/** Requests to the website's own route, as [body, Authorization]. */
let opened: [Record<string, unknown>, string | undefined][];
let answer: () => Response;
const json = (body: unknown, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers });

async function show(element: ReactElement, url = "/demo", locale = "en") {
  window.history.replaceState(null, "", url);
  localStorage.setItem("arqau-locale", locale);
  const root = createRoot(host);
  unmount = () => { act(() => root.unmount()); unmount = () => {}; };
  await act(async () => root.render(<AuthProvider><LanguageProvider>{element}</LanguageProvider></AuthProvider>));
  await act(async () => {});
}
const text = () => host.textContent!;
const button = (name: string) => [...host.querySelectorAll("button")].find((b) => b.textContent!.startsWith(name)) as HTMLButtonElement;
const press = (name: string) => act(async () => button(name).click());

function Shell() {
  const { user } = useAuth();
  return <RequireAuth>{user?.demo ? <DemoBar demo={user.demo} /> : <p>Real account</p>}</RequireAuth>;
}

beforeAll(() => { (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true; });
beforeEach(() => {
  router.replace.mockReset();
  router.push.mockReset();
  opened = [];
  me = () => json({ detail: "none" }, 401);
  answer = () => { me = () => json(demoUser(String(opened.at(-1)![0].role))); return json({ access_token: "demo-token" }); };
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    if (url === "/api/auth/demo") {
      opened.push([JSON.parse(String(init!.body)), (init!.headers as Record<string, string>).Authorization]);
      return answer();
    }
    if (url.endsWith("/auth/me")) return me();
    if (url === "/api/auth/refresh") return json({ error: "gone" }, 401);
    return json({});
  }));
  host = document.body.appendChild(document.createElement("div"));
});
afterEach(() => { unmount(); host.remove(); localStorage.clear(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("people in the demo", () => {
  const Label = () => { const label = usePersonLabel(); return <p>{["Сотрудник 2", "Менеджер", "Company owner", "Aida"].map(label).join(", ")}</p>; };

  it("are shown by role in the language being read; real names never change", async () => {
    localStorage.setItem("arqau_token", "t");
    me = () => json(demoUser("owner"));
    await show(<Label />);
    expect(text()).toBe("Employee 2, Manager, Company owner, Aida");
    unmount();
    await show(<Label />, "/demo", "ru");
    expect(text()).toBe("Сотрудник 2, Менеджер, Владелец компании, Aida");
    unmount();
    me = () => json(REAL);
    await show(<Label />);
    expect(text()).toBe("Сотрудник 2, Менеджер, Company owner, Aida");
  });
});

describe("start page", () => {
  it("opens the chosen role without an account", async () => {
    await show(<DemoStart />);
    await press("Company owner");
    expect(opened).toEqual([[{ role: "owner", language: "en", reset: false }, undefined]]);
    expect(router.push).toHaveBeenCalledExactlyOnceWith("/business");
    expect(localStorage.getItem("arqau_token")).toBe("demo-token");
  });

  it("says what is not real, in both languages", async () => {
    await show(<DemoStart />);
    for (const part of ["made up", "Its data is deleted later", "transfers no money", "No emails are sent"]) expect(text()).toContain(part);
    unmount();
    await show(<DemoStart />, "/demo", "ru");
    for (const part of ["вымышлены", "через 24 часа", "не переводит деньги", "Письма не отправляются"]) expect(text()).toContain(part);
  });

  it("asks a signed-in person first and never sends their token", async () => {
    localStorage.setItem("arqau_token", "real");
    me = () => json(REAL);
    await show(<DemoStart />);
    await press("Employee");
    expect(opened).toEqual([]);
    expect(text()).toContain("a@example.com");
    await press("Sign out and open");
    expect(opened).toEqual([[{ role: "employee", language: "en", reset: false }, undefined]]);
  });

  it("explains a slow and a failed start, and can be tried again", async () => {
    let finish = (_: Response) => {};
    vi.mocked(fetch).mockImplementation(async (url) => (url === "/api/auth/demo" ? new Promise<Response>((done) => { finish = done; }) : json({})));
    await show(<DemoStart />);
    vi.useFakeTimers();
    await press("Company owner");
    expect(button("Employee").disabled).toBe(true);
    await act(async () => { await vi.advanceTimersByTimeAsync(4000); });
    expect(text()).toContain("The server is waking up");
    await act(async () => finish(json({ error: "x" }, 504)));
    expect(text()).toContain("did not answer in time");
    expect(button("Company owner").disabled).toBe(false);
  });

  it.each([[429, {}, { "Retry-After": "600" }, "in 10 min"], [404, {}, {}, "switched off"], [500, { error: "x" }, {}, "error on our side"], [503, { error: "The demo is busy. Try again later." }, {}, "Too many demos"], [503, { error: "The backend is unavailable" }, {}, "not available right now"]])("explains a refusal %s", async (status, body, headers, shown) => {
    answer = () => json(body, status, headers);
    await show(<DemoStart />);
    await press("Employee");
    expect(text()).toContain(shown);
    expect(localStorage.getItem("arqau_token")).toBeNull();
  });
});

describe("inside the demo", () => {
  const enter = (role: string) => { localStorage.setItem("arqau_token", "t"); localStorage.setItem("arqau-demo", "1"); me = () => json(demoUser(role)); };

  it("leads through the early-pay journey in the same copy", async () => {
    for (const [role, url, label, next, href] of [
      ["employee", "/dashboard/get-money", "Continue as Manager", "manager", "/business/requests"],
      ["manager", "/business/requests", "Continue as Owner", "owner", "/business/requests"],
      ["owner", "/business/requests", "Continue as Employee", "employee", "/dashboard/history"],
    ]) {
      enter(role);
      await show(<Shell />, url);
      if (role === "owner") expect(text()).toContain("No money moves");
      await press(label);
      expect(opened.at(-1)).toEqual([{ role: next, language: "en", reset: false }, "Bearer t"]);
      expect(router.push).toHaveBeenLastCalledWith(href);
      unmount();
    }
  });

  it("starts over only after a confirmation", async () => {
    enter("owner");
    await show(<Shell />, "/business");
    await press("Start over");
    expect(opened).toEqual([]);
    await act(async () => ([...host.querySelectorAll("button")].filter((b) => b.textContent === "Start over").at(-1)!).click());
    expect(opened).toEqual([[{ role: "owner", language: "en", reset: true }, "Bearer t"]]);
  });

  it("goes back to the start page when it is left or has ended", async () => {
    enter("employee");
    await show(<Shell />, "/dashboard");
    await press("Leave");
    expect(router.replace).toHaveBeenLastCalledWith("/demo");
    expect(loginHref(true)).toBe("/login?next=%2Fdashboard&ended=1");
    unmount();
    enter("employee");
    me = () => json({ detail: "The demo is over" }, 401);
    await show(<Shell />, "/dashboard");
    expect(router.replace).toHaveBeenLastCalledWith("/demo?ended=1");
  });

  it("opens a new copy when the old one is over", async () => {
    localStorage.setItem("arqau_token", "old");
    let calls = 0;
    answer = () => (calls++ ? json({ access_token: "new" }) : json({ error: "The demo is over" }, 401));
    await api.auth.demo("owner", "en", { reset: true, inside: true });
    expect(opened).toEqual([[{ role: "owner", language: "en", reset: true }, "Bearer old"], [{ role: "owner", language: "en", reset: false }, undefined]]);
  });

  it("keeps a real account free of the bar", async () => {
    localStorage.setItem("arqau_token", "t");
    me = () => json(REAL);
    await show(<Shell />, "/dashboard");
    expect(text()).toBe("Real account");
  });

  it("names a closed action", async () => {
    vi.mocked(fetch).mockResolvedValue(json({ detail: "Not available in the demo" }, 403));
    await expect(api.employers.create({ legal_name: "X" })).rejects.toEqual(new ApiError("Not available in the demo", 403));
  });
});

describe("route", () => {
  const call = (body: unknown, headers: Record<string, string> = {}) => openDemo(new NextRequest("http://localhost:3000/api/auth/demo", {
    method: "POST", body: JSON.stringify(body), headers: { origin: "http://localhost:3000", ...headers },
  }));
  beforeEach(() => { vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000"); resetCsrfConfig(); });
  afterEach(() => { vi.unstubAllEnvs(); resetCsrfConfig(); });

  it("keeps the refresh token in a cookie and ends the session before it", async () => {
    vi.mocked(fetch).mockImplementation(async (url) => (String(url).endsWith("/demo/session") ? json({ access_token: "a", refresh_token: "secret" }) : json({})));
    const response = await call({ role: "manager", language: "ru", extra: 1 }, { cookie: "arqau_refresh=before", Authorization: "Bearer t" });
    expect(await response.json()).toEqual({ access_token: "a" });
    const cookie = response.headers.get("set-cookie")!;
    for (const part of ["arqau_refresh=secret", "HttpOnly", "Path=/api/auth", "SameSite=lax"]) expect(cookie).toContain(part);
    const [start, end] = vi.mocked(fetch).mock.calls;
    expect([start[1]!.body, (start[1]!.headers as Record<string, string>).Authorization]).toEqual(['{"role":"manager","language":"ru"}', "Bearer t"]);
    expect([String(end[0]).endsWith("/auth/logout"), end[1]!.body]).toEqual([true, '{"refresh_token":"before"}']);
  });

  it("keeps the previous session when the demo does not open", async () => {
    vi.mocked(fetch).mockRejectedValue(new Error("down"));
    const response = await call({ role: "owner" }, { cookie: "arqau_refresh=before" });
    // Tried once more, then given up.
    expect([response.status, response.headers.get("set-cookie"), vi.mocked(fetch).mock.calls.length]).toEqual([503, null, 2]);
  });

  it("refuses other websites and unknown roles", async () => {
    expect((await call({ role: "owner" }, { origin: "https://evil.example" })).status).toBe(403);
    expect((await call({ role: "super_admin" })).status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });
});

it("sends old demo addresses to the start page", async () => {
  expect(await nextConfig.redirects!()).toEqual([{ source: "/demo/:page+", destination: "/demo", permanent: false }]);
});
