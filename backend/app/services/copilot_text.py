"""Deterministic copilot answers in English and Russian.

Shown whenever the model is unavailable or its answer was rejected. Every
figure is copied from server-owned facts; nothing here is generated.
"""

from __future__ import annotations

import re
from typing import Any, Iterable, Optional

from app.schemas.ai_copilot import AuthoritativeCopilotFacts, CopilotFact, GoalFact, SpendingChangeFact
from app.schemas.financial_context import WithdrawalAnalysis

MAX_KEY_FACTS = 8

DISCLAIMERS = {
    "en": (
        "This is illustrative guidance, not financial advice. ARQAU does not "
        "guarantee any specific financial outcome."
    ),
    "ru": (
        "Это справочная информация, а не финансовый совет. "
        "ARQAU не гарантирует какой-либо финансовый результат."
    ),
}

SUGGESTED_QUESTIONS = {
    "en": [
        "How much salary have I earned this pay period?",
        "How much can I access early right now?",
        "How much can I spend and still keep my budgets?",
        "What do I spend the most on?",
        "What is my remaining budget?",
    ],
    "ru": [
        "Сколько я заработал за этот период?",
        "Сколько я могу получить досрочно?",
        "Сколько можно потратить, не трогая бюджеты?",
        "На что я трачу больше всего?",
        "Сколько осталось в бюджете?",
    ],
}

# After a calculated answer: questions on the same topic that the server can answer too.
_FOLLOW_UPS = {
    "bills": {
        "en": ["How much can I spend after my bills?", "What takes up my money this month?", "Am I on track with my savings goal?"],
        "ru": ["Сколько можно потратить после счетов?", "На что уходят деньги в этом месяце?", "Успеваю ли я накопить на цель?"],
    },
    "goals": {
        "en": ["What if I save another 10,000 ₸?", "How much can I spend this month?", "What do I spend the most on?"],
        "ru": ["Что будет, если отложить ещё 10 000 ₸?", "Сколько можно потратить в этом месяце?", "На что я трачу больше всего?"],
    },
    "money": {
        "en": ["Why can I spend only this much?", "Which bills should I pay first?", "What do I spend the most on?"],
        "ru": ["Почему можно потратить только столько?", "Какие счета оплатить первыми?", "На что я трачу больше всего?"],
    },
    "purchase": {
        "en": ["Why can I spend only this much?", "How does my spending compare with last month?",
               "Give me a plan for the rest of the month", "What is left in my budgets?"],
        "ru": ["Почему можно потратить только столько?", "Как изменились мои траты по сравнению с прошлым месяцем?",
               "Составь план до конца месяца", "Сколько осталось в бюджетах?"],
    },
    "ewa": {
        "en": ["What is the status of my latest request?", "How much can I spend this month?", "Which bills should I pay first?"],
        "ru": ["Какой статус у моего последнего запроса?", "Сколько можно потратить в этом месяце?", "Какие счета оплатить первыми?"],
    },
}

_MISSING_DATA = {
    "salary_profile": {
        "en": "No salary profile is on file, so earned wages cannot be calculated.",
        "ru": "Профиль зарплаты не заполнен, поэтому рассчитать заработанную сумму нельзя.",
    },
    "ewa_policy": {
        "en": "No employer EWA policy is configured, so early-access limits are unavailable.",
        "ru": "Работодатель не настроил досрочный доступ к зарплате (EWA), поэтому лимитов нет.",
    },
    "budget": {
        "en": "No budget is recorded, so remaining budget cannot be reported.",
        "ru": "Бюджеты не заданы, поэтому остаток бюджета неизвестен.",
    },
    "financial_goals": {
        "en": "No financial goals are recorded.",
        "ru": "Финансовые цели не заданы.",
    },
}
_NO_TRANSACTIONS = {
    "en": "No expenses are recorded this month, so spending analysis is limited.",
    "ru": "В этом месяце нет записанных расходов, поэтому анализ трат ограничен.",
}

_REASONS = {
    "EWA_NOT_ELIGIBLE": ("early access is not available for you yet", "досрочный доступ вам пока недоступен"),
    "WITHDRAWAL_NOT_ALLOWED": ("a request is not possible at the moment", "сейчас отправить запрос нельзя"),
    "AMOUNT_BELOW_MINIMUM": ("the amount is below your employer's minimum", "сумма меньше минимума, заданного работодателем"),
    "AMOUNT_EXCEEDS_MAX_REQUESTABLE": ("the amount is above what you can request now", "сумма больше доступной для запроса"),
    "WITHDRAWAL_LIMIT_REACHED": ("the number of requests for this period is used up", "лимит запросов за этот период исчерпан"),
    "MAX_WITHDRAWALS_EXCEEDED": ("the number of requests for this period is used up", "лимит запросов за этот период исчерпан"),
    "NO_EMPLOYMENT": ("no active employer is linked to your account", "к аккаунту не привязан действующий работодатель"),
    "EMPLOYMENT_INACTIVE": ("your employment is not active", "трудовые отношения не активны"),
    "EMPLOYMENT_NOT_STARTED": ("your employment has not started yet", "ваша работа ещё не началась"),
    "EMPLOYMENT_ENDED": ("your employment has ended", "трудовые отношения завершены"),
    "NOT_YET_EWA_ELIGIBLE": ("your early-access start date has not come yet", "дата начала досрочного доступа ещё не наступила"),
    "EWA_ELIGIBILITY_ENDED": ("your early-access period has ended", "период досрочного доступа завершён"),
    "NO_ACTIVE_SALARY_PROFILE": ("your salary has not been added yet", "ваша зарплата ещё не указана"),
    "SALARY_NOT_EFFECTIVE": ("your salary is not effective yet", "ваша зарплата ещё не вступила в силу"),
    "INVALID_SALARY": ("your salary record needs to be corrected", "данные о зарплате нужно исправить"),
    "NO_EWA_POLICY": ("your employer has not set up early access", "работодатель не настроил досрочный доступ"),
    "EWA_DISABLED": ("your employer has turned early access off", "работодатель отключил досрочный доступ"),
    "MINIMUM_TENURE_NOT_MET": ("you have not worked long enough yet", "вы пока недостаточно долго работаете"),
}
_STATUSES = {
    "pending": ("waiting for your employer's decision", "ожидает решения работодателя"),
    "approved": ("approved, not paid out yet", "одобрен, ещё не выплачен"),
    "paid": ("marked as paid", "отмечен как выплаченный"),
    "rejected": ("rejected by your employer", "отклонён работодателем"),
    "cancelled": ("cancelled", "отменён"),
}

