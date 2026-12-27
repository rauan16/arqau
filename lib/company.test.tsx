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
import { CompanyShiftsPage } from "@/components/app/company/Shifts";
import { CompanySettingsPage } from "@/components/app/company/Settings";
import { ApiError, type CompanyMembership, type CompanyPermission } from "@/lib/api";
import { activityDetail, activityText, roleText } from "@/lib/appText";
import { CompanyProvider } from "@/lib/company-context";
import { LanguageProvider } from "@/lib/language-context";

const server = vi.hoisted(() => Object.fromEntries([
  "memberships", "overview", "departments", "members", "activity", "addMember", "list", "listRequests", "getPolicy",
  "end", "withdraw", "edit", "create", "update", "invitations", "preferences", "approveRequest", "rejectRequest", "recordExternalPayout",
  "createDepartment", "renameDepartment", "removeDepartment", "updatePay", "shifts", "addShift", "approveShift", "rejectShift",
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
      employers: { ...real.api.employers, listRequests: server.listRequests, getPolicy: server.getPolicy, create: server.create, approveRequest: server.approveRequest, rejectRequest: server.rejectRequest, recordExternalPayout: server.recordExternalPayout },
      salary: { ...real.api.salary, updatePay: server.updatePay },
      shifts: { ...real.api.shifts, list: server.shifts, add: server.addShift, approve: server.approveShift, reject: server.rejectShift },
      employments: { ...real.api.employments, end: server.end, withdraw: server.withdraw, edit: server.edit },
    },
  };
});

