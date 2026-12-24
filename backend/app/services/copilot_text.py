"""Deterministic copilot answers in English and Russian.

Shown whenever the model is unavailable or its answer was rejected. Every
figure is copied from server-owned facts; nothing here is generated.
"""

from __future__ import annotations

import re
from typing import Any, Iterable, Optional

from app.schemas.ai_copilot import AuthoritativeCopilotFacts, CopilotFact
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
    ("balance", re.compile(r"\bbalance|\bbank|баланс|банк|на карте", re.I)),
    ("budget", re.compile(r"budget|бюджет", re.I)),
    ("goals", re.compile(r"\bgoals?\b|saving|saved|накоп|\bцел[ьияей]", re.I)),
    ("requests", re.compile(r"status|(?:my|the)\s+request|approved|rejected|статус|заявк|запрос|одобр|отклон", re.I)),
    ("spending", re.compile(r"spend|spent|expens|transaction|трат|трач|расход|потрат", re.I)),
    ("ewa", re.compile(r"withdraw|access|ewa|available|earned|salary|wage|early|вывест|вывод|снять|досрочн|доступн|заработа|зарплат|аванс", re.I)),
)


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


def _ewa_text(facts: AuthoritativeCopilotFacts, lang: str) -> str:
    fmt = lambda value: money(value, facts.currency, lang)
    earned, available = fmt(facts.earned_amount_minor), fmt(facts.available_amount_minor)
    maximum = fmt(facts.max_requestable_amount_minor)
    if not facts.eligible:
        reasons = "; ".join(reason_text(code, lang) for code in facts.eligibility_reasons)
        if lang == "ru":
            return f"Вы заработали {earned} за этот период. Досрочно получить деньги сейчас нельзя: {reasons}."
        return f"You have earned {earned} this pay period. Early access is not available now: {reasons}."
    if lang == "ru":
        return (
            f"Вы заработали {earned} за этот период. Досрочно доступно {available}, "
            f"за один запрос — до {maximum}. Это лимит, а не рекомендация: "
            "полученная сумма уменьшит выплату в день зарплаты."
        )
    return (
        f"You have earned {earned} this pay period. {available} is available for early "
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


def _goals_text(facts: AuthoritativeCopilotFacts, lang: str) -> str:
    if not facts.goals_available or not facts.active_goals_count:
        return _MISSING_DATA["financial_goals"][lang]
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


def fallback_text(
    facts: AuthoritativeCopilotFacts,
    lang: str,
    message: str = "",
    analysis: Optional[WithdrawalAnalysis] = None,
    purchase: Optional[dict[str, Any]] = None,
) -> str:
    """Answer the question from server facts alone."""
    if purchase is not None and "outcome" in purchase:
        return _purchase_text(facts, purchase, lang)
    if analysis is not None:
        return _withdrawal_text(facts, analysis, lang)

    topics = [name for name, pattern in _TOPICS if pattern.search(message or "")]
    parts: list[str] = []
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
    if "spending" in topics:
        spending = [_spending_text(facts, lang), _safe_to_spend_text(facts, lang)]
        # "How much can I spend?" is answered first with the amount.
        if re.search(r"\bcan i\b.*spend|safe to spend|могу.*(?:по)?тратить|можно.*(?:по)?тратить", message or "", re.I):
            spending.reverse()
        parts.extend(spending)
    if "ewa" in topics and facts.has_salary_profile:
        parts.append(_ewa_text(facts, lang))

    if not facts.has_salary_profile and (not parts or topics == ["balance"] or "ewa" in topics):
        parts.append(
            "На аккаунте нет профиля зарплаты, поэтому я не могу назвать заработанную или доступную сумму. Её добавляет работодатель."
            if lang == "ru"
            else "There is no salary profile on your account yet, so I cannot report earned or available amounts. Your employer adds it."
        )
    elif not parts or topics == ["balance"]:
        parts.append(_ewa_text(facts, lang))
    if not topics:
        if facts.transaction_count:
            parts.append(_spending_text(facts, lang))
        if facts.income_amount_minor:
            parts.append(_safe_to_spend_text(facts, lang))
    return " ".join(parts)
