import { act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import Home from "@/app/page";
import { GetMoneyPage, WhatIfPage } from "@/components/app/AuthenticatedPages";
import { AuthPage } from "@/components/app/auth/AuthPage";
import DemoStart from "@/components/app/auth/DemoStart";
import WaitlistPage from "@/components/app/auth/WaitlistPage";
import PrivacyPage from "@/components/landing/PrivacyPage";
import VideoSection, { embedAddress } from "@/components/landing/VideoSection";
import { landingFacts } from "@/lib/landingFacts";
import { LanguageProvider } from "@/lib/language-context";
import { checkPurchase, safeToSpend, SAMPLE_MONTH, SAMPLE_WAGES } from "@/lib/sampleMonth";

const analyzePurchase = vi.hoisted(() => vi.fn());
const ewa = vi.hoisted(() => ({ getCalculation: vi.fn(), getRequests: vi.fn(), cancelRequest: vi.fn() }));
const shifts = vi.hoisted(() => ({ mine: vi.fn(), addMine: vi.fn() }));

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
      shifts: { ...real.api.shifts, ...shifts },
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
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  const observer = class { observe() {} unobserve() {} disconnect() {} };
  vi.stubGlobal("IntersectionObserver", observer);
  vi.stubGlobal("ResizeObserver", observer);
  window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as never;
});
beforeEach(() => { analyzePurchase.mockReset(); host = document.body.appendChild(document.createElement("div")); });
afterEach(() => { unmount(); host.remove(); localStorage.clear(); });