const MANAGER: CompanyPermission[] = ["company.view", "employees.view", "employees.edit", "requests.view", "requests.decide", "shifts.decide"];
const OWNER: CompanyPermission[] = [...MANAGER, "requests.pay", "company.edit", "departments.edit", "members.manage", "activity.view", "employees.manage", "salary.view", "salary.edit"];
const company = (id: string, role: "owner" | "manager", department: string | null = null): CompanyMembership => ({
  employer: { id, legal_name: `${id} LLP`, status: "active", created_at: "2026-01-01T00:00:00" },
  role, department_id: department && "d1", department_name: department, permissions: role === "owner" ? OWNER : MANAGER,
});
const shift = (over = {}) => ({
  id: "w1", work_date: "2026-12-06", minutes: 720, status: "waiting", created_at: "", employment_id: "e1", employee_name: "Ann",
  department_name: "Sales", is_own: false, hourly_rate_minor: 250_000, amount_minor: 3_000_000, ...over,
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
const dialog = () => host.querySelector("dialog[open]");
const columns = () => [...host.querySelectorAll("main thead th")].map((th) => th.textContent);
const labelled = (text: string) =>
  [...host.querySelectorAll("main label")].find((l) => l.textContent!.startsWith(text))!.querySelector("input,select") as HTMLInputElement;

function signIn(...companies: CompanyMembership[]) {
  const sees = companies[0]?.permissions.includes("salary.view");
  server.memberships.mockResolvedValue(companies);
  server.overview.mockResolvedValue(overview(sees));
  server.list.mockResolvedValue([sees ? person() : person({ salary_profile_id: null, monthly_salary_amount_minor: null })]);
}

beforeAll(() => {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});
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

  it("confirms shifts without seeing pay, and not their own", async () => {
    server.shifts.mockResolvedValue({ people: [], items: [
      shift({ hourly_rate_minor: null, amount_minor: null }), shift({ id: "w2", is_own: true, hourly_rate_minor: null, amount_minor: null }),
    ] });
    await show(<CompanyShiftsPage />);
    expect(main()).not.toContain("₸");
    expect(columns()).not.toContain("Amount");
    expect([...host.querySelectorAll("main button")].filter((b) => b.textContent === "Approve")).toHaveLength(1);
    expect(main()).toContain("Your own shift. Another administrator confirms it.");
    expect(button("Add a shift")).toBeUndefined();
  });

  it("gets no salaries, payroll or owner actions", async () => {
    await show(<CompanyOverviewPage />);
    expect(main()).toContain("Manager, Sales");
    expect(main()).not.toMatch(/salar/i);
    unmount();
    await show(<CompanyEmployeesPage />);
    expect(main()).toContain("Ann");
    expect(columns()).toEqual(["Employee", "Department", "Since", "Status", "Details"]);
    expect(main()).not.toMatch(/₸|Invite an employee|Invitations/);
    expect(server.invitations).not.toHaveBeenCalled();
    await press("Ann");
    expect([...dialog()!.querySelectorAll("li button")].map((b) => b.textContent)).toEqual(["Edit details"]);
    expect(main()).not.toMatch(/₸|Edit salary|End employment|Monthly salary/);
    await press("Edit details");
    // Moving people between departments is not a manager's decision.
    expect([...host.querySelectorAll("main form select")]).toEqual([]);
  });

  it("does not get links or pages for owners, and those pages ask the server for nothing", async () => {
    await show(<CompanyAccessPage />);
    expect(nav()).toEqual(["/business", "/business/employees", "/business/shifts", "/business/requests", "/business/settings"]);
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
    expect(nav()).toHaveLength(8);
  });

  it("ends employment only after confirming, and is told what is left to pay", async () => {
    server.end.mockResolvedValue({ status: "ended", last_day: "2026-12-24", cancelled_requests: 1, unpaid_requests: 1, unpaid_amount_minor: 70_000, access_removed: false });
    await show(<CompanyEmployeesPage />);
    expect(columns()).toContain("Pay");
    await press("Ann");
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
    await press("Ann (you)");
    expect(button("Edit salary")).toBeUndefined();
    expect(button("Edit details")).toBeDefined();
    expect(main()).toContain("Only another owner can change your salary");
    unmount();
    server.list.mockResolvedValue([person()]);
    await show(<CompanyEmployeesPage />);
    await press("Ann");
    await press("Edit salary");
    await choose(labelled("Monthly salary"), "nothing");
    await press("Save");
    expect(server.updatePay).not.toHaveBeenCalled();
    expect(dialog()!.querySelector("[role=alert]")).not.toBeNull();
    await choose(labelled("Monthly salary"), "500 000");
    await press("Save");
    expect(server.updatePay).toHaveBeenCalledExactlyOnceWith("s1", { pay_type: "monthly", monthly_salary_amount_minor: 50_000_000 });
    expect(dialog()).toBeNull();
  });

  it("can change a salary to an hourly rate", async () => {
    await show(<CompanyEmployeesPage />);
    await press("Ann");
    await press("Edit salary");
    await choose(labelled("Paid"), "hourly");
    expect(main()).toContain("counted in the new way at once");
    await choose(labelled("Hourly rate"), "25 001");
    await press("Save");
    expect(server.updatePay).not.toHaveBeenCalled();
    expect(main()).toContain("The largest hourly rate is 25,000 ₸.");
    await choose(labelled("Hourly rate"), "2 500");
    await press("Save");
    expect(server.updatePay).toHaveBeenCalledExactlyOnceWith("s1", { pay_type: "hourly", hourly_rate_minor: 250_000 });
  });

  it("sees an hourly rate, and approved shifts instead of a monthly total", async () => {
    const hourly = { amount_minor: 0, employees: 0, not_counted: 0, hourly_employees: 7, shifts_amount_minor: 36_000_000 };
    server.list.mockResolvedValue([person({ pay_type: "hourly", hourly_rate_minor: 250_000, monthly_salary_amount_minor: 0 })]);
    await show(<CompanyEmployeesPage />);
    expect(main()).toContain("2,500 ₸ per hour");
    unmount();
    const data = overview(true);
    server.overview.mockResolvedValue({ ...data, payroll: hourly, departments: [{ ...data.departments[0], payroll: hourly }] });
    await show(<CompanyOverviewPage />);
    expect(columns()).toContain("Approved shifts");
    expect(main()).toContain("360,000 ₸");
    expect(main()).toContain("without overtime, taxes or deductions");
  });

  it("confirms, rejects and adds shifts", async () => {
    server.shifts.mockResolvedValue({ people: [{ employment_id: "e1", name: "Ann" }], items: [shift(), shift({ id: "w2", status: "approved", work_date: "2026-12-05" })] });
    await show(<CompanyShiftsPage />);
    expect(main()).toContain("Sun 6 Dec");
    expect(main()).toContain("30,000 ₸");
    await press("Approve");
    expect(server.approveShift).toHaveBeenCalledExactlyOnceWith("w1");
    await press("Undo");
    expect(server.rejectShift).not.toHaveBeenCalled();
    expect(main()).toContain("requests already made do not change");
    await press("Yes, reject");
    expect(server.rejectShift).toHaveBeenCalledExactlyOnceWith("w2");
    await press("Add a shift");
    await choose(labelled("Paid hours"), "25");
    await press("Add");
    expect(server.addShift).not.toHaveBeenCalled();
    await choose(labelled("Paid hours"), "7,5");
    await press("Add");
    expect(server.addShift).toHaveBeenCalledExactlyOnceWith("alpha", { employment_id: "e1", work_date: expect.stringMatching(/^\d{4}-\d\d-\d\d$/), minutes: 450 });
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
    await press("x@example.com");
    expect(button("Withdraw invitation")).toBeDefined();
    expect(button("End employment")).toBeUndefined();
    await press("Edit details");
    await press("Save");
    expect(server.edit).toHaveBeenCalledWith("e1", { external_employee_id: "", department_id: "d1" });
  });

  it("reads the refusal even when the person is gone from the list", async () => {
    await show(<CompanyEmployeesPage />);
    await press("Ann");
    await press("Edit details");
    server.edit.mockRejectedValue(new ApiError("Employment not found", 404));
    server.list.mockResolvedValue([]);
    await press("Save");
    expect(dialog()).toBeNull();
    expect(host.querySelector("main [role=alert]")).not.toBeNull();
  });

  it("finds people by name, department and status", async () => {
    server.list.mockResolvedValue([person(), person({ employment_id: "e2", display_name: "Bob", department_id: null, department_name: null }), person({ employment_id: "e3", display_name: "Old", employment_status: "ended", end_date: "2026-02-01T00:00:00" })]);
    await show(<CompanyEmployeesPage />);
    const names = () => [...host.querySelectorAll(".ui-record-name")].map((p) => p.textContent);
    expect(names()).toEqual(["Ann", "Bob"]);
    const [department, status] = [...host.querySelectorAll("main section select")] as HTMLSelectElement[];
    await choose(status, "ended");
    expect(names()).toEqual(["Old"]);
    await press("Old");
    expect(dialog()!.textContent).toContain("1 Feb 2026");
    expect(dialog()!.querySelectorAll("li button")).toHaveLength(0);
    await act(async () => { dialog()!.dispatchEvent(new Event("cancel", { cancelable: true })); });
    await choose(status, "all");
    await choose(department, "none");
    expect(names()).toEqual(["Bob"]);
    await choose(labelled("Name or number"), "zzz");
    expect(main()).toContain("Nobody matches");
  });
});

