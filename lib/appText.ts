import { ApiError, type FinanceSummary } from "./api";
import type { Locale } from "./i18n";
import { formatMinorAsTenge, isTooLarge, MAX_AMOUNT_MINOR } from "./money";

type Pair = readonly [en: string, ru: string];

const pick = (pair: Pair, locale: Locale) => (locale === "ru" ? pair[1] : pair[0]);

/** Why early access is not possible, from server reason codes. */
const REASONS: Record<string, Pair> = {
  EWA_NOT_ELIGIBLE: ["Early access is not available for you yet.", "Досрочный доступ вам пока недоступен."],
  WITHDRAWAL_NOT_ALLOWED: ["A request is not possible at the moment.", "Сейчас отправить запрос нельзя."],
  AMOUNT_BELOW_MINIMUM: ["The amount is below your employer's minimum.", "Сумма меньше минимума, заданного работодателем."],
  AMOUNT_EXCEEDS_MAX_REQUESTABLE: ["The amount is above what you can request now.", "Сумма больше доступной для запроса."],
  WITHDRAWAL_LIMIT_REACHED: ["You have used all requests for this pay period.", "Лимит запросов за этот период исчерпан."],
  MAX_WITHDRAWALS_EXCEEDED: ["You have used all requests for this pay period.", "Лимит запросов за этот период исчерпан."],
  NO_EMPLOYMENT: ["No active employer is linked to your account.", "К аккаунту не привязан действующий работодатель."],
  EMPLOYMENT_INACTIVE: ["Your employment is not active yet.", "Трудовые отношения ещё не активны."],
  EMPLOYMENT_NOT_STARTED: ["Your employment has not started yet.", "Ваша работа ещё не началась."],
  EMPLOYMENT_ENDED: ["Your employment has ended.", "Трудовые отношения завершены."],
  NOT_YET_EWA_ELIGIBLE: ["Your early-access start date has not come yet.", "Дата начала досрочного доступа ещё не наступила."],
  EWA_ELIGIBILITY_ENDED: ["Your early-access period has ended.", "Период досрочного доступа завершён."],
  NO_ACTIVE_SALARY_PROFILE: ["Your employer has not added your salary yet.", "Работодатель ещё не указал вашу зарплату."],
  SALARY_NOT_EFFECTIVE: ["Your salary is not effective yet.", "Ваша зарплата ещё не вступила в силу."],
  INVALID_SALARY: ["Your salary record needs to be corrected by your employer.", "Работодателю нужно исправить данные о зарплате."],
  NO_EWA_POLICY: ["Your employer has not set up early access.", "Работодатель не настроил досрочный доступ."],
  EWA_DISABLED: ["Your employer has turned early access off.", "Работодатель отключил досрочный доступ."],
  MINIMUM_TENURE_NOT_MET: ["You have not worked long enough yet under your employer's policy.", "По правилам работодателя вы пока недостаточно долго работаете."],
};

export function reasonText(code: string, locale: Locale): string {
  return pick(REASONS[code] ?? ["Early access is limited at the moment.", "Досрочный доступ сейчас ограничен."], locale);
}

const REQUEST_STATUS: Record<string, Pair> = {
  pending: ["Waiting for employer", "Ждёт решения"],
  approved: ["Approved, not paid yet", "Одобрен, ещё не выплачен"],
  paid: ["Marked as paid", "Отмечен как выплаченный"],
  completed: ["Marked as paid", "Отмечен как выплаченный"],
  rejected: ["Rejected", "Отклонён"],
  cancelled: ["Cancelled", "Отменён"],
};

export function requestStatusText(status: string, locale: Locale): string {
  return pick(REQUEST_STATUS[status] ?? [status, status], locale);
}

const EMPLOYMENT_STATUS: Record<string, Pair> = {
  active: ["Active", "Активен"],
  invited: ["Invited, waiting for reply", "Приглашён, ждём ответа"],
  inactive: ["Inactive", "Не активен"],
};

export function employmentStatusText(status: string, locale: Locale): string {
  return pick(EMPLOYMENT_STATUS[status] ?? [status, status], locale);
}

