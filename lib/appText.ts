import { ApiError, DEMO_REFUSAL, type CompanyActivity, type CompanyInvitation, type CompanyRole, type InvitationStatus, type PayTerms } from "./api";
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

/** "420,000 ₸", or "2,500 ₸ per hour". */
export function payText(pay: PayTerms, locale: Locale): string {
  if (pay.pay_type === "hourly" && pay.hourly_rate_minor) {
    return `${formatMinorAsTenge(pay.hourly_rate_minor, locale)} ${pick(["per hour", "в час"], locale)}`;
  }
  return pay.monthly_salary_amount_minor ? formatMinorAsTenge(pay.monthly_salary_amount_minor, locale) : "—";
}

export const payLabel = (pay: PayTerms, locale: Locale) =>
  pick(pay.pay_type === "hourly" ? ["Hourly rate", "Ставка за час"] : ["Monthly salary", "Зарплата в месяц"], locale);

/** 450 minutes: "7.5 h". */
export function hoursText(minutes: number, locale: Locale): string {
  const hours = (minutes / 60).toLocaleString(locale === "ru" ? "ru-RU" : "en-GB", { maximumFractionDigits: 2 });
  return `${hours} ${pick(["h", "ч"], locale)}`;
}

/** Hours typed by a person ("12", "7.5", "7,5", "7:30") as minutes. Null if this is not part of one day. */
export function parseHours(input: string): number | null {
  const text = input.trim().replace(",", ".");
  const clock = /^(\d{1,2}):([0-5]\d)$/.exec(text);
  const minutes = clock ? Number(clock[1]) * 60 + Number(clock[2]) : /^\d{1,2}(\.\d{1,2})?$/.test(text) ? Math.round(Number(text) * 60) : 0;
  return minutes > 0 && minutes <= 24 * 60 ? minutes : null;
}

const SHIFT_STATUS: Record<string, Pair> = {
  waiting: ["Waiting for approval", "Ждёт подтверждения"],
  approved: ["Approved", "Подтверждена"],
  rejected: ["Rejected", "Отклонена"],
};

export const shiftStatusText = (status: string, locale: Locale) => pick(SHIFT_STATUS[status] ?? [status, status], locale);

/** "Sat, 5 Dec": shifts are remembered by the day of the week. */
export function formatShiftDay(value: string, locale: Locale): string {
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(locale === "ru" ? "ru-RU" : "en-GB", { weekday: "short", day: "numeric", month: "short" });
}

const EMPLOYMENT_STATUS: Record<string, Pair> = {
  active: ["Active", "Активен"],
  invited: ["Invited, waiting for reply", "Приглашён, ждём ответа"],
  inactive: ["Inactive", "Не активен"],
  ended: ["Employment ended", "Больше не работает"],
};

export function employmentStatusText(status: string, locale: Locale): string {
  return pick(EMPLOYMENT_STATUS[status] ?? [status, status], locale);
}

const roleName = (role: CompanyRole, locale: Locale) =>
  pick(role === "owner" ? ["Owner", "Владелец"] : ["Manager", "Менеджер"], locale);

/** "Owner", "Manager, whole company" or "Manager, Sales". */
export function roleText(role: CompanyRole, department: string | null | undefined, locale: Locale): string {
  if (role === "owner") return roleName(role, locale);
  return `${roleName(role, locale)}, ${department || pick(["whole company", "вся компания"], locale)}`;
}

const INVITATION_STATUS: Record<InvitationStatus, Pair> = {
  pending: ["Waiting for reply", "Ждём ответа"],
  expired: ["Expired", "Срок истёк"],
  accepted: ["Accepted", "Принято"],
  declined: ["Declined", "Отклонено"],
  withdrawn: ["Withdrawn", "Отозвано"],
  replaced: ["Replaced by a newer one", "Заменено новым"],
};

export const invitationStatusText = (status: InvitationStatus, locale: Locale) => pick(INVITATION_STATUS[status], locale);

const EMAIL_STATUS: Record<CompanyInvitation["email_status"], Pair> = {
  queued: ["Email is on its way", "Письмо отправляется"],
  sent: ["Email sent", "Письмо отправлено"],
  failed: ["Email was not delivered. Check the address and send it again", "Письмо не доставлено. Проверьте адрес и отправьте ещё раз"],
  not_sent: ["Email was not sent: sending is not set up on this server", "Письмо не отправлено: на этом сервере отправка не настроена"],
};

export const emailStatusText = (status: CompanyInvitation["email_status"], locale: Locale) => pick(EMAIL_STATUS[status], locale);