describe("requests", () => {
  const request = (over = {}) => ({
    id: "r1", user_id: "u", amount_minor: 100_000, status: "pending", employee_name: "Ann", department_name: "Sales",
    // Already the 25th in Kazakhstan.
    created_at: "2026-12-24T19:49:00", ...over,
  });
  const rows = (group: string) => [...[...host.querySelectorAll("main tbody")].find((b) => b.querySelector("th")!.textContent!.startsWith(group))?.querySelectorAll(".ui-record-name") ?? []].map((b) => b.textContent);
  beforeEach(() => signIn(company("alpha", "manager", "Sales")));

  it("are grouped by what is left to do, with counts and sums", async () => {
    server.listRequests.mockResolvedValue([
      request(), request({ id: "r2", employee_name: "Bob", amount_minor: 250_000 }), request({ id: "r3", employee_name: "Cid", status: "approved" }),
      request({ id: "r4", employee_name: "Dan", status: "paid", department_name: null }), request({ id: "r5", employee_name: "Eve", status: "rejected", rejection_reason: "Too late" }),
    ]);
    await show(<CompanyRequestsPage />);
    expect([rows("To decide"), rows("Approved, to pay"), rows("Closed")]).toEqual([["Ann", "Bob"], ["Cid"], ["Dan", "Eve"]]);
    expect(main()).toContain("To decide23,500 ₸");
    expect(main()).toContain("25 Dec 2026");
    expect(main()).toContain("Too late");
    await choose(labelled("Department"), "none");
    expect([rows("To decide"), rows("Closed")]).toEqual([[], ["Dan"]]);
    expect(main()).not.toContain("To decide");
    await choose(labelled("Department"), "");
    await choose(labelled("Status"), "approved");
    expect(rows("Approved, to pay")).toEqual(["Cid"]);
    await choose(labelled("Employee"), "zzz");
    expect(main()).toContain("Nothing matches");
  });

  it.each([
    ["manager", "pending", "Approve", "Yes, approve", "approveRequest", ["alpha", "r1"], "The owner pays it"],
    ["owner", "pending", "Approve", "Yes, approve", "approveRequest", ["alpha", "r1"], "Pay the employee"],
    ["manager", "pending", "Reject", "Yes, reject", "rejectRequest", ["alpha", "r1", undefined], "Request rejected"],
    ["owner", "approved", "Mark as paid", "Yes, mark as paid", "recordExternalPayout", ["alpha", "r1"], "ARQAU did not transfer any money"],
  ] as const)("%s, %s: %s is sent once, and only after confirming", async (role, status, action, yes, call, sent, result) => {
    signIn(company("alpha", role));
    server.listRequests.mockResolvedValue([request({ status })]);
    await show(<CompanyRequestsPage />);
    await press(action);
    expect(server[call]).not.toHaveBeenCalled();
    expect(dialog()!.textContent).toContain("1,000 ₸Ann");
    await act(async () => { const confirm = button(yes)!; confirm.click(); confirm.click(); });
    expect(server[call]).toHaveBeenCalledExactlyOnceWith(...sent);
    expect(dialog()).toBeNull();
    expect(host.querySelector("main [role=status]:last-child")!.textContent).toContain(result);
  });

  it("a manager sees who pays an approved request, and no button for it", async () => {
    server.listRequests.mockResolvedValue([request({ status: "approved" })]);
    await show(<CompanyRequestsPage />);
    expect(main()).toContain("The owner pays it and marks it as paid.");
    expect(main()).not.toContain("you pay approved requests yourself");
    expect(button("Mark as paid")).toBeUndefined();
    await press("Ann");
    expect(dialog()!.textContent).toContain("The owner pays it");
    expect(button("Mark as paid")).toBeUndefined();
  });

  it("of one's own are left to somebody else", async () => {
    signIn(company("alpha", "owner"));
    server.listRequests.mockResolvedValue([request({ is_own_request: true }), request({ id: "r2", employee_name: "Me", status: "approved", is_own_request: true })]);
    await show(<CompanyRequestsPage />);
    for (const name of ["Ann", "Me"]) {
      await press(name);
      expect(dialog()!.textContent).toContain("Another administrator must handle it");
      for (const action of ["Approve", "Reject", "Mark as paid"]) expect(button(action)).toBeUndefined();
      await act(async () => { dialog()!.dispatchEvent(new Event("cancel", { cancelable: true })); });
    }
  });

  it("have no buttons without the right to decide or pay", async () => {
    signIn({ ...company("alpha", "manager"), permissions: ["company.view", "requests.view"] });
    server.listRequests.mockResolvedValue([request(), request({ id: "r2", employee_name: "Bob", status: "approved" })]);
    await show(<CompanyRequestsPage />);
    await press("Ann");
    for (const action of ["Approve", "Reject", "Mark as paid"]) expect(button(action)).toBeUndefined();
  });

  it("show the refusal and the new state when somebody else was faster", async () => {
    server.listRequests.mockResolvedValue([request()]);
    await show(<CompanyRequestsPage />);
    await press("Approve");
    server.approveRequest.mockRejectedValue(new ApiError("Request is not pending", 409));
    server.listRequests.mockResolvedValue([request({ status: "rejected", rejected_at: "2026-12-25T06:00:00" })]);
    await press("Yes, approve");
    expect(dialog()!.querySelector("[role=alert]")).not.toBeNull();
    expect(dialog()!.textContent).toContain("Rejected");
    expect(button("Yes, approve")).toBeUndefined();
  });

  it("tell the history of one request", async () => {
    server.listRequests.mockResolvedValue([request({ status: "paid", approved_at: "2026-12-25T06:00:00", paid_at: "2026-12-26T06:00:00" })]);
    await show(<CompanyRequestsPage />);
    await press("Ann");
    expect([...dialog()!.querySelectorAll("ol li")].map((li) => li.textContent)).toEqual(["Requested25 Dec 2026", "Approved25 Dec 2026", "Marked as paid26 Dec 2026"]);
  });
});