describe.each(["en", "ru"] as const)("screens in %s", (locale) => {
  it("never show an unfilled placeholder", async () => {
    for (const element of [<Home key="home" />, <WaitlistPage key="signup" />, <PrivacyPage key="privacy" />, <AuthPage key="login" mode="login" />]) {
      await show(element, locale);
      expect(host.textContent!.length).toBeGreaterThan(100);
      expect(host.textContent).not.toMatch(/\{\w+\}/);
      unmount();
    }
    unmount = () => {};
  });

  it("landing leads visitors to early access, never to an account form", async () => {
    await show(<Home />, locale);
    const targets = [...host.querySelectorAll("a")].map((a) => a.getAttribute("href")!).filter((href) => !/^(#|https:|mailto:)/.test(href));
    expect(new Set(targets)).toEqual(new Set(["/signup", "/demo", "/learn", "/privacy"]));
    expect(host.textContent).not.toMatch(/create (an )?account|register a company|new account|создать аккаунт|создайте аккаунт|новый аккаунт|зарегистрировать/i);
  });

  it("landing links to the demo and makes no unsupported promise", async () => {
    await show(<Home />, locale);
    expect(host.querySelector('#top a[href="/demo"]')).not.toBeNull();
    expect(host.textContent).not.toMatch(
      /within a few minutes|optimal|personal manager|priority support|join the companies|120 ₸|450 ₸|в течение нескольких минут|оптимальн|персональный менеджер|приоритетная поддержка|присоединяйтесь к компаниям/i,
    );
  });

  it("landing says only what is confirmed, and links lead somewhere", async () => {
    await show(<Home />, locale);
    for (const a of host.querySelectorAll('a[href^="#"]')) expect(host.querySelector(a.getAttribute("href")!)).not.toBeNull();
    expect(host.querySelectorAll("h1")).toHaveLength(1);
    // The other language never leaks in.
    if (locale === "en") expect(host.textContent).not.toMatch(/[а-яё]/i);
    // Unconfirmed: neither a claim nor the developer's note about it.
    expect(landingFacts.survey).toBeNull();
    expect(host.textContent).not.toMatch(/To confirm|on the waitlist|в листе ожидания|messages sent|обращений отправлено/i);
    // Every figure outside the survey belongs to the same sample month, its shifts included.
    const amounts = new Set(host.textContent!.match(/\d{1,3}(?:[ ,\u00a0\u202f]\d{3})+(?= ?\s?₸)/g)!.map((item) => Number(item.replace(/\D/g, ""))));
    expect([...amounts].filter((item) => ![34_500, 15_000, 50_000, 150_000, 182_000, 132_000, 40_000, 22_500, 25_000, 9_500, 15_500, 60_000, 405_000, 223_000, 120_000, 78_500, 14_000, 6_900, 3_600, 390_000, 195_000, 30_000, 20_000, 2_500].includes(item))).toEqual([]);
  });

  it("the research names roles only, counts no interviews and quotes nobody", async () => {
    await show(<Home />, locale);
    const research = host.querySelector("#research")!.textContent!;
    expect(host.querySelector("#research h2")!.textContent).toBe(locale === "en" ? "We asked. We listened. Now we test." : "Спросили. Услышали. Теперь проверяем.");
    // No total anywhere on the page until there is a list of respondents without duplicates.
    expect(host.textContent).not.toMatch(/\d+\s*\+|before we built|потом строили/i);
    // The study is not mentioned until its export is counted.
    expect(research).not.toMatch(/survey|participants|respondents|validated|опрос(?!ы)|участник|респондент/i);
    expect(research).not.toMatch(/%|[“”"]|Eurasian|EZ Solutions|Fiztex|KPMG|Pulatova|Кожалы|HR interviews|HR-интервью|event management|мероприят|Bank|банк/i);
    // Four entries, each with its kind of evidence. A written response is never called an interview.
    const log = [...host.querySelectorAll("#research-log ul li")].map((item) => [...item.querySelectorAll("p")].map((part) => part.textContent));
    expect(log).toEqual(locale === "en" ? [
      ["HR, organization of about 80 people", "Interview", "Requests are rare and are handled manually."],
      ["Specialist", "Interview", "Early wage access can lead to another financial shortage later."],
      ["Financial-sector specialist", "Conversation", "Where salaries are paid twice a month, the need for early access may be less frequent."],
      ["HR specialist", "Written response", "Demand may be higher in cafe and retail chains."],
    ] : [
      ["HR, организация около 80 человек", "Интервью", "Просьбы редкие, их обрабатывают вручную."],
      ["Специалист", "Интервью", "Ранняя выплата может позже привести к новой нехватке денег."],
      ["Специалист финансового сектора", "Разговор", "Там, где зарплату платят дважды в месяц, ранняя выплата может быть нужна реже."],
      ["HR-специалист", "Письменный ответ", "В сетях кафе и магазинов спрос может быть выше."],
    ]);
    expect(research).not.toMatch(/mentor|Uzbekistan|lawyer|ментор|Узбекистан|юрист/i);
    expect(research.match(/80/g)).toHaveLength(1);
    expect(host.querySelector("#research-log")!.textContent).toMatch(locale === "en" ? /not a total\.$/ : /а не итог\.$/);
    // Nothing outside the four contacts is used as evidence.
    expect(research).not.toMatch(/written answers of|several people|must not add risk|1C|ответы одной организации|несколько человек|риски и нагрузку|1С/i);
  });

  it("the pilot partners are in talks, nothing more", async () => {
    await show(<Home />, locale);
    const partners = host.querySelector("#pilot-partners")!;
    expect([...partners.querySelectorAll("ul li")].map((item) => item.textContent)).toEqual(["Navat", "Del Cappuccino"]);
    expect(partners.textContent).toMatch(locale === "en" ? /We are in talks with Navat and Del Cappuccino about a first pilot\. It has not started yet\./ : /Мы ведём переговоры с Navat и Del Cappuccino о первом пилоте\. Он ещё не начался\./);
    expect(partners.textContent).toMatch(locale === "en" ? /Will employers pay for it\?/ : /Готовы ли работодатели платить\?/);
    expect(partners.textContent).not.toMatch(/agreed|signed|launched|customers?|clients?|already (use|pay)|согласи|подписа|запущен|клиент|уже (пользуются|платят)/i);
    expect(host.textContent).not.toMatch(/first employer|первого работодателя/i);
    expect(host.querySelector("#pricing")!.textContent).toContain(locale === "en" ? "In talks with two companies" : "Идут переговоры с двумя компаниями");
  });

  it("promises no automatic email and no deletion at exactly 24 hours", async () => {
    const promise = /we (will )?write (to you )?when|will contact you|will (email|notify) you|напишем вам|свяжемся с вами|сообщим вам|deleted after 24 hours\.|удаляется через 24 часа/i;
    for (const page of [<Home key="home" />, <WaitlistPage key="signup" />, <DemoStart key="demo" />]) {
      await show(page, locale);
      expect(host.textContent).not.toMatch(promise);
      unmount();
    }
    await show(<Home />, locale);
    const answer = [...host.querySelectorAll("#faq details")].find((item) => (locale === "en" ? /How does an employee get access/ : /Как сотруднику получить доступ/).test(item.textContent!))!;
    for (const part of locale === "en" ? [/not open yet/, /waitlist/, /does not open an account/, /no automatic email/] : [/пока нет/, /списке раннего доступа/, /не создаётся/, /автоматического письма не будет/]) expect(answer.textContent).toMatch(part);
    // The last banner offers the same three ways as the access section, by the same names.
    const names = (id: string) => [...host.querySelectorAll(`${id} h3`)].map((title) => title.textContent);
    expect(names("#start")).toEqual(names("#pricing"));
    const targets = (id: string) => [...host.querySelectorAll(`${id} article a`)].map((a) => a.getAttribute("href"));
    expect(targets("#start")).toEqual(targets("#pricing"));
  });

  it("the founder's story is not on the landing page", async () => {
    await show(<Home />, locale);
    expect(host.querySelector('#about, a[href="#about"]')).toBeNull();
    expect(host.textContent).not.toMatch(/Why ARQAU exists|Our story|payday gap myself|Our mission|Зачем нужен ARQAU|Наша история|по собственному опыту|Наша миссия/i);
  });

  it("the hero reads earned, safe to spend, what if", async () => {
    await show(<Home />, locale);
    const stages = [...host.querySelectorAll("#top ol > li:not([aria-hidden])")];
    expect(stages.map((stage) => stage.querySelector(".land-hero-label")!.textContent)).toEqual(locale === "en" ? ["Earned", "Safe to spend", "What if"] : ["Заработано", "Можно потратить", "Что если"]);
    expect(stages.map((stage) => stage.querySelector("a")?.getAttribute("href"))).toEqual([undefined, "#safe-to-spend", "#what-if"]);
  });

  it("a question is an empty letter to the ARQAU mailbox", async () => {
    await show(<Home />, locale);
    const link = [...host.querySelectorAll<HTMLAnchorElement>("#faq a")].find((a) => a.textContent!.trim() === (locale === "en" ? "Ask a question" : "Задать вопрос"))!;
    const letter = new URL(link.getAttribute("href")!);
    expect([letter.protocol, letter.pathname, letter.searchParams.get("subject"), letter.searchParams.get("body")!.trim()]).toEqual(["mailto:", landingFacts.contactEmail, "Question about ARQAU", ""]);
    expect(link.getAttribute("href")).not.toMatch(/[+\s]/);
  });

  it("early pay is five steps in order, each with its side", async () => {
    await show(<Home />, locale);
    const steps = [...host.querySelectorAll<HTMLElement>("#how-it-works li[data-side]")];
    expect(steps.map((step) => step.dataset.side)).toEqual(["employee", "employer", "employee", "employer", "employer"]);
    expect(steps.map((step) => step.querySelector("h3")!.textContent)).toEqual(locale === "en"
      ? ["Adds a shift", "Confirms", "Requests an amount", "Makes a decision", "Pays"]
      : ["Добавляет смену", "Подтверждает", "Запрашивает сумму", "Принимает решение", "Платит"]);
    // The side is said in words, not only shown by colour.
    for (const step of steps) expect(step.textContent).toContain(step.dataset.side === "employee" ? (locale === "en" ? "Employee" : "Сотрудник") : (locale === "en" ? "Employer" : "Работодатель"));
    expect(steps[4].textContent).toContain(locale === "en" ? "Outside ARQAU" : "Вне ARQAU");
  });

  it("the problem is three situations, none of them a quotation, each with a way on", async () => {
    await show(<Home />, locale);
    const problem = host.querySelector("#problem")!;
    expect([...problem.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute("href"))).toEqual(["#how-it-works", "#safe-to-spend", "#employers"]);
    expect(problem.textContent).not.toMatch(/[“”"«»]/);
    // The four entries of the research are the only customer evidence on the page.
    expect(host.textContent).not.toMatch(/described it to us|нам описала/i);
    expect(host.textContent).not.toContain("Safe to Spend");
    expect(problem.textContent).toMatch(locale === "en" ? /17\.4%/ : /17,4%/);
  });

  it("the sliders move the amount, the purchase and the answers together", async () => {
    await show(<Home />, locale);
    const plain = (selector: string) => host.querySelector(selector)!.textContent!.replace(/\s/g, " ").replace(/(\d)[, ](?=\d{3})/g, "$1 ");
    const sliders = () => [...host.querySelectorAll<HTMLInputElement>('#safe-to-spend input[type="range"]')];
    expect(sliders()).toHaveLength(4);
    expect(plain("#safe-to-spend output")).toBe("34 500 ₸");
    await type(sliders()[0], "45500000"); // 50,000 ₸ more income
    expect(plain("#safe-to-spend output")).toBe("84 500 ₸");
    expect(plain("#what-if")).toContain(locale === "en" ? "It fits." : "Укладывается.");
    expect(plain("#assistant")).toContain("84 500 ₸");
    await type(sliders()[1], "35000000"); // 350,000 ₸ spent: 105,000 left for 147,500 of plans
    expect(plain("#safe-to-spend output")).toBe("0 ₸");
    expect(plain("#safe-to-spend")).toContain(locale === "en" ? "42 500 ₸ short" : "не хватает 42 500 ₸");
    await act(async () => [...host.querySelectorAll<HTMLButtonElement>("#safe-to-spend button")].at(-1)!.click());
    expect(plain("#safe-to-spend output")).toBe("34 500 ₸");
  });

  it("a pilot inquiry is a draft with five questions in the reader's language", async () => {
    await show(<Home />, locale);
    const drafts = [...host.querySelectorAll('a[href^="mailto:"]')].map((a) => a.getAttribute("href")!).filter((href) => /subject=(ARQAU%20pilot|%D0%9F)/.test(href));
    expect(drafts).toHaveLength(3);
    expect(new Set(drafts).size).toBe(1);
    const address = new URL(drafts[0]);
    expect(address.pathname).toBe("rauan.serikov77@gmail.com");
    expect(drafts[0]).not.toMatch(/[+\s]/);
    const body = address.searchParams.get("body")!;
    expect(body.split("\r\n").filter(Boolean)).toHaveLength(5);
    expect(body).not.toMatch(/[^\r]\n/);
    expect(/[а-я]/i.test(body)).toBe(locale === "ru");
    expect(host.querySelector("#employers")!.textContent).toMatch(locale === "en" ? /Nothing is sent until you send it/ : /Ничего не отправится, пока вы сами не отправите/);
  });

  it("every pilot button offers a mail app, Gmail and a copy, with the same questions", async () => {
    const writeText = vi.fn();
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    await show(<Home />, locale);
    const press = (from: ParentNode, selector: string) => act(async () => from.querySelector<HTMLElement>(selector)!.click());
    for (const place of ["#employers", "#pricing", "#start"]) {
      await press(host, `${place} a[aria-haspopup="dialog"]`);
      const dialog = host.querySelector("dialog")!;
      expect(dialog.open).toBe(true);
      const [mail, gmail] = [...dialog.querySelectorAll("a")].map((a) => new URL(a.href));
      const body = mail.searchParams.get("body")!;
      const questions = body.split("\r\n").filter(Boolean);
      expect(questions).toHaveLength(5);
      expect([gmail.origin, gmail.searchParams.get("to"), gmail.searchParams.get("body")]).toEqual(["https://mail.google.com", mail.pathname, body]);
      writeText.mockReset().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("denied"));
      await press(dialog, "li button");
      for (const part of [mail.pathname, ...questions]) expect(writeText.mock.calls[0][0]).toContain(part);
      expect(dialog.textContent).toMatch(locale === "en" ? /Copied/ : /Скопировано/);
      // A browser that refuses says so instead of doing nothing.
      await press(dialog, "li button");
      expect(dialog.textContent).toMatch(locale === "en" ? /did not allow copying/ : /не разрешил копирование/);
      await press(dialog, "button");
      expect(host.querySelector("dialog")).toBeNull();
    }
  });

  it("the privacy policy is a draft, and Early Access links to it", async () => {
    await show(<WaitlistPage />, locale);
    expect(host.querySelector('form a[href="/privacy"]')).not.toBeNull();
    unmount();
    await show(<PrivacyPage />, locale);
    expect(host.textContent).toMatch(locale === "en" ? /Draft of .* A lawyer has not reviewed it/ : /Черновик от .* Юрист его ещё не проверял/);
    if (locale === "en") expect(host.querySelector("main")!.textContent).not.toMatch(/[а-яё]/i);
    expect(host.querySelector('a[href="mailto:rauan.serikov77@gmail.com"]')).not.toBeNull();
  });

  it("landing has every section, no invented price and no trace of a video that is not there", async () => {
    await show(<Home />, locale);
    const order = [...host.querySelectorAll("main > section")].map((section) => section.id);
    expect(order).toEqual(["top", "problem", "research", "solution", "experience", "how-it-works", "employers", "pricing", "faq", "start"]);
    expect(host.querySelector("#pricing")!.textContent).not.toMatch(/₸|\$|%/);
    // Three audiences, the same three questions, one next step each. Nothing promises an account.
    const ways = [...host.querySelectorAll("#pricing article")];
    expect(ways.map((way) => [way.querySelector("h3")!.textContent, way.querySelectorAll("dt").length, way.querySelectorAll("a").length])).toEqual(
      (locale === "en" ? ["Demo", "Company Pilot", "Employee Early Access"] : ["Демо", "Пилот для компании", "Ранний доступ для сотрудников"]).map((name) => [name, 3, 1]),
    );
    expect(ways.map((way) => way.querySelector("a")!.getAttribute("href")!.split("?")[0])).toEqual([expect.stringMatching(/^\/demo/), `mailto:${landingFacts.contactEmail}`, expect.stringMatching(/^\/signup/)]);
    expect(ways[2].textContent).toMatch(locale === "en" ? /Accounts are not open yet.*Join the waitlist/ : /Регистрация ещё не открыта.*Оставить заявку/);
    expect(landingFacts.solutionVideo).toBeNull();
    expect(host.querySelector("iframe, video")).toBeNull();
    expect(host.querySelector("main")!.textContent).not.toMatch(/video|видео/i);
  });

  it("landing shows the approved photos, never a whole mockup, and says which answers are without AI", async () => {
    await show(<Home />, locale);
    const photos = [...host.querySelectorAll<HTMLImageElement>("main img")].map((img) => decodeURIComponent(img.getAttribute("src")!).match(/\/([\w-]+)\.(?:webp|jpg|png)/)?.[1]);
    expect(photos).toEqual(["hero-warm-workspace", `dashboard-${locale}`, `what-if-${locale}`, `owner-${locale}`, "almaty"]);
    expect(host.querySelector("#assistant")!.textContent).toMatch(locale === "en" ? /counted by ARQAU without AI/ : /рассчитаны ARQAU без ИИ/);
    // Who moves the money is said where early pay is explained, not only among the questions.
    expect(host.querySelector("#how-it-works")!.textContent!.replace(/\s/g, " ")).toMatch(locale === "en" ? /ARQAU does not transfer money\. The employer pays the employee outside the platform/ : /ARQAU не переводит деньги\. Сотруднику платит работодатель, вне платформы/);
  });

  it("the video loads only after a click", async () => {
    await show(<VideoSection address="https://youtu.be/aaaaaaaaaaa" />, locale);
    expect(host.querySelector("iframe")).toBeNull();
    await act(async () => { host.querySelector("button")!.click(); });
    expect(host.querySelector("iframe")!.src).toContain("youtube-nocookie.com/embed/aaaaaaaaaaa");
  });

  it("landing What if answers like the product", async () => {
    await show(<Home />, locale);
    const section = host.querySelector("#what-if")!;
    expect(section.textContent!.replace(/\s/g, " ")).toMatch(locale === "en" ? /uses 15,500 ₸ planned for your goals/ : /придётся взять 15 500 ₸, запланированные на цели/);
    await act(async () => [...section.querySelectorAll("button")].find((b) => /^15.000/.test(b.textContent!))!.click());
    expect(section.textContent).toContain(locale === "en" ? "It fits." : "Укладывается.");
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

  it("earned pay by shifts names the hours, and a new shift only waits", async () => {
    ewa.getCalculation.mockResolvedValue({ ...wages, earned_amount_minor: 3_125_000, pay_type: "hourly", approved_minutes: 750, waiting_shifts: 1 });
    ewa.getRequests.mockResolvedValue([]);
    const one = { id: "a", work_date: "2026-12-05", minutes: 750, status: "approved", created_at: "", hourly_rate_minor: 250_000, amount_minor: 3_125_000 };
    shifts.mine.mockResolvedValue([{ ...one, id: "b", work_date: "2026-12-06", status: "waiting" }, one]);
    shifts.addMine.mockClear().mockResolvedValue({});
    await show(<GetMoneyPage />, locale);
    await act(async () => {});
    expect(text()).toContain(T("Approved shifts12.5 h", "Подтверждённые смены12,5 ч"));
    expect(text()).toContain(T("Waiting for approval", "Ждёт подтверждения"));
    expect(text()).toContain(T("Overtime, night and holiday rates, taxes and deductions are not counted", "Сверхурочные, ночные и праздничные ставки, налоги и удержания не учтены"));
    const press = (label: string) => act(async () => [...host.querySelectorAll("button")].find((b) => b.textContent!.trim() === label)!.click());
    await press(T("Add a shift", "Добавить смену"));
    await type([...host.querySelectorAll("dialog input")].at(-1) as HTMLInputElement, "12");
    await press(T("Add", "Добавить"));
    expect(shifts.addMine).toHaveBeenCalledExactlyOnceWith({ work_date: expect.any(String), minutes: 720 });
    expect(text()).toContain(T("It counts after your manager approves it", "Она будет учтена, когда менеджер её подтвердит"));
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

describe("the project video", () => {
  it.each([
    ["https://www.youtube.com/watch?v=aaaaaaaaaaa&t=10s", "https://www.youtube-nocookie.com/embed/aaaaaaaaaaa?autoplay=1&rel=0"],
    ["https://youtu.be/aaaaaaaaaaa", "https://www.youtube-nocookie.com/embed/aaaaaaaaaaa?autoplay=1&rel=0"],
    ["https://vimeo.com/123456789", "https://player.vimeo.com/video/123456789?autoplay=1"],
    ["/arqau.mp4", null],
  ])("%s", (address, player) => expect(embedAddress(address)).toBe(player));
});

describe("the sample month of the landing page", () => {
  // Pay and shifts of the same employee in the demo on the 26th: GET /ewa/calculation.
  it("counts only approved shifts", () => {
    expect(SAMPLE_WAGES).toMatchObject({ perShift: 3_000_000, earned: 39_000_000, available: 19_500_000, waiting: [26] });
  });

  // Answers of POST /financial/purchase-analysis for the demo employee (26 December 2026), whole tenge.
  it.each([
    [10_000, "covered", 24_500, []],
    [34_500, "covered", 0, []],
    [50_000, "uses_goals", 0, [15_500, 0, 0, 0]],
    [80_000, "uses_goals", 0, [25_000, 20_500, 0, 0]],
    [125_000, "uses_goals", 0, [25_000, 60_000, 5_500, 0]],
    [181_000, "uses_goals", 0, [25_000, 60_000, 22_500, 39_000]],
    [190_000, "exceeds_money_left", 0, [25_000, 60_000, 22_500, 40_000]],
  ])("agrees with the server at %i ₸", (price, verdict, safeAfter, short) => {
    const result = checkPurchase(SAMPLE_MONTH, price * 100);
    expect(result).toMatchObject({ verdict, safer_amount_minor: 3_450_000, safe_to_spend_after_minor: safeAfter * 100, net_after_minor: (182_000 - price) * 100 });
    expect(result.protections.map((item) => item.short_minor / 100)).toEqual(short.length ? short : [0, 0, 0, 0]);
  });

  it("a month that is already short says what the purchase adds, like the server", () => {
    const month = { ...SAMPLE_MONTH, expenses: 27_750_000 }; // 20,000 ₸ short before the purchase
    expect(safeToSpend(month)).toBe(0);
    const result = checkPurchase(month, 1_000_000);
    expect(result).toMatchObject({ verdict: "uses_goals", safer_amount_minor: 0, shortfall_minor: 3_000_000 });
    expect(result.protections.map((item) => [item.short_before_minor, item.short_minor])).toEqual([[2_000_000, 2_500_000], [0, 500_000], [0, 0], [0, 0]]);
  });
});
