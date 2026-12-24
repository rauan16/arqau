import { act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import AppShell from "@/components/app/AppShell";
import { SettingsPage } from "@/components/app/AuthenticatedPages";
import { CompanyAccessPage } from "@/components/app/company/Access";
import { CompanyActivityPage } from "@/components/app/company/Activity";
import { CompanyDepartmentsPage } from "@/components/app/company/Departments";
import { CompanyEmployeesPage } from "@/components/app/company/Employees";
import { CompanyOverviewPage } from "@/components/app/company/Overview";
import { CompanyRequestsPage } from "@/components/app/company/Requests";
import { CompanySettingsPage } from "@/components/app/company/Settings";
import { ApiError, type CompanyMembership, type CompanyPermission } from "@/lib/api";
import { activityDetail, activityText, roleText } from "@/lib/appText";
import { CompanyProvider } from "@/lib/company-context";
import { LanguageProvider } from "@/lib/language-context";

const server = vi.hoisted(() => Object.fromEntries([
  "memberships", "overview", "departments", "members", "activity", "addMember", "list", "listRequests", "getPolicy",
  "end", "withdraw", "edit", "create", "update", "invitations", "preferences",
].map((name) => [name, vi.fn()]))) as Record<string, ReturnType<typeof vi.fn>>;

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/business" }));
vi.mock("@/lib/auth-context", () => ({ useAuth: () => ({ user: { name: "Aida", email: "a@example.com" } }) }));
vi.mock("@/lib/api", async (original) => {
  const real = await original<typeof import("@/lib/api")>();
  return {
    ...real,
    api: {
      ...real.api,
      auth: { ...real.api.auth, preferences: server.preferences },
      company: { ...real.api.company, ...server },
      employees: { ...real.api.employees, list: server.list },
      employers: { ...real.api.employers, listRequests: server.listRequests, getPolicy: server.getPolicy, create: server.create },
      employments: { ...real.api.employments, end: server.end, withdraw: server.withdraw, edit: server.edit },
    },
  };
});

const MANAGER: CompanyPermission[] = ["company.view", "employees.view", "employees.edit", "requests.view", "requests.decide", "requests.pay"];
const OWNER: CompanyPermission[] = [...MANAGER, "company.edit", "departments.edit", "members.manage", "activity.view", "employees.manage", "salary.view", "salary.edit"];
const company = (id: string, role: "owner" | "manager", department: string | null = null): CompanyMembership => ({
  employer: { id, legal_name: `${id} LLP`, status: "active", created_at: "2026-01-01T00:00:00" },
  role, department_id: department && "d1", department_name: department, permissions: role === "owner" ? OWNER : MANAGER,
});
const none = { count: 0, amount_minor: 0 };
const overview = (payroll: boolean) => ({
  month: "2026-12", active_employees: 7, invited_employees: 1, pending: { count: 2, amount_minor: 300_000 }, approved_unpaid: none,
  requests_by_status: { pending: { count: 2, amount_minor: 300_000 } }, paid_in_month: none, employed_in_month: 7, requested_in_month: 2,
  payroll: payroll ? { amount_minor: 99_900_000, employees: 7, not_counted: 0 } : null,
  departments: [{ department_id: "d1", name: "Sales", active_employees: 7, requests: { count: 2, amount_minor: 300_000 }, paid: none,
    payroll: payroll ? { amount_minor: 99_900_000, employees: 7, not_counted: 0 } : null }],
});
const person = (over = {}) => ({
  id: "p", user_id: "u", status: "active", created_at: "", employment_id: "e1", employment_status: "active", display_name: "Ann",
  start_date: "2026-01-01T00:00:00", department_id: "d1", department_name: "Sales", salary_profile_id: "s1", monthly_salary_amount_minor: 42_000_000, ...over,
});

let host: HTMLDivElement;
let unmount: () => void = () => {};
async function show(element: ReactElement, locale: "en" | "ru" = "en") {
  localStorage.setItem("arqau-locale", locale);
  const root = createRoot(host);
  unmount = () => act(() => root.unmount());
  await act(async () => root.render(<LanguageProvider><CompanyProvider><AppShell>{element}</AppShell></CompanyProvider></LanguageProvider>));
  await act(async () => {});
}
const main = () => host.querySelector("main")!.textContent!;
const nav = () => [...host.querySelectorAll("nav a")].map((a) => a.getAttribute("href"));
const button = (name: string) => [...host.querySelectorAll("main button")].find((b) => b.textContent!.trim() === name) as HTMLButtonElement | undefined;
const press = (name: string) => act(async () => button(name)!.click());
function choose(control: HTMLInputElement | HTMLSelectElement, value: string) {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(control), "value")!.set!.call(control, value);
  return act(async () => { control.dispatchEvent(new Event(control instanceof HTMLSelectElement ? "change" : "input", { bubbles: true })); });
}
const labelled = (text: string) =>
  [...host.querySelectorAll("main label")].find((l) => l.textContent!.startsWith(text))!.querySelector("input,select") as HTMLInputElement;