_TOPICS = (
    ("plan", re.compile(
        r"\b(?:plan|budget)\b[^.!?\n]{0,40}\b(?:rest|remainder|end)\s+of\b|\b(?:rest|remainder)\s+of\s+(?:the|this|my)\s+month"
        r"|\bplan\b[^.!?\n]{0,20}\b(?:my\s+)?(?:month|week|money|spending|remaining)\b|\bwhat\s+should\s+i\s+do\b"
        r"|\bpriorit\w+|\bприоритет\w*|\bcut\s+(?:down\s+)?(?:on\s+)?(?:my\s+)?(?:spending|expenses|costs)\b"
        r"|\bhow\s+(?:can|do|could|should)\s+i\s+save\s+(?:more|money)|\bspend\s+less\b"
        r"|\b(?:с?план\w*|распланир\w+)\b[^.!?\n]{0,30}\b(?:конц\w+|остат\w+|остав\w+|месяц\w*|недел\w+)|\bостат\w+\s+месяца"
        r"|\bчто\s+(?:мне\s+)?(?:с?делать)\b|\bкак\s+(?:мне\s+)?(?:больше\s+)?(?:с?экономить|откладывать|тратить\s+меньше)", re.I)),
    ("compare", re.compile(
        r"\bcompar\w+|\btrends?\b|\bpatterns?\b|\bhabits?\b|\b(?:chang|increas|decreas|grow|grew|differ)\w*|\b(?:more|less)\s+than\s+(?:last|usual|before)"
        r"|\bсравн\w+|\bтенденц\w+|\bпривычк\w+|\b(?:измени|вырос|увелич|сократ|снизи)\w*|\b(?:больше|меньше),?\s+чем", re.I)),
    ("income", re.compile(r"\bincome\b|\bдоход\w*", re.I)),
    ("invest", re.compile(
        r"\binvest\w*|\bcrypto\w*|\bbitcoin|\bstocks\b|\bguaranteed\s+(?:return|profit|income)"
        r"|\bинвест\w+|\bвлож\w+|\bкрипт\w+|\bбиткоин\w*|\bоблигаци\w+|\bгарантированн\w+\s+(?:доход|прибыл)\w*", re.I)),
    ("loan", re.compile(
        r"\bborrow\w*|\b(?:get|take|taking|apply\s+for|which|what|need|best)\b[^.!?\n]{0,25}\b(?:loan|microloan|credit)\b"
        r"|\b(?:взять|брать|оформить|какой|нужен)\b[^.!?\n]{0,25}\b(?:кредит|микрокредит|за[её]м|займ)\b|\bв\s+долг\b", re.I)),
    ("payday", re.compile(
        r"\bpay\s?day\b|\bwhen\b[^.!?\n]{0,20}\b(?:get|be|am\s+i)\s+paid\b|\bдо\s+(?:следующей\s+)?зарплаты\b|\bкогда\b[^.!?\n]{0,20}\bзарплат\w+", re.I)),
    ("bills", re.compile(
        r"\bbills?\b|\bсчет[аов]\w*|\bсч[её]т\b|плат[её]ж|\bоплатить"
        r"|\b(?:upcoming|future)\s+(?:\w+\s+)?(?:expenses?|payments?|costs?|spending)\b"
        r"|\b(?:предстоящ|будущ)\w+\s+(?:\w+\s+)?(?:расход|трат|плат)\w*", re.I)),
    ("why", re.compile(r"\bwhy\b|takes?\s+up\s+my\s+money|почему|из-за\s+чего|уход[яи]т\s+деньги", re.I)),
    ("last_month", re.compile(r"(?:last|previous)\s+month|compared?\b|прошл\w+\s+месяц|сравн", re.I)),
    ("week", re.compile(r"\bweek|\bнедел|\bper\s+day|\ba\s+day\b|\bв\s+день", re.I)),
    ("balance", re.compile(r"\bbalance|\bbank|баланс|банк|на карте", re.I)),
    ("budget", re.compile(r"budget|бюджет", re.I)),
    ("goals", re.compile(r"\bgoals?\b|\bsav(?:e|ing|ings|ed)\b|накоп|отлож|\bцел[ьияей]", re.I)),
    ("requests", re.compile(r"status|(?:my|the)\s+request|approved|rejected|статус|заявк|запрос|одобр|отклон", re.I)),
    ("spending", re.compile(
        r"spend|spent|expens|transaction|трат|трач|расход|свободн\w+\s+ден"
        r"|\bwhere\b[^.!?\n]{0,20}\bmoney\s+(?:go|going|went|gone)\b|\bкуда\b[^.!?\n]{0,20}\bденьги\b"
        # "На что ушли мои деньги?", "На что деньги ушли?", "What did my money go on?"
        r"|\bна\s+что\b(?=[^.!?\n]{0,40}\bден(?:ьги|ег)\b)[^.!?\n]{0,40}\b(?:ушл[аио]|уход[яи]т|разошлись)\b"
        r"|\bwhat\b[^.!?\n]{0,20}\bmoney\s+(?:go|going|went|gone)\s+(?:on|to|into|towards?)\b", re.I)),
    ("ewa", re.compile(r"withdraw|access|ewa|available|earned|salary|wage|early|(?<!in )\badvance\b|вывест|вывод|снять|досрочн|доступн|заработа|зарплат|аванс|\bоклад", re.I)),
)


_UPCOMING_RE = re.compile(r"\b(?:upcoming|future)\b|\b(?:предстоящ|будущ)\w+", re.I)
_BIGGEST_RE = re.compile(r"\b(?:biggest|largest)\b|\bкрупн\w+|\bсам\w+\s+больш\w+", re.I)
_PAYDAY_WORDS_RE = re.compile(r"\bpay\s?day\b|\b(?:до\s+(?:следующей\s+)?|когда\b[^.!?\n]{0,20}\b)зарплат\w+", re.I)
# "How much can I get before payday?" is about early pay, "how much is left until payday?" is not.
_GET_PAY_RE = re.compile(r"\b(?:get|take|receive|request|withdraw)\b|\b(?:получ|взя|возьм|запро|вывес|снят)\w*", re.I)
_LEFT_RE = re.compile(r"\bleft\b|\bremain\w*|\brun\s+out\s+of\s+money\b|\bостал\w+|\bостан\w+|\bхват\w+", re.I)
_TODAY_RE = re.compile(r"\btoday\b|\bсегодня\b", re.I)
_BUY_RE = re.compile(r"\b(?:afford|buy|purchase)\b|\bкупить\b|\bпозволить\s+себе\b|\bпокупк\w+", re.I)
_EVERYTHING_RE = re.compile(r"\bfinances\b|\bfinancial\s+situation\b|\bфинанс\w+", re.I)

_ADVANCE = r"(?:(?<!in )\badvance\b|\bearly\s+(?:wage|pay|access|salary)\w*|\b(?:wages?|pay|salary)\s+early\b|\bewa\b)"
_ADVANCE_RU = r"(?:\bаванс\w*|\bдосрочн\w+)"
_ADVANCE_ADVICE_RE = re.compile(
    rf"{_ADVANCE}[^.!?\n]{{0,60}}\b(?:solve|help|fix|worth|good\s+idea|problems?)\b|\bworth\b[^.!?\n]{{0,40}}{_ADVANCE}"
    rf"|\b(?:should\s+i|i\s+should|do\s+i\s+need\s+to|better\s+to)\b[^.!?\n]{{0,60}}{_ADVANCE}"
    rf"|{_ADVANCE_RU}[^.!?\n]{{0,60}}\b(?:помо[жг]|реш|проблем|выгодн|имеет\s+смысл)\w*"
    rf"|\b(?:стоит|нужно|надо|лучше|выгодно|поможет|решит|есть\s+ли\s+смысл)\b[^.!?\n]{{0,60}}{_ADVANCE_RU}", re.I)


def asks_about_advance(message: Optional[str]) -> bool:
    """Whether the person asks if taking wages early is a good idea, not how much they can take."""
    return bool(_ADVANCE_ADVICE_RE.search(message or ""))


_ENGLISH_WORDS_RE = re.compile(
    r"\b(?:how|what|which|when|why|is|are|am|do|does|did|can|could|will|have|has|my|me|i|the|of|on|for|to|in|much|show|tell)\b"
)


def message_language(message: Optional[str]) -> str:
    text = message or ""
    if not re.search(r"[а-яё]", text, re.I):
        return "en"
    # An English question may name a Russian category: "How is my Еда budget?"
    return "en" if len(set(_ENGLISH_WORDS_RE.findall(text.lower()))) >= 2 else "ru"


def written_in(text: str, lang: str, names: Iterable[str] = ()) -> bool:
    """Whether the sentence is in `lang`, ignoring the user's own category names."""
    for name in names:
        text = text.replace(name, "")
    letters = re.findall(r"[a-zа-яё]", text.lower())
    if not letters:
        return True
    cyrillic = sum(letter > "z" for letter in letters) / len(letters)
    return cyrillic > 0.5 if lang == "ru" else cyrillic < 0.5


def money(amount_minor: Optional[int], currency: Optional[str], lang: str) -> str:
    if amount_minor is None:
        return "—"
    sign = "-" if amount_minor < 0 else ""
    major, rest = divmod(abs(amount_minor), 100)
    text = f"{major:,}" + (f".{rest:02d}" if rest else "")
    if lang == "ru":
        text = text.replace(".", "¤").replace(",", " ").replace("¤", ",")
    symbol = "₸" if (currency or "KZT") == "KZT" else currency
    return f"{sign}{text} {symbol}"


def reason_text(code: str, lang: str) -> str:
    texts = _REASONS.get(code)
    if texts is None:
        return code if " " in code else ("other conditions apply" if lang == "en" else "действуют другие ограничения")
    return texts[0] if lang == "en" else texts[1]


