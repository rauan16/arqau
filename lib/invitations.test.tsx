import { act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import EmailPreferences from "@/components/app/EmailPreferences";
import { AuthPage } from "@/components/app/auth/AuthPage";
import Invitations from "@/components/app/Invitations";
import InvitePage from "@/components/app/InvitePage";
import LanguageSync from "@/components/app/LanguageSync";
import { CompanyEmployeesPage } from "@/components/app/company/Employees";
import { ApiError, type CompanyMembership, type InvitationPreview } from "@/lib/api";
import { CompanyProvider } from "@/lib/company-context";
import { LanguageProvider } from "@/lib/language-context";

const TOKEN = "t".repeat(43);
const m = vi.hoisted(() => {
  const mock = (names: string[]) => Object.fromEntries(names.map((name) => [name, vi.fn()])) as Record<string, ReturnType<typeof vi.fn>>;
  return {
    links: mock(["mine", "preview", "accept", "decline"]),
    company: mock(["memberships", "departments", "invitations", "invite", "resendInvitation", "withdrawInvitation"]),
    other: mock(["list", "onboardEmployee", "offers", "acceptOffer", "preferences", "savePreferences", "replace"]),
    auth: { state: "unauthenticated", user: null as null | { id: string; email: string }, logout: vi.fn(), refreshUser: vi.fn(), login: vi.fn(), register: vi.fn() },
  };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: m.other.replace }), usePathname: () => "/business" }));
vi.mock("@/lib/auth-context", () => ({ useAuth: () => m.auth }));
vi.mock("@/lib/api", async (original) => {
  const real = await original<typeof import("@/lib/api")>();
  return {
    ...real,
    api: {
      ...real.api,
      invitations: m.links,
      company: { ...real.api.company, ...m.company },
      employees: { ...real.api.employees, list: m.other.list },
      employers: { ...real.api.employers, onboardEmployee: m.other.onboardEmployee },
      employments: { ...real.api.employments, invitations: m.other.offers, accept: m.other.acceptOffer },
      auth: { ...real.api.auth, preferences: m.other.preferences, savePreferences: m.other.savePreferences },
    },
  };
});

const invitation = (over: Partial<InvitationPreview> = {}): InvitationPreview => ({
  status: "pending", employer_name: "Alpha", email_hint: "a***@example.com", expires_at: "2026-12-31T19:30:00.123", for_you: null, terms: null, ...over,
});
const terms = { invitation_id: "i1", employer_name: "Alpha", monthly_salary_amount_minor: 35_000_000, department_name: "Sales", start_date: "2026-12-01T00:00:00", expires_at: "2026-12-31T00:00:00" };
const mine = invitation({ for_you: true, terms });

let host: HTMLDivElement;
let unmount: () => void = () => {};
async function show(element: ReactElement, locale: "en" | "ru" | null = "en") {
  if (locale) localStorage.setItem("arqau-locale", locale);
  const root = createRoot(host);
  unmount = () => act(() => root.unmount());
  await act(async () => root.render(<LanguageProvider><CompanyProvider>{element}</CompanyProvider></LanguageProvider>));
  await act(async () => {});
}
const open = (preview: InvitationPreview | Error, locale: "en" | "ru" | null = "en") => {
  if (preview instanceof Error) m.links.preview.mockRejectedValue(preview);
  else m.links.preview.mockResolvedValue(preview);
  window.history.replaceState(null, "", `/invite?lang=ru#${TOKEN}`);
  return show(<InvitePage />, locale);
};
const text = () => host.textContent!;
const button = (name: string) => [...host.querySelectorAll("button")].find((b) => b.textContent!.trim() === name) as HTMLButtonElement;
const press = (name: string) => act(async () => button(name).click());
const hrefs = () => [...host.querySelectorAll("a")].map((a) => a.getAttribute("href"));
function type(label: string, value: string) {
  const input = [...host.querySelectorAll("label")].find((l) => l.textContent!.startsWith(label))!.control as HTMLInputElement;
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")!.set!.call(input, value);
  return act(async () => { input.dispatchEvent(new Event(input.tagName === "SELECT" ? "change" : "input", { bubbles: true })); });
}
const signIn = (email = "a@example.com") => Object.assign(m.auth, { state: "authenticated", user: { id: "u1", email } });

beforeAll(() => {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});
beforeEach(() => {
  [m.links, m.company, m.other].forEach((group) => Object.values(group).forEach((mock) => mock.mockReset().mockResolvedValue([])));
  Object.assign(m.auth, { state: "unauthenticated", user: null });
  m.auth.logout.mockReset().mockResolvedValue(undefined);
  host = document.body.appendChild(document.createElement("div"));
});
afterEach(() => { unmount(); unmount = () => {}; host.remove(); localStorage.clear(); sessionStorage.clear(); window.history.replaceState(null, "", "/"); });