const ACTIVITY: Record<string, Pair> = {
  EMPLOYER_CREATED: ["Company created", "Компания создана"],
  EMPLOYER_UPDATED: ["Company details changed", "Изменены данные компании"],
  EMPLOYMENT_CREATED: ["Employee invited", "Приглашён сотрудник"],
  EMPLOYMENT_UPDATED: ["Employee details changed", "Изменены данные сотрудника"],
  EMPLOYMENT_ACCEPTED: ["Invitation accepted", "Приглашение принято"],
  EMPLOYMENT_DECLINED: ["Invitation declined", "Приглашение отклонено"],
  INVITATION_CREATED: ["Employee invited", "Приглашён сотрудник"],
  INVITATION_DECLINED: ["Invitation declined", "Приглашение отклонено"],
  INVITATION_WITHDRAWN: ["Invitation withdrawn", "Приглашение отозвано"],
  EMPLOYMENT_ENDED: ["Employment ended", "Работа завершена"],
  SALARY_PROFILE_CREATED: ["Salary set", "Указана зарплата"],
  SALARY_PROFILE_UPDATED: ["Salary changed", "Изменена зарплата"],
  SHIFT_RECORDED: ["Shift added", "Добавлена смена"],
  SHIFT_APPROVED: ["Shift approved", "Смена подтверждена"],
  SHIFT_REJECTED: ["Shift rejected", "Смена отклонена"],
  EWA_POLICY_CREATED: ["Early-access rules set", "Заданы правила досрочного доступа"],
  EWA_POLICY_UPDATED: ["Early-access rules changed", "Изменены правила досрочного доступа"],
  DEPARTMENT_CREATED: ["Department added", "Добавлен отдел"],
  DEPARTMENT_RENAMED: ["Department renamed", "Отдел переименован"],
  DEPARTMENT_ARCHIVED: ["Department removed", "Отдел убран"],
  EMPLOYER_ADMIN_ASSIGNED: ["Company access given", "Выдан доступ к компании"],
  EMPLOYER_ADMIN_CHANGED: ["Company access changed", "Изменён доступ к компании"],
  EMPLOYER_ADMIN_REMOVED: ["Company access removed", "Доступ к компании закрыт"],
  USER_REQUESTED_WITHDRAWAL: ["Early payment requested", "Запрошена досрочная выплата"],
  WITHDRAWAL_APPROVED: ["Request approved", "Запрос одобрен"],
  WITHDRAWAL_REJECTED: ["Request rejected", "Запрос отклонён"],
  WITHDRAWAL_CANCELLED: ["Request cancelled", "Запрос отменён"],
  WITHDRAWAL_PAID: ["Request marked as paid", "Запрос отмечен как выплаченный"],
};

export function activityText(action: string, locale: Locale): string {
  return pick(ACTIVITY[action] ?? [action, action], locale);
}

/** Who it concerned and what changed, for one line of the company log. */
export function activityDetail({ subject_name, details }: CompanyActivity, locale: Locale): string {
  const word = (key: string) => (typeof details[key] === "string" ? (details[key] as string) : "");
  const money = (key: string) => (typeof details[key] === "number"
    ? `${formatMinorAsTenge(details[key] as number, locale)}${details[key.replace("_minor", "_per_hour")] ? ` ${pick(["per hour", "в час"], locale)}` : ""}` : "");
  const change = (from: string, to: string) => (from && to ? `${from} → ${to}` : to);
  const role = word("role") as CompanyRole | "";
  const before = word("previous_role") as CompanyRole | "";
  return [
    subject_name,
    money("amount_minor"),
    change(money("before_minor"), money("after_minor")),
    word("date") && formatShiftDay(word("date"), locale),
    typeof details.minutes === "number" && hoursText(details.minutes, locale),
    change(word("previous_name"), word("name")),
    role && change(before && before !== role ? roleName(before, locale) : "", roleText(role, word("department"), locale)),
    !role && word("department"),
    word("last_day") && `${pick(["last day", "последний день"], locale)} ${formatDay(word("last_day"), locale)}`,
    word("reason") === "employment_ended" && pick(["employment ended", "работа завершена"], locale),
  ].filter(Boolean).join(" · ");
}