describe("the company dashboard", () => {
  const wait = (id: string, over = {}) => ({ id, user_id: "u", amount_minor: 100_000, status: "pending", employee_name: id, department_name: "Sales", created_at: "2026-12-10T00:00:00", ...over });

  it("lists open requests only, the longest wait first", async () => {
    signIn(company("alpha", "owner"));
    server.listRequests.mockResolvedValue([wait("Done", { status: "paid" }), wait("New", { created_at: "2026-12-24T20:00:00" }), wait("Approved", { status: "approved", created_at: "2026-12-01T00:00:00" }), wait("Old")]);
    await show(<CompanyOverviewPage />);
    const table = host.querySelector("main table")!;
    expect([...table.querySelectorAll("tbody tr td:first-child")].map((td) => td.textContent)).toEqual(["Old", "New", "Approved"]);
    expect(table.textContent).toContain("25 Dec 2026"); // the day in Kazakhstan
    expect(table.querySelector("button")).toBeNull();
  });

  it("asks only for the month that was chosen, and says when it cannot be read", async () => {
    signIn(company("alpha", "owner"));
    await show(<CompanyOverviewPage />);
    for (const name of ["overview", "memberships", "listRequests", "getPolicy"]) expect(server[name], name).toHaveBeenCalledOnce();
    const month = host.querySelector("main select") as HTMLSelectElement;
    server.overview.mockResolvedValue({ ...overview(true), month: month.options[1].value, requested_in_month: 5 });
    await choose(month, month.options[1].value);
    expect(server.overview).toHaveBeenLastCalledWith("alpha", month.options[1].value);
    expect(main()).toContain("5 of 7 people");
    for (const name of ["memberships", "listRequests", "getPolicy"]) expect(server[name], name).toHaveBeenCalledOnce();
    server.overview.mockRejectedValue(new ApiError("x", 503));
    await choose(month, month.options[2].value);
    expect(host.querySelector("main [role=alert]")).not.toBeNull();
    expect(main()).not.toContain("of 7 people");
  });

  it("gives a department manager no department table, link or salary", async () => {
    signIn(company("alpha", "manager", "Sales"));
    await show(<CompanyOverviewPage />);
    expect(main()).toContain("2 of 7 people");
    expect(host.querySelectorAll("main table")).toHaveLength(1);
    expect(columns()).toEqual(["Employee", "Requested", "Status", "Amount"]);
    expect(host.querySelector('main a[href="/business/departments"]')).toBeNull();
    expect(main()).not.toMatch(/salar|999/i);
    expect(server.getPolicy).not.toHaveBeenCalled();
    expect(server.invitations).not.toHaveBeenCalled();
  });
});