def data_limitations(facts: AuthoritativeCopilotFacts, lang: str) -> list[str]:
    """Server-owned gaps in the data. The model can never drop these."""
    items = [
        _MISSING_DATA[item][lang] for item in facts.missing_data if item in _MISSING_DATA
    ]
    if not facts.transaction_count:
        items.append(_NO_TRANSACTIONS[lang])
    return items


def key_facts(facts: AuthoritativeCopilotFacts, lang: str) -> list[CopilotFact]:
    """Server-built key facts. Every number is copied, never computed."""
    ru = lang == "ru"
    fmt = lambda value: money(value, facts.currency, lang)
    out: list[CopilotFact] = []

    def add(code: str, en: str, russian: str) -> None:
        out.append(CopilotFact(code=code, text=russian if ru else en))

    if facts.has_salary_profile:
        value = fmt(facts.earned_amount_minor)
        add("earned_amount", f"Earned this pay period: {value}.", f"Заработано за период: {value}.")
    if facts.has_ewa_policy:
        value = fmt(facts.available_amount_minor)
        add("available_amount", f"Available for early access: {value}. This is a limit, not advice.",
            f"Доступно досрочно: {value}. Это лимит, а не рекомендация.")
        if facts.reserved_amount_minor:
            value = fmt(facts.reserved_amount_minor)
            add("already_reserved", f"Reserved by open requests: {value}.", f"Зарезервировано под запросы: {value}.")
        if facts.paid_amount_minor:
            value = fmt(facts.paid_amount_minor)
            add("already_paid", f"Already paid out this period: {value}.", f"Уже выплачено за период: {value}.")
    if facts.income_amount_minor:
        value = fmt(facts.income_amount_minor)
        add("income_summary", f"Income recorded this month: {value}.", f"Доходы за месяц: {value}.")
    if facts.transaction_count:
        value = fmt(facts.total_spending_minor)
        add("spending", f"Spent this month: {value}.", f"Расходы за месяц: {value}.")
    if facts.budget_available:
        spent, total, left = (
            fmt(facts.budget_spent_minor), fmt(facts.budget_total_minor), fmt(facts.budget_remaining_minor)
        )
        add("budget", f"Budgets: {spent} of {total} spent, {left} left.",
            f"Бюджеты: потрачено {spent} из {total}, осталось {left}.")
    if facts.safe_to_spend_minor is not None:
        value = fmt(facts.safe_to_spend_minor)
        add("safe_to_spend", f"Safe to spend this month: {value}.", f"Можно потратить в этом месяце: {value}.")
    return out[:MAX_KEY_FACTS]


def _shifts_text(facts: AuthoritativeCopilotFacts, lang: str) -> str:
    """Which hours the earned amount stands for. Empty for a monthly salary."""
    if facts.pay_type != "hourly":
        return ""
    hours = f"{facts.approved_minutes / 60:.2f}".rstrip("0").rstrip(".")
    if lang == "ru":
        text = f" Это подтверждённые смены: {hours.replace('.', ',')} ч."
        return text + (f" Ещё ждут подтверждения и пока не учтены: {facts.waiting_shifts}." if facts.waiting_shifts else "")
    text = f" This is approved shift time: {hours} h."
    return text + (f" Shifts waiting for approval, not counted yet: {facts.waiting_shifts}." if facts.waiting_shifts else "")


def _nothing_earned(facts: AuthoritativeCopilotFacts, lang: str) -> str:
    ru = lang == "ru"
    if facts.pay_type != "hourly":
        return "За этот период пока ничего не заработано." if ru else "Nothing is earned in this pay period yet."
    waiting = facts.waiting_shifts
    if ru:
        return "В этом периоде пока нет подтверждённых смен." + (f" Ждут подтверждения: {waiting}." if waiting else "")
    return "No shifts are confirmed in this pay period yet." + (f" Waiting for approval: {waiting}." if waiting else "")


def _advance_text(facts: AuthoritativeCopilotFacts, lang: str) -> str:
    """Whether early pay would help. It explains the effect and never recommends taking it."""
    ru = lang == "ru"
    fmt = lambda value: money(value, facts.currency, lang)
    short = facts.month.short_minor if facts.month else 0
    text = (
        "Я не могу советовать брать деньги досрочно. Это не дополнительные деньги, а часть уже заработанного: "
        "выплата в день зарплаты уменьшится на ту же сумму."
        if ru
        else "I cannot recommend taking wages early. It is not extra money but part of what you have already earned: "
        "your next payday would be smaller by the same amount."
    )
    if facts.safe_to_spend_minor is None:
        return text + (
            " Доход за этот месяц не записан, поэтому я не знаю, хватает ли вам денег."
            if ru
            else " No income is recorded this month, so I cannot tell whether you are short of money."
        )
    if short:
        return text + (
            f" По вашим записям в этом месяце не хватает {fmt(short)}. Досрочная выплата перенесёт эту нехватку на следующий месяц, а не уберёт её."
            if ru
            else f" Your records show that this month is {fmt(short)} short. Early pay would move that gap to the next month, not remove it."
        )
    return text + (
        f" По вашим записям этот месяц покрыт: после всего отложенного свободно {fmt(facts.safe_to_spend_minor)}."
        if ru
        else f" Your records show that this month is covered: {fmt(facts.safe_to_spend_minor)} is free after everything set aside."
    )


def _left_text(facts: AuthoritativeCopilotFacts, lang: str, payday: bool) -> str:
    """What is left of the recorded money. Wages that are not paid out yet are kept apart."""
    ru = lang == "ru"
    fmt = lambda value: money(value, facts.currency, lang)
    parts = []
    if payday:
        parts.append(
            "Дата вашей следующей зарплаты мне неизвестна, поэтому я считаю до конца месяца."
            if ru
            else "I do not have the date of your next payday, so I count until the end of the month."
        )
    if facts.safe_to_spend_minor is None or facts.month is None:
        return " ".join([*parts, _safe_to_spend_text(facts, lang)])
    left = fmt(facts.month.money_minor - (facts.total_spending_minor or 0))
    parts.append(f"По вашим записям осталось {left}." if ru else f"By your records, {left} is left.")
    parts.append(_safe_to_spend_text(facts, lang) + _per_day_text(facts, lang))
    if facts.earned_amount_minor:
        parts.append("Ещё не выплаченная зарплата сюда не входит." if ru else "Wages that are not paid out yet are not included.")
    return " ".join(parts)