const SERVER_ERRORS: Record<string, string> = {
  "Could not create an account with this email": "Не удалось создать аккаунт с этим email",
  "Invalid credentials": "Неверный email или пароль",
  "Inactive account": "Аккаунт отключён",
  "A budget for this category already exists": "Бюджет для этой категории уже есть",
  "This payment is already recorded": "Этот платёж уже отмечен",
  "No columns with a date and an amount were found. Save the statement as CSV and try again.": "Не нашлось столбцов с датой и суммой. Сохраните выписку в формате CSV и повторите.",
  "The statement is too long. Choose a shorter period, for example eight months.": "Выписка слишком длинная. Выберите период короче, например восемь месяцев.",
  "The file does not show which amounts are income and which are expenses.": "По файлу не понять, где доходы, а где расходы.",
  "No complete records were found in the file.": "В файле не нашлось ни одной полной записи.",
  "No ARQAU account found for this email": "Аккаунт ARQAU с таким email не найден",
  "This ARQAU account is already linked to an employer": "Этот аккаунт уже привязан к работодателю",
  "This person is already linked to another employer": "Этот человек уже привязан к другому работодателю",
  "You are already linked to another employer": "Вы уже привязаны к другому работодателю",
  "This invitation was already answered": "На это приглашение уже ответили",
  "You cannot handle your own request. Another administrator must do it.":
    "Нельзя рассматривать собственный запрос. Это должен сделать другой администратор.",
  "You cannot set your own salary. Another company owner must do it.":
    "Нельзя менять собственную зарплату. Это должен сделать другой владелец компании.",
  "A company needs at least one owner": "В компании должен остаться хотя бы один владелец",
  "A department with this name already exists": "Отдел с таким названием уже есть",
  "Move the employees and managers of this department first, and withdraw its invitations":
    "Сначала переведите сотрудников и менеджеров этого отдела и отзовите приглашения в него",
  "This invitation has expired": "Срок приглашения истёк",
  "The company withdrew this invitation": "Компания отозвала это приглашение",
  "The company sent a newer invitation": "Компания отправила более новое приглашение",
  "You already work at this company": "Вы уже работаете в этой компании",
  "Add yourself as an employee instead of sending an invitation": "Добавьте себя как сотрудника, приглашение не нужно",
  "Invitation not found": "Приглашение не найдено",
  "Too many invitations. Try again later.":
    "Слишком много приглашений. На один адрес можно отправить 5 писем в день, всего до 60 в час.",
  "Please try again": "Повторите ещё раз",
  "Only an active employee can get access": "Доступ можно дать только работающему сотруднику",
  "This person already has access": "У этого человека уже есть доступ",
  "This employment has ended": "Этот человек больше не работает в компании",
  "The last working day cannot be in the future": "Последний рабочий день не может быть в будущем",
  "The last working day cannot be before the first": "Последний рабочий день не может быть раньше первого",
  "Withdraw the invitation instead": "Сотрудник ещё не принял приглашение. Отзовите его",
  "Employment not found": "Сотрудник не найден или больше не относится к вашему отделу",
  "Request not found": "Запрос не найден или больше не относится к вашему отделу",
  "Only pending requests can be approved": "Одобрить можно только запрос, ожидающий решения",
  "Only pending requests can be rejected": "Отклонить можно только запрос, ожидающий решения",
  "Only pending requests can be cancelled": "Отменить можно только запрос, ожидающий решения",
  "Shifts are only for people paid by the hour": "Смены записывают только тем, у кого почасовая оплата",
  "A shift cannot be in the future": "Смена не может быть в будущем",
  "Only shifts of the current month can be added": "Добавить можно только смену текущего месяца",
  "The shift is before the first working day": "Смена раньше первого рабочего дня",
  "More than 24 hours are recorded for this day": "За этот день получается больше 24 часов",
  "This shift was already decided": "По этой смене уже принято решение",
  "You cannot decide on your own shift. Another administrator must do it.":
    "Нельзя подтверждать собственную смену. Это должен сделать другой администратор.",
  "Shift not found": "Смена не найдена",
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
  if (error.message === DEMO_REFUSAL) {
    return pick(["This is switched off in the demo.", "В демо это отключено."], locale);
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

/** Why the demo did not open. */
export function demoError(error: unknown, locale: Locale): string {
  if (!(error instanceof ApiError)) return errorText(error, locale);
  if (error.status === 429) {
    const minutes = Math.ceil((error.retryAfter ?? 0) / 60) || 60;
    return pick([`The demo was opened too often. Try again in ${minutes} min.`, `Демо открывали слишком часто. Повторите через ${minutes} мин.`], locale);
  }
  if (error.status === 404) return pick(["The demo is switched off.", "Демо отключено."], locale);
  if (error.message.startsWith("The demo is busy")) return pick(["Too many demos are open right now. Try again later.", "Сейчас открыто слишком много демо. Повторите позже."], locale);
  if (error.status === 500 || error.status === 502) return pick(["The demo did not open because of an error on our side. Try again later.", "Демо не открылось из-за ошибки на нашей стороне. Повторите позже."], locale);
  if (error.status === 503) return pick(["The demo server is not available right now. Try again in a minute.", "Сервер демо сейчас недоступен. Повторите через минуту."], locale);
  if (error.status >= 500) return pick(["The server did not answer in time. It may still be waking up: try again.", "Сервер не успел ответить. Возможно, он ещё просыпается: повторите."], locale);
  return errorText(error, locale);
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

/** The day a UTC moment falls on in Kazakhstan, as emails say it. */
export function formatDeadline(moment: string, locale: Locale): string {
  return formatDay(new Date(Date.parse(`${moment.slice(0, 19)}Z`) + 5 * 3_600_000).toISOString(), locale);
}

/** Local calendar day as YYYY-MM-DD, for date inputs. */
export function todayInput(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/** Today in Kazakhstan as YYYY-MM-DD: the day the server counts by. */
export function todayInKazakhstan(): string {
  return new Date(Date.now() + 5 * 3_600_000).toISOString().slice(0, 10);
}