describe("the page behind an invitation link", () => {
  it("takes the token out of the address and keeps it through sign-in", async () => {
    await open(invitation());
    expect(window.location.href).not.toContain(TOKEN);
    expect(m.links.preview).toHaveBeenCalledWith(TOKEN);
    expect(text()).toContain("Alpha invites you");
    expect(text()).toContain("a***@example.com");
    expect(text()).toContain("Valid until 1 Jan 2027"); // the day in Kazakhstan, as in the email
    expect(text()).not.toContain("₸");
    expect(button("Accept the invitation")).toBeUndefined();
    expect(hrefs()).toEqual(expect.arrayContaining(["/invite/register", "/login?next=%2Finvite"]));
    expect(hrefs().join()).not.toContain(TOKEN);
    unmount();
    // Back from sign-in: no token in the address any more.
    signIn();
    m.links.preview.mockResolvedValue(mine);
    await show(<InvitePage />);
    expect(m.links.preview).toHaveBeenLastCalledWith(TOKEN);
    expect(text()).toMatch(/350[\s,]000 ₸/);
  });

  it("answers nothing by itself, then accepts once", async () => {
    signIn();
    await open(mine);
    expect(m.links.accept).not.toHaveBeenCalled();
    await press("Accept the invitation");
    expect(m.links.accept).toHaveBeenCalledExactlyOnceWith({ token: TOKEN });
    expect(text()).toContain("You have joined Alpha");
    expect(sessionStorage.length).toBe(0);
  });

  it("declines without an account, after asking", async () => {
    await open(invitation());
    await press("Decline");
    expect(m.links.decline).not.toHaveBeenCalled();
    await press("Yes, decline");
    expect(m.links.decline).toHaveBeenCalledExactlyOnceWith({ token: TOKEN });
    expect(text()).toContain("Invitation declined");
  });

  it("offers nothing to somebody else's account except leaving it", async () => {
    signIn("b@example.com");
    await open(invitation({ for_you: false }));
    expect(text()).toContain("a***@example.com");
    expect(text()).toContain("b@example.com");
    expect(button("Accept the invitation")).toBeUndefined();
    expect(button("Decline")).toBeUndefined();
    await press("Sign out and use the right account");
    expect(m.auth.logout).toHaveBeenCalledOnce();
  });

  it.each([
    ["expired", "This invitation has expired", "Срок приглашения истёк"],
    ["withdrawn", "This invitation was withdrawn", "Приглашение отозвано"],
    ["replaced", "There is a newer invitation", "Есть более новое приглашение"],
    ["accepted", "already accepted", "уже принято"],
    ["declined", "already declined", "уже отклонено"],
  ] as const)("explains a link that is %s", async (status, en, ru) => {
    for (const [locale, words] of [["en", en], ["ru", ru]] as const) {
      await open(invitation({ status }), locale);
      expect(text()).toContain(words);
      expect(button("Accept the invitation") ?? button("Принять приглашение")).toBeUndefined();
      unmount();
    }
  });

  it("shows what happened when it was withdrawn while the page was open", async () => {
    signIn();
    await open(mine);
    m.links.accept.mockRejectedValue(new ApiError("The company withdrew this invitation", 409));
    m.links.preview.mockResolvedValue(invitation({ status: "withdrawn", for_you: true }));
    await press("Accept the invitation");
    expect(text()).toContain("This invitation was withdrawn");
    expect(button("Accept the invitation")).toBeUndefined();
  });

  it("tells a wrong link from a server that is down", async () => {
    await open(new ApiError("Invitation not found", 404));
    expect(text()).toContain("This link does not work");
    unmount();
    await open(new ApiError("Server error", 503));
    expect(text()).not.toContain("does not work");
    m.links.preview.mockResolvedValue(invitation());
    await press("Try again");
    expect(text()).toContain("Alpha invites you");
    unmount();
    sessionStorage.clear();
    await show(<InvitePage />);
    expect(text()).toContain("Open the link from your email");
  });

  it("waits for the session check, and keeps the link when the server is down", async () => {
    m.auth.state = "loading";
    await open(invitation());
    expect(host.querySelector("[aria-busy=true]")).not.toBeNull();
    expect(m.links.preview).not.toHaveBeenCalled();
    unmount();
    m.auth.state = "unavailable";
    await show(<InvitePage />);
    await press("Try again");
    expect(m.auth.refreshUser).toHaveBeenCalled();
    expect(sessionStorage.length).toBe(1);
  });

  it("opens in the language of the email, unless the visitor chose another", async () => {
    await open(invitation(), null);
    expect(text()).toContain("приглашает вас");
    await press("EN");
    expect(text()).toContain("invites you");
    unmount();
    await open(invitation(), "en");
    expect(text()).toContain("invites you");
  });
});