const SERVER_ERRORS: Record<string, string> = {
  "Email already registered": "Этот email уже зарегистрирован",
  "Invalid credentials": "Неверный email или пароль",
  "Inactive account": "Аккаунт отключён",
  "A budget for this category already exists": "Бюджет для этой категории уже есть",
  "This payment is already recorded": "Этот платёж уже отмечен",
  "No ARQAU account found for this email": "Аккаунт ARQAU с таким email не найден",
  "This ARQAU account is already linked to an employer": "Этот аккаунт уже привязан к работодателю",
  "This person is already linked to another employer": "Этот человек уже привязан к другому работодателю",
  "You are already linked to another employer": "Вы уже привязаны к другому работодателю",
  "This invitation was already answered": "На это приглашение уже ответили",
  "You cannot approve or pay your own request. Another administrator must do it.":
    "Нельзя одобрить или выплатить собственный запрос. Это должен сделать другой администратор.",
  "Only pending requests can be approved": "Одобрить можно только запрос, ожидающий решения",
  "Only pending requests can be rejected": "Отклонить можно только запрос, ожидающий решения",
  "Only pending requests can be cancelled": "Отменить можно только запрос, ожидающий решения",
  "Not eligible for earned wage access": "Досрочный доступ сейчас недоступен",
};

/** One readable sentence for any failed call, in the user's language. */
export function errorText(error: unknown, locale: Locale): string {
  if (!(error instanceof ApiError)) {
    return pick(["Could not reach the server. Check your connection and try again.", "Нет связи с сервером. Проверьте интернет и повторите."], locale);
  }
  if (error.status === 429) {
    return pick(["Too many attempts. Wait a minute and try again.", "Слишком много попыток. Подождите минуту и повторите."], locale);
  }
  if (error.status === 403) {
    return pick(["You do not have permission to do this.", "У вас нет прав на это действие."], locale);
  }
  if (error.status >= 500) {
    return pick(["The server is not responding right now. Try again in a moment.", "Сервер сейчас не отвечает. Повторите чуть позже."], locale);
  }
  if (locale === "ru") {
    return SERVER_ERRORS[error.message] ?? `Не удалось выполнить действие: ${error.message}`;
  }
  return error.message;
}

/** Why an amount typed by a person was not accepted. */
export function amountError(input: string, locale: Locale): string {
  if (isTooLarge(input)) {
    const most = formatMinorAsTenge(Math.floor(MAX_AMOUNT_MINOR / 100) * 100, locale);
    return pick([`The largest amount ARQAU accepts is ${most}.`, `Наибольшая сумма, которую принимает ARQAU: ${most}.`], locale);
  }
  return pick(["Enter an amount greater than zero, for example 25 000.", "Введите сумму больше нуля, например 25 000."], locale);
}

/** Dates arrive as naive UTC ("2026-02-01T00:00:00") or plain days. */
export function formatDay(value: string | null | undefined, locale: Locale): string {
  if (!value) return "—";
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return "—";
  return new Date(year, month - 1, day).toLocaleDateString(locale === "ru" ? "ru-RU" : "en-GB", {
    day: "numeric", month: "short", year: "numeric",
  });
}

/** Local calendar day as YYYY-MM-DD, for date inputs. */
export function todayInput(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/** Names what "safe to spend" keeps aside, so the figure is never shown without its meaning. */
export function keptAsideText(
  summary: Pick<FinanceSummary, "bills_unpaid_minor" | "budgets_set_aside_minor" | "goals_set_aside_minor" | "reserve_minor">,
  tx: (en: string, ru: string) => string,
  fmt: (minor: number) => string,
): string {
  const kept: [number, string][] = [
    [summary.bills_unpaid_minor, tx("bills", "счета")],
    [summary.budgets_set_aside_minor, tx("budgets", "бюджеты")],
    [summary.goals_set_aside_minor, tx("goals", "цели")],
    [summary.reserve_minor ?? 0, tx("reserve", "резерв")],
  ];
  const used = kept.filter(([minor]) => minor > 0);
  if (!used.length) return tx("Bills, budgets and a reserve are not set", "Счета, бюджеты и резерв не указаны");
  return `${tx("Kept aside", "Отложено")}: ${used.map(([minor, name]) => `${name} ${fmt(minor)}`).join(", ")}`;
}