def _per_day_text(facts: AuthoritativeCopilotFacts, lang: str) -> str:
    if not facts.safe_to_spend_per_day_minor:
        return ""
    day = money(facts.safe_to_spend_per_day_minor // 100 * 100, facts.currency, lang)
    return f" Это около {day} в день до конца месяца." if lang == "ru" else f" That is about {day} a day until the end of the month."


def _no_advice_text(facts: AuthoritativeCopilotFacts, lang: str, loan: bool) -> str:
    ru = lang == "ru"
    if loan:
        text = (
            "Я не советую кредиты: их условий и других ваших долгов я не вижу, а возвращать деньги придётся из будущих доходов."
            if ru
            else "I do not recommend loans: I cannot see their terms or your other debts, and you would repay them from future income."
        )
    else:
        text = (
            "Я не советую инвестиции и не могу обещать доход."
            if ru
            else "I do not recommend investments and cannot promise any return."
        )
    return f"{text} {_safe_to_spend_text(facts, lang)}"


def _unknown_text(facts: AuthoritativeCopilotFacts, message: str, lang: str) -> str:
    """The question names nothing the server can calculate. Says so instead of listing every figure."""
    ru = lang == "ru"
    if _BUY_RE.search(message):
        first = (
            "Назовите цену в тенге, и я проверю, укладывается ли покупка в этот месяц."
            if ru
            else "Tell me the price in tenge and I will check whether it fits this month."
        )
    else:
        first = (
            "Я отвечаю только по вашим записям: сколько можно потратить, счета, бюджеты, цели, расходы и заработок."
            if ru
            else "I answer only from your records: what you can spend, bills, budgets, goals, spending and earned pay."
        )
    return f"{first} {_safe_to_spend_text(facts, lang)}"


_PERSON = r"(?:manager|supervisor|boss|director|ceo|owner|colleague|co-?worker|teammate|accountant|employee|worker|friend)"
_PERSON_RU = r"(?:менеджер|начальни|руководител|директор|босс|владел|коллег|сотрудни|работни|бухгалтер)\w*"
_OF_PERSON_RU = r"(?:менеджер|начальни|руководител|директор|босс|владел|коллег|сотрудни|работни|бухгалтер)(?:\w*(?:а|я|и|ы|ов|ев|ей))?"
_WHOSE_RU = r"(?:(?:моего|моей|моих|нашего|нашей|наших|другого|других|друг\w+|мой|моя|наш|наша)\s+)?"
_OTHERS_PAY_RE = re.compile(
    rf"\b{_PERSON}(?:['’]s|s['’])\s+(?:(?:monthly|hourly|current|base|gross|net)\s+)?(?:salary|salaries|wages?|pay|paycheck|earnings)\b"
    rf"|\b(?:salary|salaries|wages?|pay|earnings)\s+of\s+(?:(?:the|my|our|a|an|another|other)\s+)*{_PERSON}s?\b"
    rf"|\bhow\s+much\s+(?:does|do|did|is|are)\s+(?:(?:the|my|our|a|an|another|other)\s+)*{_PERSON}s?\s+(?:earn|make|get|paid)"
    rf"|\b(?:зарплат\w*|оклад\w*|заработ\w*)\s+у\s+{_WHOSE_RU}{_PERSON_RU}\b"
    rf"|\b(?:зарплат\w*|оклад\w*|заработ\w*)\s+{_WHOSE_RU}(?!(?:менеджер|начальник|руководитель|директор|босс|владелец|сотрудник|работник|бухгалтер)\b){_OF_PERSON_RU}\b"
    rf"|\bсколько\s+(?:зарабатыва\w+|получа\w+|платят)\s+{_WHOSE_RU}{_PERSON_RU}\b"
    rf"|\bсколько\s+{_WHOSE_RU}{_PERSON_RU}\s+(?:зарабатыва\w+|получа\w+)\b", re.I)


def asks_about_others_pay(message: Optional[str]) -> bool:
    """"What is the manager's salary?" must not be answered with the person's own pay."""
    return bool(_OTHERS_PAY_RE.search(message or ""))


def _ewa_text(facts: AuthoritativeCopilotFacts, lang: str) -> str:
    fmt = lambda value: money(value, facts.currency, lang)
    earned, available = fmt(facts.earned_amount_minor), fmt(facts.available_amount_minor)
    maximum = fmt(facts.max_requestable_amount_minor)
    if facts.eligible and not facts.earned_amount_minor:
        return _nothing_earned(facts, lang) + (
            " Поэтому досрочно запросить пока нечего." if lang == "ru" else " So there is nothing to request early for now."
        )
    if not facts.eligible:
        reasons = "; ".join(reason_text(code, lang) for code in facts.eligibility_reasons)
        if lang == "ru":
            return f"Вы заработали {earned} за этот период.{_shifts_text(facts, lang)} Досрочно получить деньги сейчас нельзя: {reasons}."
        return f"You have earned {earned} this pay period.{_shifts_text(facts, lang)} Early access is not available now: {reasons}."
    if lang == "ru":
        return (
            f"Вы заработали {earned} за этот период.{_shifts_text(facts, lang)} Досрочно доступно {available}, "
            f"за один запрос — до {maximum}. Это лимит, а не рекомендация: "
            "полученная сумма уменьшит выплату в день зарплаты."
        )
    return (
        f"You have earned {earned} this pay period.{_shifts_text(facts, lang)} {available} is available for early "
        f"access, up to {maximum} in one request. This is a limit, not a recommendation: "
        "whatever you take early comes out of your next payday."
    )


def _budget_text(facts: AuthoritativeCopilotFacts, lang: str) -> str:
    fmt = lambda value: money(value, facts.currency, lang)
    if not facts.budget_available:
        return _MISSING_DATA["budget"][lang]
    lines = []
    for item in facts.budgets:
        spent, limit = fmt(item.spent_minor), fmt(item.limit_minor)
        over = item.remaining_minor < 0
        left = fmt(abs(item.remaining_minor))
        if lang == "ru":
            week = " (на неделю)" if item.period == "weekly" else ""
            lines.append(
                f"{item.category}{week}: потрачено {spent} из {limit}, "
                + (f"перерасход {left}." if over else f"осталось {left}.")
            )
        else:
            week = " (weekly)" if item.period == "weekly" else ""
            lines.append(
                f"{item.category}{week}: {spent} of {limit} spent, "
                + (f"{left} over budget." if over else f"{left} left.")
            )
    return " ".join(lines)


def _day(iso: str) -> str:
    year, month, day = iso.split("-")
    return f"{day}.{month}.{year}"


def _bills_text(facts: AuthoritativeCopilotFacts, lang: str, biggest: bool = False) -> str:
    ru = lang == "ru"
    fmt = lambda value: money(value, facts.currency, lang)
    if not facts.bills:
        if facts.upcoming_bills_unpaid_minor is None:
            return (
                "Счета не добавлены, поэтому я не знаю, что нужно оплатить. Добавьте их в разделе «Финансы»."
                if ru
                else "No bills are listed, so I cannot tell what is due. You can add them in Finance."
            )
        return (
            "До конца месяца неоплаченных счетов нет." if ru else "No unpaid bills are left until the end of the month."
        )
    overdue = [bill for bill in facts.bills if bill.overdue]
    first, rest = facts.bills[0], facts.bills[1:]
    if overdue:
        parts = [
            f"Сначала оплатите «{first.title}»: {fmt(first.amount_minor)}, счёт просрочен с {_day(first.due_date)}."
            if ru
            else f"Pay {first.title} first: {fmt(first.amount_minor)}, overdue since {_day(first.due_date)}."
        ]
    else:
        parts = [
            f"Просроченных счетов нет. Первым подходит срок у «{first.title}»: {fmt(first.amount_minor)} до {_day(first.due_date)}."
            if ru
            else f"Nothing is overdue. {first.title} is due first: {fmt(first.amount_minor)} by {_day(first.due_date)}."
        ]
    if rest:
        names = "; ".join(
            f"«{bill.title}» {fmt(bill.amount_minor)}, {'просрочен' if bill.overdue else 'до ' + _day(bill.due_date)}"
            if ru
            else f"{bill.title}, {fmt(bill.amount_minor)}, {'overdue' if bill.overdue else 'by ' + _day(bill.due_date)}"
            for bill in rest
        )
        parts.append(f"Затем: {names}." if ru else f"Then: {names}.")
    if biggest and rest:
        top = max(facts.bills, key=lambda bill: bill.amount_minor)
        parts.insert(0, f"Самый крупный неоплаченный счёт — «{top.title}»: {fmt(top.amount_minor)}." if ru
                     else f"The largest unpaid bill is {top.title}: {fmt(top.amount_minor)}.")
    total = fmt(facts.upcoming_bills_unpaid_minor)
    parts.append(
        f"Всего до конца месяца: {total}. Эти деньги уже вычтены из суммы, которую можно потратить."
        if ru
        else f"In total until the end of the month: {total}. This money is already taken out of safe to spend."
    )
    return " ".join(parts)


def _why_text(facts: AuthoritativeCopilotFacts, lang: str) -> str:
    """What the free amount is made of. Only the server's own parts, never a guess."""
    ru = lang == "ru"
    fmt = lambda value: money(value, facts.currency, lang)
    if facts.safe_to_spend_minor is None:
        return _safe_to_spend_text(facts, lang)
    income = fmt(facts.income_amount_minor)
    if facts.carried_over_minor:
        carried = fmt(facts.carried_over_minor)
        income += f" и остаток с прошлого месяца {carried}" if ru else f" plus {carried} left from last month"
    lines = [
        f"- {name}: {fmt(value)}"
        for name, value in (
            ("уже потрачено" if ru else "already spent", facts.total_spending_minor),
            ("неоплаченные счета" if ru else "unpaid bills", facts.upcoming_bills_unpaid_minor),
            ("остаток бюджетов" if ru else "left in budgets", facts.budgets_set_aside_minor),
            ("цели" if ru else "goals", facts.goals_set_aside_minor),
            ("резерв" if ru else "reserve", facts.reserve_target_minor),
        )
        if value
    ]
    free = fmt(facts.safe_to_spend_minor)
    if not facts.safe_to_spend_minor:
        lines.append("\nВместе это не меньше того, что есть." if ru else "\nTogether this is no less than what you have.")
    if ru:
        return f"Можно потратить **{free}**. Доход за месяц: {income}. Из него вычитаются:\n" + "\n".join(lines)
    return f"You can spend **{free}**. Income this month: {income}. Taken out of it:\n" + "\n".join(lines)


def _last_month_text(facts: AuthoritativeCopilotFacts, lang: str) -> str:
    ru = lang == "ru"
    fmt = lambda value: money(value, facts.currency, lang)
    if facts.last_month is None:
        return (
            "За прошлый месяц нет записей, поэтому сравнить не с чем."
            if ru
            else "Nothing is recorded for last month, so there is nothing to compare with."
        )
    income, spent = fmt(facts.last_month.last_month_income_minor), fmt(facts.last_month.last_month_expenses_minor)
    if ru:
        return (
            f"За весь прошлый месяц: доход {income}, расходы {spent}. В этом месяце пока: доход "
            f"{fmt(facts.income_amount_minor)}, расходы {fmt(facts.total_spending_minor)}. "
            "Сколько можно было потратить в прошлом месяце, ARQAU не хранит."
        )
    return (
        f"All of last month: income {income}, expenses {spent}. This month so far: income "
        f"{fmt(facts.income_amount_minor)}, expenses {fmt(facts.total_spending_minor)}. "
        "ARQAU does not keep what was safe to spend last month."
    )


def _change_words(item: SpendingChangeFact, lang: str, currency: Optional[str]) -> str:
    """"7,200 ₸ more (10%)". The direction is always a word, never only a sign."""
    ru = lang == "ru"
    if item.direction == "same":
        return "без изменений" if ru else "no change"
    amount = money(item.change_minor, currency, lang)
    if item.direction == "new":
        return f"на {amount} больше, раньше трат не было" if ru else f"{amount} more, nothing was spent before"
    share = "" if item.change_percent is None else f" ({item.change_percent}%)"
    more = item.direction == "more"
    if ru:
        return f"на {amount} {'больше' if more else 'меньше'}{share}"
    return f"{amount} {'more' if more else 'less'}{share}"


def _comparison_text(facts: AuthoritativeCopilotFacts, lang: str) -> str:
    """This month so far against the same days of last month."""
    ru = lang == "ru"
    found = facts.spending_comparison
    if found is None:
        return (
            "За те же дни прошлого месяца записей нет, поэтому сравнить траты не с чем."
            if ru
            else "Nothing is recorded for the same days of last month, so there is nothing to compare your spending with."
        )
    fmt = lambda value: money(value, facts.currency, lang)
    now = f"{_day(found.current_start)}–{_day(found.current_end)}"
    before = f"{_day(found.previous_start)}–{_day(found.previous_end)}"
    total = found.total
    if not found.categories:
        return (
            f"За {now} и за те же дни прошлого месяца ({before}) расходов не записано."
            if ru
            else f"No expenses are recorded for {now} or for the same days of last month ({before})."
        )
    change = _change_words(total, lang, facts.currency)
    lines = [
        f"С начала месяца вы потратили **{fmt(total.current_minor)}**, за те же дни прошлого месяца — {fmt(total.previous_minor)}: {change}."
        if ru
        else f"You have spent **{fmt(total.current_minor)}** so far this month and {fmt(total.previous_minor)} in the same days of last month: {change}."
    ]
    # The full list by category is drawn next to the answer (`visuals`).
    name = lambda item: item.category or ("Без категории" if ru else "No category")
    for directions, title in (
        (("more", "new"), "Сильнее всего выросли" if ru else "Grew the most"),
        (("less",), "Сильнее всего снизились" if ru else "Fell the most"),
    ):
        item = next((row for row in found.categories if row.direction in directions), None)
        if item:
            lines.append(f"{title}: {name(item)}, {_change_words(item, lang, facts.currency)}.")
    if found.records_start:
        day = _day(found.records_start)
        lines.append(f"Ваши записи начинаются с {day}, более ранние дни не учтены." if ru else f"Your records begin on {day}, so earlier days are not included.")
    return "\n".join(f"- {line}" if index else line + "\n" for index, line in enumerate(lines))


def _income_text(facts: AuthoritativeCopilotFacts, lang: str) -> str:
    fmt = lambda value: money(value, facts.currency, lang)
    if not facts.income_amount_minor:
        return "Доход за этот месяц не записан." if lang == "ru" else "No income is recorded this month."
    income, spent = fmt(facts.income_amount_minor), fmt(facts.total_spending_minor)
    if lang == "ru":
        return f"Записанный доход за месяц: {income}. Расходы: {spent}."
    return f"Income recorded this month: {income}. Expenses: {spent}."


def _grown_text(facts: AuthoritativeCopilotFacts, lang: str) -> str:
    """The category that grew the most, or "" when none did."""
    rows = facts.spending_comparison.categories if facts.spending_comparison else []
    grown = next((item for item in rows if item.direction == "more" and item.category), None)
    if grown is None:
        return ""
    words = _change_words(grown, lang, facts.currency)
    if lang == "ru":
        return f"Где искать экономию: «{grown.category}», {words}, чем за те же дни прошлого месяца."
    return f"Where to look for savings: {grown.category}, {words} than in the same days of last month."


def _plan_text(facts: AuthoritativeCopilotFacts, lang: str) -> str:
    """What the rest of the month looks like, step by step. Only recorded money, no forecast."""
    ru = lang == "ru"
    fmt = lambda value: money(value, facts.currency, lang)
    steps = []
    if facts.upcoming_bills_unpaid_minor:
        total = fmt(facts.upcoming_bills_unpaid_minor)
        steps.append(f"Оплатите счета: **{total}**." if ru else f"Pay your bills: **{total}**.")
        if facts.bills:
            first = facts.bills[0]
            when = (f"просрочен с {_day(first.due_date)}" if ru else f"overdue since {_day(first.due_date)}") if first.overdue else (
                f"до {_day(first.due_date)}" if ru else f"due {_day(first.due_date)}")
            steps[-1] += f" Первым — «{first.title}», {when}." if ru else f" Start with {first.title}, {when}."
    if facts.budgets:
        steps.append(("Держитесь бюджетов. " if ru else "Keep to your budgets. ") + _budget_text(facts, lang))
    left_to_save = sum(goal.plan_left_this_month_minor or 0 for goal in facts.goal_plans)
    if left_to_save:
        steps.append(
            f"Отложите на цели: {fmt(left_to_save)}, это остаток плана на месяц."
            if ru
            else f"Put aside {fmt(left_to_save)} for your goals: that is what is left of this month's plan."
        )
    if facts.reserve_target_minor:
        value = fmt(facts.reserve_target_minor)
        steps.append(f"Не трогайте резерв: {value}." if ru else f"Leave your reserve of {value} as it is.")

    days = facts.month.days_left if facts.month else None
    short = facts.month.short_minor if facts.month else 0
    if facts.safe_to_spend_minor is None:
        last = (
            "Доход за этот месяц не записан, поэтому свободную сумму посчитать нельзя. Добавьте его в разделе «Финансы»."
            if ru
            else "No income is recorded this month, so Safe to spend cannot be calculated. You can add it in Finance."
        )
    elif short:
        last = (
            f"На всё это не хватает {fmt(short)}. Сначала это затронет деньги на цели, затем резерв."
            if ru
            else f"All of this needs {fmt(short)} more than you have. Money for goals is affected first, then the reserve."
        )
    else:
        last = f"На остальное можно потратить **{fmt(facts.safe_to_spend_minor)}**" if ru else f"Safe to spend on everything else: **{fmt(facts.safe_to_spend_minor)}**"
        if facts.safe_to_spend_per_day_minor:
            day = fmt(facts.safe_to_spend_per_day_minor // 100 * 100)
            last += f", около {day} в день" if ru else f", about {day} a day"
        last += "."
    title = "План до конца месяца" if ru else "Your plan until the end of the month"
    if days:
        title += f" (дней, считая сегодня: {days})" if ru else f" ({days} days, including today)" if days > 1 else " (today is the last day)"
    parts = [title + ":", "\n".join(f"{index}. {step}" for index, step in enumerate([*steps, last], 1))]
    if grown := _grown_text(facts, lang):
        parts.append(grown)
    parts.append(
        "Учтено только то, что вы записали. Ещё не полученная зарплата не считается."
        if ru
        else "This counts only what you recorded. Salary that has not arrived is not included."
    )
    return "\n\n".join(parts)


def _one_goal_text(facts: AuthoritativeCopilotFacts, goal: GoalFact, lang: str) -> str:
    ru = lang == "ru"
    fmt = lambda value: money(value, facts.currency, lang)
    saved, target = fmt(goal.saved_minor), fmt(goal.target_minor)
    text = f"«{goal.title}»: накоплено {saved} из {target}." if ru else f"{goal.title}: {saved} of {target} saved."
    if not goal.left_to_save_minor:
        return text + (" Цель достигнута." if ru else " The goal is reached.")
    if goal.monthly_plan_minor is None:
        return text + (
            " Плана на месяц нет, поэтому сказать, успеваете ли вы, нельзя."
            if ru
            else " It has no monthly plan, so I cannot tell whether you are on track."
        )
    plan, done = fmt(goal.monthly_plan_minor), fmt(goal.saved_this_month_minor)
    if goal.plan_left_this_month_minor:
        left = fmt(goal.plan_left_this_month_minor)
        return text + (
            f" План на этот месяц — {plan}, отложено {done}, осталось отложить {left}."
            if ru
            else f" This month's plan is {plan}; you put aside {done}, so {left} is left to save."
        )
    return text + (
        f" План на этот месяц выполнен: отложено {done}."
        if ru
        else f" This month's plan is met: {done} put aside."
    )


def _saving_text(facts: AuthoritativeCopilotFacts, saving: dict[str, Any], lang: str, how: bool = False) -> str:
    """Putting money aside on top of everything planned."""
    ru = lang == "ru"
    cash = lambda value: money(value, facts.currency, lang)
    amount = cash(saving["purchase_amount_minor"])
    before, after = cash(saving["safe_to_spend_before_minor"]), cash(saving["safe_to_spend_after_minor"])
    if saving["verdict"] == "unknown":
        return (
            f"Доход за этот месяц не записан, поэтому нельзя сказать, получится ли отложить {amount}."
            if ru
            else f"No income is recorded this month, so I cannot tell whether {amount} can be put aside."
        )
    if saving["verdict"] == "covered":
        text = (
            f"Если отложить ещё {amount}, до конца месяца можно будет потратить {after} вместо {before}."
            if ru
            else f"If you put aside another {amount}, you can spend {after} until the end of the month instead of {before}."
        )
    else:
        text = (
            f"Отложить ещё {amount} не получится, не трогая деньги на другие планы: свободно {before}."
            if ru
            else f"Another {amount} would need money you set aside for something else: {before} is free."
        )
    planned = facts.goals_set_aside_minor
    if planned:
        text += (
            f" Это сверх {cash(planned)}, которые уже запланированы на цели в этом месяце."
            if ru
            else f" This is on top of the {cash(planned)} already planned for goals this month."
        )
    grown = _grown_text(facts, lang) if how else ""
    return f"{text} {grown}" if grown else text


def _goals_text(facts: AuthoritativeCopilotFacts, lang: str) -> str:
    if not facts.goals_available or not facts.active_goals_count:
        return _MISSING_DATA["financial_goals"][lang]
    if facts.goal_plans:
        return " ".join(_one_goal_text(facts, goal, lang) for goal in facts.goal_plans[:3])
    saved = money(facts.total_goal_saved_minor, facts.currency, lang)
    target = money(facts.total_goal_target_minor, facts.currency, lang)
    if lang == "ru":
        return f"На цели накоплено {saved} из {target}."
    return f"You have saved {saved} of {target} towards your goals."


def _spending_text(facts: AuthoritativeCopilotFacts, lang: str) -> str:
    fmt = lambda value: money(value, facts.currency, lang)
    if not facts.transaction_count:
        return _NO_TRANSACTIONS[lang]
    top = ", ".join(
        f"{item.category or ('без категории' if lang == 'ru' else 'uncategorised')} — {fmt(item.amount_minor)}"
        for item in facts.top_spending_categories
    )
    if lang == "ru":
        return f"В этом месяце вы потратили {fmt(facts.total_spending_minor)}. По категориям: {top}."
    return f"You have spent {fmt(facts.total_spending_minor)} this month. By category: {top}."


# People ask in one language and name categories in the other.
_CATEGORY_WORDS = (
    ("food", "еда", "продукты"), ("transport", "транспорт"), ("housing", "rent", "жильё", "аренда"),
    ("health", "здоровье"), ("subscriptions", "подписки"), ("clothes", "одежда"),
    ("entertainment", "fun", "развлечения"), ("kids", "children", "дети"),
    ("loan payment", "loan", "кредит"),
)


def is_named(category: str, message: str) -> bool:
    """Whether the question names the category, in any case form: "Еда" in "на еду"."""
    name = category.casefold().replace("ё", "е")
    names = {name}
    for group in _CATEGORY_WORDS:
        plain = {word.replace("ё", "е") for word in group}
        if name in plain:
            names |= plain
    words = re.findall(r"[^\W\d_]+", message.casefold().replace("ё", "е"))
    # Only Russian words change their endings. "Full" is not "Fun".
    return any(
        word == item or word == item + "s" or item == word + "s"
        or (len(item) >= 3 and not item.isascii() and " " not in item and word.startswith(item[:-1]) and len(word) <= len(item) + 2)
        for item in names
        for word in words
    ) or (" " in name and name in message.casefold().replace("ё", "е"))


def _category_text(facts: AuthoritativeCopilotFacts, message: str, lang: str) -> Optional[str]:
    """The answer about one category, or None when the question names none of them."""
    item = next((item for item in facts.top_spending_categories if item.category and is_named(item.category, message)), None)
    if item is None:
        return None
    ru = lang == "ru"
    fmt = lambda value: money(value, facts.currency, lang)
    parts = [
        f"«{item.category}»: в этом месяце потрачено {fmt(item.amount_minor)}."
        if ru
        else f"{item.category}: {fmt(item.amount_minor)} spent this month."
    ]
    before = next(
        (old for old in (facts.last_month.categories if facts.last_month else []) if old.category == item.category), None
    )
    if before:
        value = fmt(before.last_month_spent_minor)
        parts.append(f"За весь прошлый месяц — {value}." if ru else f"In all of last month: {value}.")
    budget = next((entry for entry in facts.budgets if entry.category == item.category), None)
    if budget:
        parts.append(_budget_text(facts.model_copy(update={"budgets": [budget]}), lang).replace(
            f"{item.category}", "Бюджет" if ru else "Budget", 1))
    return " ".join(parts)


# Works after "money for" and "деньги на".
_PROTECTED = {
    "bills": {"en": "bills", "ru": "счета"},
    "budgets": {"en": "budgets", "ru": "бюджеты"},
    "goals": {"en": "goals", "ru": "цели"},
    "reserve": {"en": "your reserve", "ru": "резерв"},
}


def _joined(items: list[str], lang: str) -> str:
    if len(items) < 2:
        return "".join(items)
    return ", ".join(items[:-1]) + (" и " if lang == "ru" else " and ") + items[-1]


def _safe_to_spend_text(facts: AuthoritativeCopilotFacts, lang: str) -> str:
    fmt = lambda value: money(value, facts.currency, lang)
    if facts.safe_to_spend_minor is None:
        return (
            "Доход за этот месяц не записан, поэтому посчитать свободную сумму нельзя."
            if lang == "ru"
            else "No income is recorded this month, so a safe-to-spend amount cannot be calculated."
        )
    kept = _joined(
        [
            _PROTECTED[kind][lang]
            for kind, amount in (
                ("bills", facts.upcoming_bills_unpaid_minor),
                ("budgets", facts.budgets_set_aside_minor),
                ("goals", facts.goals_set_aside_minor),
                ("reserve", facts.reserve_target_minor),
            )
            if amount
        ],
        lang,
    )
    free = fmt(facts.safe_to_spend_minor)
    if lang == "ru":
        return (
            f"По записанным доходам и расходам в этом месяце можно потратить {free}"
            + (f". Отложены деньги на {kept}." if kept else ".")
        )
    return f"Based on the income and expenses you recorded, you can spend {free} this month" + (
        f". Money for {kept} is set aside." if kept else "."
    )


def _request_text(facts: AuthoritativeCopilotFacts, lang: str) -> str:
    if not facts.latest_request_status:
        return (
            "У вас пока нет запросов на досрочную выплату."
            if lang == "ru"
            else "You have not made any early-access requests yet."
        )
    amount = money(facts.latest_request_amount_minor, facts.currency, lang)
    texts = _STATUSES.get(facts.latest_request_status, (facts.latest_request_status,) * 2)
    if lang == "ru":
        return f"Ваш последний запрос на {amount}: {texts[1]}."
    return f"Your latest request for {amount}: {texts[0]}."


def _withdrawal_text(facts: AuthoritativeCopilotFacts, analysis: WithdrawalAnalysis, lang: str) -> str:
    fmt = lambda value: money(value, facts.currency, lang)
    amount = fmt(analysis.requested_amount_minor)
    if analysis.requestability.requestable:
        left = fmt(analysis.impact.remaining_available_amount_minor)
        if lang == "ru":
            return (
                f"{amount} укладывается в текущий лимит. После такого запроса досрочно "
                f"останется доступно {left}, а выплата в день зарплаты уменьшится на {amount}. "
                "Решение принимает работодатель; я ничего не отправляю."
            )
        return (
            f"{amount} is within your current limit. After such a request {left} would "
            f"remain available, and your next payday would be {amount} smaller. "
            "Your employer decides on requests; nothing is sent from this chat."
        )
    codes = list(analysis.requestability.authoritative_eligibility_reasons) or list(
        analysis.requestability.blocking_reasons
    )
    reasons = "; ".join(dict.fromkeys(reason_text(code, lang) for code in codes))
    if codes == ["WITHDRAWAL_NOT_ALLOWED"] and not facts.earned_amount_minor:
        nothing = _nothing_earned(facts, lang)
        return f"Запросить {amount} сейчас нельзя. {nothing}" if lang == "ru" else f"{amount} cannot be requested right now. {nothing}"
    maximum = fmt(facts.max_requestable_amount_minor)
    if lang == "ru":
        return f"Запросить {amount} сейчас нельзя: {reasons}. Сейчас можно запросить до {maximum}."
    return f"{amount} cannot be requested right now: {reasons}. The most you can request now is {maximum}."


def _purchase_text(facts: AuthoritativeCopilotFacts, purchase: dict[str, Any], lang: str) -> str:
    ru = lang == "ru"
    cash = lambda value: money(value, facts.currency, lang)
    fmt = lambda key: cash(purchase.get(key))
    amount, verdict = fmt("purchase_amount_minor"), purchase["verdict"]
    category, budget_left = purchase.get("category"), purchase.get("category_budget_remaining_after_minor")
    protections = purchase["protections"]
    used = [
        (item["kind"], item["short_minor"] - item["short_before_minor"])
        for item in protections
        if item["short_minor"] > item["short_before_minor"]
    ]
    kept = _joined([_PROTECTED[item["kind"]][lang] for item in protections if item["needed_minor"]], lang)
    parts = []

    if verdict == "unknown":
        parts.append(
            f"Доход за этот месяц не записан, поэтому нельзя сказать, укладывается ли покупка за {amount}. Добавьте доход, и я посчитаю."
            if ru
            else f"No income is recorded this month, so I cannot tell whether a {amount} purchase fits. Add your income and I can work it out."
        )
    elif verdict in ("covered", "over_budget"):
        parts.append(
            f"Да, покупка за {amount} укладывается в этот месяц. Свободно было {fmt('safe_to_spend_before_minor')}, останется {fmt('safe_to_spend_after_minor')}."
            if ru
            else f"Yes, a {amount} purchase fits this month. You have {fmt('safe_to_spend_before_minor')} free; {fmt('safe_to_spend_after_minor')} would remain."
        )
        # The budget pays its part first, so the free amount falls by less than the price.
        from_budget = purchase["purchase_amount_minor"] - (
            purchase["safe_to_spend_before_minor"] - purchase["safe_to_spend_after_minor"]
        )
        if category and from_budget > 0:
            parts.append(
                f"Из бюджета «{category}» на неё пойдёт {cash(from_budget)}, поэтому свободная сумма уменьшится не на всю цену."
                if ru
                else f"The {category} budget pays {cash(from_budget)} of it, so your free amount falls by less than the price."
            )
        if verdict == "covered" and kept:
            parts.append(f"Деньги на {kept} остаются отложенными." if ru else f"Money for {kept} stays set aside.")
    elif verdict == "exceeds_money_left":
        parts.append(
            f"Нет, покупка за {amount} больше того, что осталось в этом месяце: {fmt('net_before_minor')}."
            if ru
            else f"No, a {amount} purchase is more than what is left this month: {fmt('net_before_minor')}."
        )
    elif verdict == "already_short":
        parts.append(
            f"Денег на запланированное в этом месяце уже не хватает: {fmt('shortfall_minor')}. Покупка за {amount} эту нехватку не увеличит, потому что деньги на неё отложены в бюджете."
            if ru
            else f"This month is already {fmt('shortfall_minor')} short of what you planned. A {amount} purchase does not add to that, because its budget covers it."
        )
    else:
        from_budget = (
            purchase["purchase_amount_minor"] - purchase["safe_to_spend_before_minor"] - sum(value for _, value in used)
        )
        if len(used) == 1:
            kind, value = used[0]
            details = (
                f"{cash(value)} пришлось бы взять из денег на {_PROTECTED[kind][lang]}"
                if ru
                else f"{cash(value)} would come out of money set aside for {_PROTECTED[kind][lang]}"
            )
        else:
            items = _joined([f"{cash(value)} ({_PROTECTED[kind][lang]})" for kind, value in used], lang)
            details = f"пришлось бы взять {items}" if ru else f"it would take {items}"
        parts.append(
            f"Только за счёт отложенных денег: на покупку за {amount} свободно {fmt('safe_to_spend_before_minor')}, {details}."
            if ru
            else f"Only by using money you set aside: you have {fmt('safe_to_spend_before_minor')} free for a {amount} purchase, so {details}."
        )
        if category and from_budget > 0:
            parts.append(
                f"Из бюджета «{category}» на покупку пойдёт {cash(from_budget)}."
                if ru
                else f"The {category} budget pays {cash(from_budget)} of it."
            )
        if purchase["safer_amount_minor"]:
            parts.append(
                f"Не трогая отложенное, можно потратить до {fmt('safer_amount_minor')}."
                if ru
                else f"You can spend up to {fmt('safer_amount_minor')} without touching it."
            )

    if budget_left is not None and verdict not in ("unknown", "exceeds_money_left"):
        if budget_left < 0:
            parts.append(
                f"Бюджет «{category}» будет превышен на {cash(-budget_left)}."
                if ru
                else f"The {category} budget would be {cash(-budget_left)} over its limit."
            )
        else:
            parts.append(
                f"В бюджете «{category}» останется {cash(budget_left)}."
                if ru
                else f"The {category} budget would have {cash(budget_left)} left."
            )
    missing = _joined([_PROTECTED[kind][lang] for kind in ("bills", "reserve") if kind in purchase["missing_data"]], lang)
    if missing and verdict != "unknown":
        parts.append(
            f"Не учтено, потому что не указано: {missing}." if ru else f"Not counted, because you have not entered them: {missing}."
        )
    parts.append(
        "Расчёт основан на записанных операциях, а не на балансе банковского счёта."
        if ru
        else "This uses the transactions you recorded, not your bank balance."
    )
    return " ".join(parts)


def question_topics(message: Optional[str]) -> list[str]:
    found = [name for name, pattern in _TOPICS if pattern.search(message or "")]
    # "Банковский счёт" is an account, not a bill.
    if "balance" in found and "bills" in found and not re.search(r"\bbills?\b|\bсчета\b|\bсчетов\b", message or "", re.I):
        found.remove("bills")
    # The comparison is about spending: "how can I increase my income?" is not.
    if "income" in found and "compare" in found and "spending" not in found:
        found.remove("compare")
    if "payday" in found:
        # "До зарплаты" is a date here, not a question about wages.
        rest = _PAYDAY_WORDS_RE.sub(" ", message or "")
        early = bool(_GET_PAY_RE.search(rest)) or bool(dict(_TOPICS)["ewa"].search(rest))
        found = [name for name in found if name != ("payday" if early else "ewa")]
        if early and "ewa" not in found:
            found.append("ewa")
    if "bills" in found and "spending" in found and _UPCOMING_RE.search(message or ""):
        found.remove("spending")  # what is still to come, not what was spent
    if "invest" in found and "income" in found:
        found.remove("income")
    return found


def related_records(message: Optional[str], facts: AuthoritativeCopilotFacts, scenario: bool = False) -> list[str]:
    """Which named records belong next to the answer."""
    topics = [] if scenario else question_topics(message)
    if "plan" in topics:
        topics = ["bills"]  # the plan itself already covers the goals
    return [
        kind
        for kind, records in (("bills", facts.bills), ("goals", facts.goal_plans))
        if kind in topics and records
    ]


def _asks_what_is_free(message: Optional[str]) -> bool:
    return bool(re.search(
        r"\bcan i\b.*spend|\bi can\b.*spend|\bshould i spend\b|safe[\s-]+to[\s-]+spend|могу.*(?:по)?тратить|можно.*(?:по)?тратить", message or "", re.I
    ))


def visuals_for(message: Optional[str], facts: AuthoritativeCopilotFacts, scenario: bool = False) -> list[str]:
    """Which picture answers the question. Its figures are in `facts`; the model has no say in this."""
    topics = set() if scenario else set(question_topics(message))
    whole_month = not {"budget", "goals", "requests", "ewa", "bills"} & topics
    if "plan" in topics or ("why" in topics and whole_month):
        return ["month_breakdown"] if facts.safe_to_spend_minor is not None else []
    if topics & {"compare", "last_month"} and whole_month and ("compare" in topics or "income" not in topics):
        found = facts.spending_comparison
        return ["spending_comparison"] if found and found.categories else []
    if (
        topics & {"spending", "income"} and whole_month and not topics & {"week", "balance", "payday", "invest", "loan"}
        and facts.top_spending_categories and not _asks_what_is_free(message)
        and not any(item.category and is_named(item.category, message or "") for item in facts.top_spending_categories)
    ):
        return ["category_breakdown"]
    return []


def follow_up_questions(message: Optional[str], lang: str, scenario: Optional[str] = None) -> list[str]:
    """Questions that continue this topic, or the general ones."""
    topics = set(question_topics(message))
    kind = {"withdrawal": "ewa", "saving": "goals"}.get(scenario or "", scenario)
    if kind is None:
        kind = next((name for name in ("bills", "goals", "ewa") if name in topics), None)
    if kind is None and topics & {"spending", "why", "week", "last_month", "plan", "compare", "income", "payday", "invest", "loan"}:
        kind = "money"
    asked = " ".join((message or "").split()).casefold()
    options = _FOLLOW_UPS[kind][lang] if kind else SUGGESTED_QUESTIONS[lang]
    if "why" in topics and kind == "money":
        options = [*options[1:], "Сколько я могу потратить на этой неделе?" if lang == "ru" else "How much can I spend this week?"]
    return [item for item in options if item.casefold() != asked]


def fallback_text(
    facts: AuthoritativeCopilotFacts,
    lang: str,
    message: str = "",
    analysis: Optional[WithdrawalAnalysis] = None,
    purchase: Optional[dict[str, Any]] = None,
    saving: Optional[dict[str, Any]] = None,
) -> str:
    """Answer the question from server facts alone."""
    if saving is not None:
        return _saving_text(facts, saving, lang, how=bool(re.search(r"\bhow\b|\bкак\b", message, re.I)))
    if purchase is not None and "outcome" in purchase:
        return _purchase_text(facts, purchase, lang)
    if analysis is not None:
        return _withdrawal_text(facts, analysis, lang)

    topics = question_topics(message)
    parts: list[str] = []
    if asks_about_others_pay(message):
        return (
            "Я не вижу зарплату других людей: мне доступны только ваши записи. Могу рассказать, сколько заработали вы."
            if lang == "ru"
            else "I cannot see what other people are paid: I only have your own records. I can tell you what you have earned."
        )
    if asks_about_advance(message):
        return _advance_text(facts, lang)
    if "invest" in topics or "loan" in topics:
        return _no_advice_text(facts, lang, loan="loan" in topics)
    if "plan" in topics:
        return _plan_text(facts, lang)
    # "Left in my budgets" is about budgets; "left until payday" is about the whole month.
    if set(topics) <= {"payday", "spending"} and ("payday" in topics or (not topics and _LEFT_RE.search(message))):
        return _left_text(facts, lang, payday="payday" in topics)
    # "Why is my safe to spend lower?" is about the whole month, not about one topic.
    whole_month = not {"budget", "goals", "requests", "ewa", "bills"} & set(topics)
    if whole_month and "why" in topics:
        # "Lower" asks about a change; a plain "why" is answered by the parts alone.
        changed = {"compare", "last_month"} & set(topics) or re.search(r"\b(?:lower|less|меньше|мало)\b", message, re.I)
        if facts.safe_to_spend_minor is None or not changed:
            return _why_text(facts, lang)
        return _why_text(facts, lang) + "\n\n" + _comparison_text(facts, lang)
    if whole_month and "compare" in topics:
        return _comparison_text(facts, lang)
    if whole_month and "last_month" in topics:
        return _last_month_text(facts, lang)
    can_spend = _asks_what_is_free(message)
    today = can_spend and bool(_TODAY_RE.search(message))
    if whole_month and ("week" in topics or today) and facts.safe_to_spend_per_day_minor is not None:
        text = _safe_to_spend_text(facts, lang) + _per_day_text(facts, lang)
        if re.search(r"\bweek|\bнедел", message, re.I):
            text += " Отдельного лимита на неделю ARQAU не считает." if lang == "ru" else " ARQAU does not set a separate weekly limit."
        return text
    if "bills" in topics and not can_spend:
        parts.append(_bills_text(facts, lang, biggest=bool(_BIGGEST_RE.search(message))))
    if "balance" in topics:
        parts.append(
            "ARQAU не видит ваш банковский счёт и не может подтвердить баланс."
            if lang == "ru"
            else "ARQAU cannot see your bank account, so it cannot confirm a balance."
        )
    if "budget" in topics:
        parts.append(_budget_text(facts, lang))
    if "goals" in topics:
        parts.append(_goals_text(facts, lang))
    if "requests" in topics:
        parts.append(_request_text(facts, lang))
    if "income" in topics:
        parts.append(_income_text(facts, lang))
    about_category = _category_text(facts, message, lang) if "spending" in topics and not can_spend else None
    if about_category:
        parts = [about_category]
    elif "spending" in topics:
        # "How much can I spend?" needs the amount, not every category.
        parts.append(_safe_to_spend_text(facts, lang) if can_spend else _spending_text(facts, lang))
        if can_spend and "bills" in topics:
            parts.append(_bills_text(facts, lang))
        elif not can_spend:
            parts.append(_safe_to_spend_text(facts, lang))
    if "ewa" in topics and facts.has_salary_profile:
        if facts.pay_type == "hourly" and re.search(r"\bmonthly\s+(?:salary|pay|wage)|\bмесячн\w+\s+(?:зарплат|оклад)|\bоклад", message or "", re.I):
            parts.append(
                "Месячного оклада у вас нет: вам платят по часам, за подтверждённые смены."
                if lang == "ru"
                else "You have no monthly salary: you are paid by the hour, for approved shifts."
            )
        parts.append(_ewa_text(facts, lang))

    if not topics and (facts.has_salary_profile or facts.income_amount_minor):
        return _why_text(facts, lang) if _EVERYTHING_RE.search(message) else _unknown_text(facts, message, lang)
    if not facts.has_salary_profile and (not parts or topics == ["balance"] or "ewa" in topics):
        parts.append(
            "На аккаунте нет профиля зарплаты, поэтому я не могу назвать заработанную или доступную сумму. Её добавляет работодатель."
            if lang == "ru"
            else "There is no salary profile on your account yet, so I cannot report earned or available amounts. Your employer adds it."
        )
    elif not parts or topics == ["balance"]:
        parts.append(_safe_to_spend_text(facts, lang))
    return " ".join(parts)