describe("signing in from an invitation", () => {
  it.each(["login", "signup"] as const)("%s says which address to use and returns to it", async (mode) => {
    await open(invitation());
    unmount();
    window.history.replaceState(null, "", mode === "login" ? "/login?next=/invite" : "/invite/register");
    await show(<AuthPage mode={mode} />);
    expect(text()).toContain("invitation from Alpha");
    expect(text()).toContain("a***@example.com");
    expect(text()).not.toContain("Set up a company");
    await type("Email", "a@example.com");
    await type("Password", "long-enough");
    await act(async () => { host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    expect(m.other.replace).toHaveBeenCalledExactlyOnceWith("/invite");
    if (mode === "signup") expect(m.auth.register).toHaveBeenCalledExactlyOnceWith("a@example.com", "long-enough", undefined, TOKEN);
  });
});

describe("invitations on the dashboard", () => {
  it("lists those sent by email and earlier offers, and answers each in its own way", async () => {
    m.links.mine.mockResolvedValue([terms]);
    m.other.offers.mockResolvedValue([{ employment_id: "e1", employer_name: "Beta", monthly_salary_amount_minor: 100 }]);
    await show(<Invitations />);
    const accept = () => [...host.querySelectorAll("button")].filter((b) => b.textContent === "Accept");
    expect(accept()).toHaveLength(2);
    await act(async () => accept()[0].click());
    expect(m.links.accept).toHaveBeenCalledExactlyOnceWith({ invitation_id: "i1" });
    await act(async () => accept()[1].click());
    expect(m.other.acceptOffer).toHaveBeenCalledExactlyOnceWith("e1");
  });
});

describe("an owner", () => {
  const sent = (over = {}) => ({
    id: "i1", email: "new@example.com", status: "pending", email_status: "sent", display_name: null, department_name: "Sales",
    monthly_salary_amount_minor: 100, start_date: "2026-12-01T00:00:00", expires_at: "2026-12-31T00:00:00", ...over,
  });
  const membership = (permissions: string[]) => [{
    employer: { id: "c1", legal_name: "Alpha", status: "active", created_at: "" }, role: "owner", department_id: null, department_name: null, permissions,
  }] as unknown as CompanyMembership[];
  beforeEach(() => {
    signIn("owner@example.com");
    m.company.memberships.mockResolvedValue(membership(["employees.view", "employees.manage", "salary.view"]));
  });
  const tab = (name: string) => [...host.querySelectorAll(".ui-segments button")].find((b) => b.textContent!.startsWith(name)) as HTMLButtonElement;
  const invitations = (name = "Invitations") => act(async () => tab(name).click());
  const submit = () => act(async () => { host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });

  it("invites by email in a chosen language", async () => {
    await show(<CompanyEmployeesPage />);
    await press("Invite an employee");
    await type("Email", "new@example.com");
    await type("Monthly salary", "350 000");
    await type("Language of the email", "ru");
    await submit();
    expect(m.company.invite).toHaveBeenCalledExactlyOnceWith("c1", expect.objectContaining({ email: "new@example.com", monthly_salary_amount_minor: 35_000_000, language: "ru" }));
    expect(m.other.onboardEmployee).not.toHaveBeenCalled();
    expect(text()).toContain("Invitation created");
    expect(tab("Invitations").getAttribute("aria-pressed")).toBe("true");
  });

  it("is added at once with their own address", async () => {
    await show(<CompanyEmployeesPage />);
    await press("Invite an employee");
    await type("Email", "Owner@Example.com");
    await type("Monthly salary", "1");
    await submit();
    expect(m.other.onboardEmployee).toHaveBeenCalledOnce();
    expect(m.company.invite).not.toHaveBeenCalled();
  });

  it.each([["failed", "not delivered"], ["not_sent", "was not sent"], ["queued", "on its way"], ["sent", "Email sent"]])("sees that the email is %s", async (email_status, words) => {
    m.company.invitations.mockResolvedValue([sent({ email_status })]);
    await show(<CompanyEmployeesPage />);
    // Only an email that did not arrive needs attention before the list is opened.
    expect(tab("Invitations").textContent).toBe(`Invitations 1${email_status === "failed" || email_status === "not_sent" ? "emails not delivered: 1" : ""}`);
    await invitations();
    expect(text()).toContain(words);
  });

  it("sees the email leave without refreshing, and the page does not ask forever", async () => {
    vi.useFakeTimers();
    try {
      m.company.invitations.mockImplementation(async () => [sent({ email_status: "queued" })]);
      await show(<CompanyEmployeesPage />);
      await invitations();
      const first = m.company.invitations.mock.calls.length;
      for (let i = 0; i < 20; i++) await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
      expect(m.company.invitations).toHaveBeenCalledTimes(first + 4);
      m.company.invitations.mockResolvedValueOnce([sent({ id: "i2", email_status: "queued" })]).mockResolvedValue([sent({ id: "i2" })]);
      await press("Refresh");
      await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
      expect(text()).toContain("Email sent");
    } finally {
      vi.useRealTimers();
    }
  });

  it("can send again and withdraw, and reads the limit correctly", async () => {
    m.company.invitations.mockResolvedValue([sent()]);
    await show(<CompanyEmployeesPage />, "ru");
    await invitations("Приглашения");
    m.company.resendInvitation.mockRejectedValue(new ApiError("Rate limited", 429));
    await press("Отправить ещё раз");
    expect(text()).toContain("Слишком много приглашений");
    expect(text()).not.toContain("Подождите минуту");
    await press("Отозвать");
    expect(m.company.withdrawInvitation).not.toHaveBeenCalled();
    await press("Да, отозвать");
    expect(m.company.withdrawInvitation).toHaveBeenCalledExactlyOnceWith("c1", "i1");
  });

  it("sees a refusal without buttons the server would reject", async () => {
    m.company.invitations.mockResolvedValue([sent({ status: "declined" }), sent({ id: "i2", status: "expired" })]);
    await show(<CompanyEmployeesPage />);
    await invitations();
    const named = (name: string) => [...host.querySelectorAll("button")].filter((b) => b.textContent === name);
    expect(text()).toContain("Declined");
    expect([named("Send again").length, named("Withdraw").length]).toEqual([1, 1]);
  });

  it("is the only one whose page asks for invitations", async () => {
    m.company.memberships.mockResolvedValue(membership(["employees.view"]));
    await show(<CompanyEmployeesPage />);
    expect(m.company.invitations).not.toHaveBeenCalled();
  });
});

describe("email settings", () => {
  const saved = { language: "en", email_new_requests: true, email_company_updates: true, decides_requests: true };

  it("offers only what can be turned off", async () => {
    m.other.preferences.mockResolvedValue({ ...saved, decides_requests: false });
    await show(<EmailPreferences />);
    expect(host.querySelectorAll("input")).toHaveLength(1);
    expect(text()).toContain("Always sent");
  });

  it("saves a change, and puts it back when saving fails", async () => {
    m.other.preferences.mockResolvedValue(saved);
    m.other.savePreferences.mockResolvedValue({ ...saved, email_new_requests: false });
    await show(<EmailPreferences />);
    const boxes = () => [...host.querySelectorAll("input")];
    await act(async () => boxes()[0].click());
    expect(m.other.savePreferences).toHaveBeenCalledExactlyOnceWith({ email_new_requests: false });
    expect(boxes().map((b) => b.checked)).toEqual([false, true]);
    expect(text()).toContain("Saved.");
    m.other.savePreferences.mockRejectedValue(new ApiError("x", 500));
    await act(async () => boxes()[1].click());
    expect(boxes().map((b) => b.checked)).toEqual([false, true]);
    expect(text()).not.toContain("Saved.");
    expect(host.querySelector("[role=alert]")).not.toBeNull();
  });

  it("can be loaded again", async () => {
    m.other.preferences.mockRejectedValueOnce(new ApiError("x", 500)).mockResolvedValue(saved);
    await show(<EmailPreferences />);
    await press("Try again");
    expect(host.querySelectorAll("input")).toHaveLength(2);
  });

  it("follow the language of the interface, told to the server once", async () => {
    signIn();
    await show(<LanguageSync />, "ru");
    expect(m.other.savePreferences.mock.calls).toEqual([[{ language: "ru" }]]);
    unmount();
    await show(<LanguageSync />, "ru");
    expect(m.other.savePreferences).toHaveBeenCalledOnce();
    unmount();
    await show(<LanguageSync />, "en");
    expect(m.other.savePreferences).toHaveBeenLastCalledWith({ language: "en" });
  });
});