describe("departments", () => {
  beforeEach(() => signIn(company("alpha", "owner")));
  const icon = (name: string) => act(async () => (host.querySelector(`main button[aria-label="${name}"]`) as HTMLButtonElement).click());

  it("are added, renamed and removed in a dialog, which keeps the refusal in view", async () => {
    await show(<CompanyDepartmentsPage />);
    await press("Add department");
    await choose(labelled("Name"), " Support ");
    await act(async () => (dialog()!.querySelector("[type=submit]") as HTMLButtonElement).click());
    expect(server.createDepartment).toHaveBeenCalledExactlyOnceWith("alpha", "Support");
    await icon("Rename Sales");
    await choose(labelled("Name"), "Trade");
    await press("Save");
    expect(server.renameDepartment).toHaveBeenCalledExactlyOnceWith("alpha", "d1", "Trade");
    server.removeDepartment.mockRejectedValue(new ApiError("Move the employees of this department first", 409));
    await icon("Remove Sales");
    expect(server.removeDepartment).not.toHaveBeenCalled();
    await press("Yes, remove");
    expect(server.removeDepartment).toHaveBeenCalledExactlyOnceWith("alpha", "d1");
    expect(dialog()!.querySelector("[role=alert]")).not.toBeNull();
  });
});

describe("changes of access while the page is open", () => {
  it("follow the server on the next load", async () => {
    signIn(company("alpha", "owner"));
    await show(<CompanyRequestsPage />);
    expect(nav()).toHaveLength(8);
    signIn(company("alpha", "manager"));
    await press("Refresh");
    expect(nav()).toHaveLength(5);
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
    expect(nav()).toHaveLength(5);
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