function signIn(...companies: CompanyMembership[]) {
  const sees = companies[0]?.permissions.includes("salary.view");
  server.memberships.mockResolvedValue(companies);
  server.overview.mockResolvedValue(overview(sees));
  server.list.mockResolvedValue([sees ? person() : person({ salary_profile_id: null, monthly_salary_amount_minor: null })]);
}

beforeAll(() => { (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true; });
beforeEach(() => {
  Object.values(server).forEach((mock) => mock.mockReset().mockResolvedValue([]));
  server.getPolicy.mockResolvedValue({ enabled: true, max_access_percentage: 50 });
  server.departments.mockResolvedValue([{ id: "d1", name: "Sales", active_employees: 7 }]);
  server.members.mockResolvedValue([{ id: "m1", name: "Boss", role: "owner", department_id: null, department_name: null, is_you: true, created_at: "" }]);
  server.preferences.mockResolvedValue({ language: "en", email_new_requests: true, email_company_updates: true, decides_requests: true });
  server.activity.mockResolvedValue({ items: [], next_offset: null });
  server.listRequests.mockResolvedValue([{ id: "r1", user_id: "u", amount_minor: 100_000, status: "pending", employee_name: "Ann", department_name: "Sales", created_at: "2026-12-01T00:00:00" }]);
  host = document.body.appendChild(document.createElement("div"));
});
afterEach(() => { unmount(); unmount = () => {}; host.remove(); localStorage.clear(); });

describe("a manager", () => {
  beforeEach(() => signIn(company("alpha", "manager", "Sales")));

  it("gets no salaries, payroll or owner actions", async () => {
    await show(<CompanyOverviewPage />);
    expect(main()).toContain("Manager, Sales");
    expect(main()).not.toMatch(/salar/i);
    unmount();
    await show(<CompanyEmployeesPage />);
    expect(main()).toContain("Ann");
    expect(main()).not.toMatch(/₸|Edit salary|Invite an employee|End employment/);
    expect(button("Edit details")).toBeDefined();
    await press("Edit details");
    // Moving people between departments is not a manager's decision.
    expect([...host.querySelectorAll("main form select")]).toEqual([]);
  });

  it("does not get links or pages for owners, and those pages ask the server for nothing", async () => {
    await show(<CompanyAccessPage />);
    expect(nav()).toEqual(["/business", "/business/employees", "/business/requests", "/business/settings"]);
    expect(main()).toContain("Only company owners");
    expect(server.members).not.toHaveBeenCalled();
    unmount();
    await show(<CompanyActivityPage />);
    expect(main()).toContain("Only company owners");
    expect(server.activity).not.toHaveBeenCalled();
  });

  it("reads the company settings without being able to change them", async () => {
    await show(<CompanySettingsPage />);
    expect([...host.querySelectorAll("main fieldset")].every((f) => (f as HTMLFieldSetElement).disabled)).toBe(true);
    expect(button("Save rules")).toBeUndefined();
  });

  it("can still open a company of their own", async () => {
    await show(<CompanySettingsPage create />);
    expect(button("Create company")).toBeDefined();
  });
});

describe("an owner", () => {
  beforeEach(() => signIn(company("alpha", "owner")));

  it("sees payroll and every section", async () => {
    await show(<CompanyOverviewPage />);
    expect(main()).toContain("999,000 ₸");
    expect(main()).toContain("2 of 7 people");
    expect(nav()).toHaveLength(7);
  });

  it("ends employment only after confirming, and is told what is left to pay", async () => {
    server.end.mockResolvedValue({ status: "ended", last_day: "2026-12-24", cancelled_requests: 1, unpaid_requests: 1, unpaid_amount_minor: 70_000, access_removed: false });
    await show(<CompanyEmployeesPage />);
    await press("End employment");
    expect(server.end).not.toHaveBeenCalled();
    expect(main()).toContain("cannot be undone");
    await choose(labelled("Last working day"), "2026-12-20");
    await press("End employment");
    expect(server.end).toHaveBeenCalledWith("e1", { last_day: "2026-12-20", keep_owner_access: false });
    expect(main()).toContain("Requests cancelled: 1. Still to be paid: 700 ₸.");
  });

  it("is not offered a change of their own salary", async () => {
    server.list.mockResolvedValue([person({ is_you: true })]);
    await show(<CompanyEmployeesPage />);
    expect(button("Edit salary")).toBeUndefined();
    expect(button("Edit details")).toBeDefined();
    expect(main()).toContain("Only another owner can change your salary");
    unmount();
    server.list.mockResolvedValue([person()]);
    await show(<CompanyEmployeesPage />);
    expect(button("Edit salary")).toBeDefined();
  });

  it("sees the first salary in the activity log", async () => {
    server.activity.mockResolvedValue({ next_offset: null, items: [{ id: "1", created_at: "2026-12-01T00:00:00", action: "SALARY_PROFILE_CREATED", actor_name: "Boss", subject_name: "Ann", details: { amount_minor: 42_000_000 } }] });
    await show(<CompanyActivityPage />);
    expect(main()).toContain("Salary set · Ann · 420,000 ₸");
  });

  it("must say which access is given", async () => {
    await show(<CompanyAccessPage />);
    await choose(labelled("Employee"), "e1");
    expect(button("Give access")!.disabled).toBe(true);
    for (const [choice, sent] of [["d1", { role: "manager", department_id: "d1" }], ["manager", { role: "manager", department_id: null }], ["owner", { role: "owner", department_id: null }]] as const) {
      await choose(labelled("Employee"), "e1");
      await choose(labelled("Access"), choice);
      await press("Give access");
      expect(server.addMember).toHaveBeenLastCalledWith("alpha", { employment_id: "e1", ...sent });
    }
  });

  it("never stores the invited email as a name", async () => {
    server.list.mockResolvedValue([person({ display_name: "x@example.com", employment_status: "invited" })]);
    await show(<CompanyEmployeesPage />);
    expect(button("Withdraw invitation")).toBeDefined();
    expect(button("End employment")).toBeUndefined();
    await press("Edit details");
    await press("Save");
    expect(server.edit).toHaveBeenCalledWith("e1", { external_employee_id: "", department_id: "d1" });
  });

  it("finds people by name, department and status", async () => {
    server.list.mockResolvedValue([person(), person({ employment_id: "e2", display_name: "Bob", department_id: null, department_name: null }), person({ employment_id: "e3", display_name: "Old", employment_status: "ended", end_date: "2026-02-01T00:00:00" })]);
    await show(<CompanyEmployeesPage />);
    const names = () => [...host.querySelectorAll("main li p:first-child")].map((p) => p.textContent);
    expect(names()).toEqual(["Ann", "Bob"]);
    const [department, status] = [...host.querySelectorAll("main section:last-of-type select")] as HTMLSelectElement[];
    await choose(status, "ended");
    expect(names()).toEqual(["Old"]);
    expect(button("End employment")).toBeUndefined();
    await choose(status, "all");
    await choose(department, "none");
    expect(names()).toEqual(["Bob"]);
    await choose(labelled("Name or number"), "zzz");
    expect(main()).toContain("Nobody matches");
  });
});

describe("changes of access while the page is open", () => {
  it("follow the server on the next load", async () => {
    signIn(company("alpha", "owner"));
    await show(<CompanyRequestsPage />);
    expect(nav()).toHaveLength(7);
    signIn(company("alpha", "manager"));
    await press("Refresh");
    expect(nav()).toHaveLength(4);
    signIn();
    await press("Refresh");
    expect(main()).toContain("Set up your company");
  });

  it("switching companies loads only the chosen one", async () => {
    signIn(company("alpha", "owner"), company("beta", "manager"));
    await show(<CompanyRequestsPage />);
    expect(server.listRequests).toHaveBeenLastCalledWith("alpha");
    await choose(host.querySelector("aside select")!, "beta");
    expect(server.listRequests).toHaveBeenLastCalledWith("beta");
    expect(nav()).toHaveLength(4);
  });

  it("an outage is not shown as having no company", async () => {
    server.memberships.mockRejectedValue(new ApiError("x", 503));
    await show(<CompanyOverviewPage />);
    expect(main()).toContain("not responding");
    expect(main()).not.toContain("Set up your company");
  });
});

describe.each(["en", "ru"] as const)("company texts in %s", (locale) => {
  it("have no gaps", async () => {
    signIn(company("alpha", "owner"));
    server.invitations.mockResolvedValue([{
      id: "i1", email: "new@example.com", status: "pending", email_status: "failed", department_name: "Sales", monthly_salary_amount_minor: 100, start_date: "2026-12-01T00:00:00", expires_at: "2026-12-31T00:00:00",
    }]);
    for (const [index, page] of [<CompanyOverviewPage key="o" />, <CompanyEmployeesPage key="e" />, <CompanyRequestsPage key="r" />, <CompanyDepartmentsPage key="d" />, <CompanyAccessPage key="a" />, <CompanyActivityPage key="l" />, <CompanySettingsPage key="s" />, <SettingsPage key="p" />].entries()) {
      await show(page, locale);
      expect(main().length, `page ${index}`).toBeGreaterThan(60);
      expect(main()).not.toMatch(/\{\w+\}|undefined|null|NaN/);
      if (locale === "ru") expect(main()).toMatch(/[а-я]/i);
      unmount();
    }
    unmount = () => {};
  });
});

describe("activity log lines", () => {
  const line = (action: string, details: Record<string, unknown>, subject: string | null = "Ann") =>
    activityDetail({ id: "1", created_at: "", action, actor_name: null, subject_name: subject, details }, "en");
  it("say who and what changed", () => {
    expect(line("SALARY_PROFILE_UPDATED", { before_minor: 100_000, after_minor: 200_000 })).toBe("Ann · 1,000 ₸ → 2,000 ₸");
    expect(line("EMPLOYER_ADMIN_ASSIGNED", { role: "manager", department: "Sales" })).toBe("Ann · Manager, Sales");
    expect(line("EMPLOYER_ADMIN_CHANGED", { role: "owner", previous_role: "manager" })).toBe("Ann · Manager → Owner");
    expect(line("DEPARTMENT_RENAMED", { name: "New", previous_name: "Old" }, null)).toBe("Old → New");
    expect(line("EMPLOYMENT_ENDED", { last_day: "2026-12-24" })).toBe("Ann · last day 24 Dec 2026");
    expect(line("EWA_POLICY_UPDATED", {}, null)).toBe("");
    expect(roleText("manager", null, "ru")).toBe("Менеджер, вся компания");
  });
  it("have a translation for every action the server sends", async () => {
    const { readFileSync } = await import("node:fs");
    const service = readFileSync("backend/app/services/company_service.py", "utf8");
    const constants = readFileSync("backend/app/services/audit_service.py", "utf8");
    const names = [...service.matchAll(/^ {4}audit\.(\w+): \(/gm)].map(([, name]) => constants.match(new RegExp(`^${name} = "(\\w+)"`, "m"))![1]);
    expect(names.length).toBeGreaterThan(20);
    for (const action of names) expect(activityText(action, "ru")).toMatch(/[а-я]/);
  });
});
