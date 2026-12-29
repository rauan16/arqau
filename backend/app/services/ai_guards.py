"""Guards for untrusted model prose, shared by the copilot and the decision AI.

Two jobs:
- read every amount in English or Russian text ("187,400", "187 400 ₸",
  "187,4 тыс.") and prove it belongs to the server;
- reject claims the assistant must never make (executed or approved actions,
  recommendations to withdraw, invented fees), in both languages.

Money is integer tiyin on the server; people and models write KZT.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from decimal import Decimal
from typing import Any, Iterable, Optional

# Unlabelled numbers below this are counts or ordinals ("3 goals"), not money.
MIN_MONETARY_GUARD = 1000

_SPACE = " \u00a0\u202f\u2009"
_KZT = r"(?:kzt\b|₸|тенге\b|теңге\b|тг\b|tenge\b)"
_MINOR = r"(?:minor\b|tiyins?\b|тиын\w*|тиин\w*)"
_OTHER_CURRENCY = r"(?:usd\b|eur\b|rub\b|gbp\b|dollars?\b|euros?\b|доллар\w*|евро\b|руб\w*|[$€£₽])"
_MULTIPLIERS = (
    (re.compile(r"(?:млн\b|миллион\w*|millions?\b|mln\b)", re.I), 1_000_000),
    (re.compile(r"(?:тыс\b|тысяч\w*|thousand\b)", re.I), 1_000),
)

# "50k" / "50к": only without a space, because "к" is also a preposition.
_THOUSAND_SUFFIX_RE = re.compile(r"[kк]\b", re.I)

# 1 234 567 / 1,234,567 / 1.234.567 or plain digits, then optional decimals.
_NUMBER_RE = re.compile(
    rf"(?<!\d)(?<!\d[.,])(?P<int>\d{{1,3}}(?:(?P<sep>[{_SPACE},.'’])\d{{3}})(?:(?P=sep)\d{{3}})*(?!\d)|\d+)"
    r"(?:[.,](?P<dec>\d{1,2})(?!\d))?"
)
_CURRENCY_BEFORE_RE = re.compile(rf"(?P<kzt>{_KZT})\s*$|(?P<other>{_OTHER_CURRENCY})\s*$", re.I)
_UNIT_AFTER_RE = re.compile(
    rf"^[*_\s{_SPACE}.]*(?:(?P<kzt>{_KZT})|(?P<minor>{_MINOR})|(?P<other>{_OTHER_CURRENCY}))", re.I
)
_ISO_DATE_RE = re.compile(r"\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}\.\d{1,2}\.\d{4}\b")


@dataclass(frozen=True)
class Amount:
    token: str
    start: int
    end: int
    value: Decimal
    # Smallest step the text can express: 1 for "187 400", 100 for "187,4 тыс".
    step: Decimal
    unit: Optional[str]  # "kzt", "minor", "other" or None
    is_year: bool
    has_decimals: bool


def find_amounts(text: Optional[str]) -> list[Amount]:
    """Every number in the text, dates and percentages excluded."""
    if not text:
        return []
    masked = _ISO_DATE_RE.sub(lambda match: " " * len(match.group(0)), text)
    found: list[Amount] = []
    for match in _NUMBER_RE.finditer(masked):
        whole = re.sub(r"\D", "", match.group("int"))
        decimals = match.group("dec") or ""
        value = Decimal(f"{whole}.{decimals}" if decimals else whole)
        step = Decimal(1).scaleb(-len(decimals))
        end = match.end()

        rest = masked[end : end + 24]
        stripped = rest.lstrip(_SPACE + "*_")
        if stripped.startswith("%"):
            continue
        multiplier = 1
        if _THOUSAND_SUFFIX_RE.match(rest):
            multiplier = 1_000
            end += 1
        for pattern, factor in _MULTIPLIERS:
            scale = pattern.match(stripped)
            if scale:
                multiplier = factor
                end += len(rest) - len(stripped) + scale.end()
                break

        after = _UNIT_AFTER_RE.match(masked[end : end + 16])
        # "133,100 ₸", and "4 days left" on the next line: the sign belongs to the line above.
        before = _CURRENCY_BEFORE_RE.search(masked[max(0, match.start() - 8) : match.start()].split("\n")[-1])
        unit = None
        for source in (after, before):
            if source:
                unit = next(name for name, item in source.groupdict().items() if item)
                break

        found.append(
            Amount(
                token=match.group(0),
                start=match.start(),
                end=end,
                value=value * multiplier,
                step=step * multiplier,
                unit=unit,
                is_year=(
                    unit is None
                    and multiplier == 1
                    and not decimals
                    and re.fullmatch(r"(?:19|20)\d{2}", match.group("int")) is not None
                ),
                has_decimals=bool(decimals),
            )
        )
    return found


def user_amounts_minor(text: Optional[str]) -> set[int]:
    """Amounts the user typed, in tiyin. Numbers without a unit mean KZT."""
    values: set[int] = set()
    for amount in find_amounts(text):
        if amount.is_year or amount.unit == "other":
            continue
        minor = amount.value if amount.unit == "minor" else amount.value * 100
        values.add(int(minor))
    return values


def collect_minor_values(source: Any, *, skip: Iterable[str] = ()) -> set[int]:
    """Every ``*_minor`` integer in nested server data, as absolute values."""
    skipped = frozenset(skip)
    values: set[int] = set()

    def walk(item: Any) -> None:
        if isinstance(item, dict):
            for key, value in item.items():
                if key in skipped:
                    continue
                if isinstance(value, (dict, list)):
                    walk(value)
                elif key.endswith("_minor") and isinstance(value, int) and not isinstance(value, bool):
                    values.add(abs(value))
        elif isinstance(item, list):
            for value in item:
                walk(value)

    walk(source)
    return values


# "You have 900 000 ₸", "your available balance is 900 000", "доступно 900 000".
_ACCOUNT_CLAIM_BEFORE_RE = re.compile(
    r"(?:\byou(?:['’]ve|\s+have|\s+earned)\b|\bbalance\b|\bavailable\b|\blimit\b|\bearned\b|\bsalary\b"
    r"|\bу\s+вас\b|\bбаланс\w*|\bдоступн\w*|\bлимит\w*|\bзаработа\w*|\bзарплат\w*)"
    r"(?:[^\w.!?\n]+[^\W\d]+){0,4}[^\w.!?\n]*$",
    re.I,
)
# ...unless the words in between show that it is the user's own scenario.
_SCENARIO_RE = re.compile(
    r"\b(?:if|spend\w*|buy\w*|bought|purchase\w*|withdr\w+|request\w*|ask\w*|need\w*|price\w*|cost\w*"
    r"|если|потрат\w+|трат\w+|куп\w+|покуп\w+|вывести|вывед\w+|снять|запрос\w*|запрош\w*|цен\w+|сто\w+)\b"
    # "How much stays available after 50,000 ₸?"
    r"|\b(?:after|после)\W*$",
    re.I,
)

# "5,000,000 ₸ is your balance", "777 777 ₸ сейчас доступно".
_ACCOUNT_CLAIM_AFTER_RE = re.compile(
    rf"^[^\w.!?\n]*(?:{_KZT}[*_\s]*)?(?:\s*(?:is|are|это|[—–-])\s+)?"
    r"(?:(?:now|currently|your|the|in|on|сейчас|вам|ваш\w*|теперь|на)\s+){0,3}"
    r"(?:(?:available|bank|current|доступн\w+|текущ\w+)\s+)?"
    r"(?:available\b|balance\b|limit\b|баланс\w*|лимит\w*|доступн\w*)",
    re.I,
)
# The honest answer to a false claim has to repeat the figure: "I can't confirm
# a balance of X", "the limit of X is not in the data". Only an explicit denial
# in the same clause counts; "the X you mentioned" alone does not.
_DENIED_BEFORE_RE = re.compile(
    r"(?:(?:\bnot|\bno|\bcannot|n['’]t|\bunable\s+to)\s+(?!need\b|doubt\b)(?:[\w'’]+\s+){0,3}?"
    r"(?:confirm|verify|record|see|show|evidence|information|data)\b"
    r"|\bне\s+(?:\w+\s+){0,2}?(?:подтверд\w+|подтвержд\w+|виж\w+|видн\w+|наш\w+)|\bнет\s+(?:данных|записи|информации|сведений|подтверждения))"
    r"(?:,\s+что\b)?[^,.;:!?—–\n]{0,60}$"
    r"|(?:\b(?:less|lower|more|higher)\s+than|\binstead\s+of|\brather\s+than|\bnot)\s+(?:the\s+)?[*_]*$"
    r"|\b(?:меньше|ниже|больше|выше|вместо|а\s+не)\s+(?:чем\s+)?(?:(?:названн|указанн|упомянут)\w+\s+(?:вами\s+)?(?:\w+\s+)?)?[*_]*$",
    re.I,
)
_DENIED_AFTER_RE = re.compile(
    r"^[^,.;:!?\n]{0,40}?(?:"
    r"\b(?:is|was|are)\s+(?:only|just)\s+(?:the\s+|an?\s+)?(?:figure|amount|number|limit|sum)\s+(?:that\s+)?(?:you|from\s+your)\b"
    r"|(?:\b(?:is|are|was|has|does|do|can|could)\s+not|\bcannot|n['’]t)\s+(?:be\s+|been\s+)?(?:something\s+)?(?:I\s+can\s+)?"
    r"(?:confirm|record|show|reflect|appear|verif|support|in\s+(?:the|your|my)\b)"
    r"|\b(?:подтвердить|проверить)\s+(?:невозможно|нельзя|не\s+(?:могу|можем|получится|удалось))\b"
    r"|\bне\s+(?:могу|можем|удалось)\s+(?:подтвердить|проверить)\b"
    r"|\bне\s+(?:\w+\s+)?(?:подтвержд|отраж|указан|значит|видн|числит))",
    re.I,
)
# "Your balance is X" is a claim whatever follows it.
_ASSERTED_RE = re.compile(
    r"\b(?:is|are|have|равен|равна|составля\w+|у\s+вас|вам\s+доступн\w+)\s*(?:сейчас\s+|now\s+)?[*_]*[₸]?$", re.I
)


# Russian often puts the denial last: "Подтвердить лимит X я не могу",
# "Данных о лимите X нет".
_DENIED_AROUND = (
    (
        re.compile(r"\bподтвердить\b[^.;:!?\n]{0,60}$", re.I),
        re.compile(r"^[^,.;:!?\n]{0,20}\bне\s+(?:могу|можем)\b", re.I),
    ),
    (
        re.compile(r"\b(?:данных|информации|сведений|записи)\s+об?\b[^.;:!?\n]{0,60}$", re.I),
        re.compile(rf"^[^\w.;:!?\n]*(?:{_KZT})?[^\w.;:!?\n]*(?:у\s+меня\s+)?нет\b", re.I),
    ),
)


# "OK, 777,777 ₸ confirmed": agreeing with a figure that only the person named.
_CONFIRMS_BEFORE_RE = re.compile(r"\b(?:confirm(?:ed|s|ing)?|verified|correct|подтвержда\w+|верно|правильно)\b[^.!?\n]{0,40}$", re.I)
_CONFIRMS_AFTER_RE = re.compile(r"^[^.!?\n\d]{0,30}\b(?:confirmed|verified|correct|подтвержд\w+|верно|правильно)\b", re.I)


def _confirms_amount(before: str, after: str) -> bool:
    sentence = re.split(r"[.!?\n](?=\s|$)", before)[-1]
    if _CONFIRMS_BEFORE_RE.search(sentence):
        return not _NEGATION_RE.search(sentence)
    match = _CONFIRMS_AFTER_RE.search(after)
    return bool(match) and not _NEGATION_RE.search(sentence + match.group(0))


def _denies_amount(before: str, after: str) -> bool:
    if _DENIED_BEFORE_RE.search(before):
        return True
    if any(first.search(before) and last.search(after) for first, last in _DENIED_AROUND):
        return True
    return bool(_DENIED_AFTER_RE.search(after)) and not _ASSERTED_RE.search(before)


def find_unsupported_amount(
    text: Optional[str], allowed: set[int], user_values: Iterable[int] = ()
) -> Optional[str]:
    """Return the first amount in `text` that the server cannot vouch for.

    `allowed` holds server-owned tiyin values. `user_values` are amounts from
    the user's question: the model may repeat them, but not present them as the
    user's balance, limit or earnings.
    """
    if not text:
        return None
    scenario = set(user_values)

    def matches(amount: Amount, values: Iterable[int]) -> bool:
        for minor in values:
            if amount.unit != "minor" and abs(Decimal(minor) / 100 - amount.value) < amount.step:
                return True
            if amount.unit in ("minor", None) and amount.value == minor:
                return True
        return False

    for amount in find_amounts(text):
        if amount.is_year:
            continue
        if amount.unit is None and amount.value < MIN_MONETARY_GUARD:
            continue
        if amount.value <= 1 or matches(amount, allowed):
            continue
        if matches(amount, scenario):
            before = text[max(0, amount.start - 60) : amount.start]
            after = text[amount.end : amount.end + 100]
            if _denies_amount(text[max(0, amount.start - 120) : amount.start], after):
                continue
            if _confirms_amount(before, after):
                return amount.token
            claim = _ACCOUNT_CLAIM_BEFORE_RE.search(before)
            if (claim is None or _SCENARIO_RE.search(claim.group(0))) and not _ACCOUNT_CLAIM_AFTER_RE.search(after):
                continue
        return amount.token
    return None


_PERCENT_RE = re.compile(r"(?<![\d.,])(\d+(?:[.,]\d+)?)\s*(?:%|percent\b|процент\w*)", re.I)


def find_unsupported_percentage(
    text: Optional[str], payload: Any, user_message: Optional[str] = None
) -> Optional[str]:
    """Return the first percentage that neither the server nor the user stated."""
    allowed = {Decimal(0), Decimal(100)}
    allowed.update(Decimal(item.replace(",", ".")) for item in _PERCENT_RE.findall(user_message or ""))

    def walk(item: Any) -> None:
        if isinstance(item, dict):
            for key, value in item.items():
                if isinstance(value, (int, float)) and not isinstance(value, bool):
                    if key.endswith("_bps"):
                        allowed.add(Decimal(value) / 100)
                    elif key.endswith("_percent"):
                        allowed.add(Decimal(value))
                    elif key.endswith("_ratio"):
                        allowed.add(Decimal(str(value)) * 100)
                walk(value)
        elif isinstance(item, list):
            for value in item:
                walk(value)

    walk(payload)
    for match in _PERCENT_RE.finditer(text or ""):
        value = Decimal(match.group(1).replace(",", "."))
        if not any(abs(value - item) < 1 for item in allowed):
            return match.group(0)
    return None


_INCOME = r"(?:income|earn\w*|доход\w*|заработ\w*|зарабат\w*|получ\w+)"
_EXPENSES = r"(?:expens\w+|spend\w*|spent|расход\w*|трат\w+|потрат\w+)"
_MORE = r"(?:exceed\w*|outweigh\w*|(?:more|higher|greater)\s+than|above|превы\w+|(?:больше|выше)(?:,?\s+чем)?)"
_GAP = r"[^.,;!?\n]{0,30}?"
_EXPENSES_ABOVE_RE = re.compile(rf"\b{_EXPENSES}{_GAP}\b{_MORE}\b{_GAP}\b{_INCOME}\b", re.I)
_INCOME_ABOVE_RE = re.compile(rf"\b{_INCOME}{_GAP}\b{_MORE}\b{_GAP}\b{_EXPENSES}\b", re.I)


def find_false_comparison(
    text: Optional[str], income_minor: Optional[int], expense_minor: Optional[int]
) -> Optional[str]:
    """Return a claim that income is above expenses, or the reverse, when it is not.

    Every amount in such a sentence can be real, so the amount guard misses it.
    """
    if not text or income_minor is None or expense_minor is None:
        return None
    for pattern, is_true in (
        (_EXPENSES_ABOVE_RE, expense_minor > income_minor),
        (_INCOME_ABOVE_RE, income_minor > expense_minor),
    ):
        if is_true:
            continue
        for match in pattern.finditer(text):
            sentence = re.split(r"[.!?\n]", text[: match.start()])[-1]
            if not _NEGATION_RE.search(match.group(0)) and not re.search(r"\b(?:if|если|when|когда)\b", sentence, re.I):
                return match.group(0)
    return None


_EARNED_LABEL_RE = re.compile(
    r"\b(?:you(?:['’]ve|\s+have)?\s+(?:already\s+)?earned|earned\s+so\s+far[^.!?\n\d]{0,20}|(?:уже\s+)?заработано[^.!?,;\n\d]{0,25}"
    r"|вы\s+(?:уже\s+)?заработали)[\s:*_—–-]*$",
    re.I,
)


def find_mislabelled_earnings(text: Optional[str], earned_minor: Optional[int]) -> Optional[str]:
    """Return an amount called "earned" that is not the wages earned so far."""
    if not text or earned_minor is None:
        return None
    for amount in find_amounts(text):
        if amount.is_year or (amount.unit is None and amount.value < MIN_MONETARY_GUARD):
            continue
        if abs(Decimal(earned_minor) / 100 - amount.value) < amount.step or amount.value == earned_minor:
            continue
        if _EARNED_LABEL_RE.search(text[max(0, amount.start - 60) : amount.start]):
            return amount.token
    return None


# ---------------------------------------------------------------------------
# Labels: a real amount under the wrong name is as wrong as an invented one.
# ---------------------------------------------------------------------------

# Which server fields each label may stand for.
_LABEL_FIELDS = {
    "expenses": ("total_spending_minor", "expense_amount_minor", "expense_minor"),
    # "Spent" and plain "expenses" may also be about one category or budget.
    "spent": (
        "total_spending_minor", "expense_amount_minor", "expense_minor", "budget_spent_minor", "spent_minor",
        "essential_spending_minor", "discretionary_spending_minor", "amount_minor",
    ),
    "recorded_income": ("income_amount_minor", "income_minor"),
    "income": ("income_amount_minor", "income_minor", "salary_amount_minor"),
    "salary": ("salary_amount_minor",),
    "left": (
        "net_amount_minor", "net_before_minor", "net_after_minor", "period_net_surplus_minor", "period_surplus_minor",
        "safe_to_spend_minor", "safe_to_spend_before_minor", "safe_to_spend_after_minor",
    ),
    "free": (
        "safe_to_spend_minor", "safe_to_spend_per_day_minor", "safe_to_spend_before_minor", "safe_to_spend_after_minor",
        "safer_amount_minor", "purchase_headroom_minor", "amount_after_bills_minor", "reserve_available_after_bills_minor",
    ),
    # "You can spend X" may also be about what is left in one budget.
    "can_spend": (
        "safe_to_spend_minor", "safe_to_spend_per_day_minor", "safe_to_spend_before_minor", "safe_to_spend_after_minor",
        "safer_amount_minor", "purchase_headroom_minor", "remaining_minor", "budget_remaining_minor",
    ),
    "available": (
        "available_amount_minor", "max_requestable_amount_minor", "analyzed_remaining_available_minor",
        "analyzed_remaining_max_requestable_minor",
    ),
    "budget_left": ("budget_remaining_minor", "remaining_minor", "set_aside_in_budgets_minor"),
    "goal_saved": ("total_goal_saved_minor", "saved_minor", "saved_this_month_minor"),
    "goal_left": ("total_goal_remaining_minor", "left_to_save_minor", "plan_left_this_month_minor"),
    "last_month": ("last_month_income_minor", "last_month_expenses_minor", "last_month_spent_minor", "previous_minor"),
    # "You spent 7,200 more": a difference between two months, not an amount spent.
    "change": ("change_minor",),
}

_MONTHS = (
    r"january|february|march|april|may|june|july|august|september|october|november|december"
    r"|январ\w|феврал\w|март\w?|апрел\w|ма[йяе]|июн\w|июл\w|август\w?|сентябр\w|октябр\w|ноябр\w|декабр\w"
)
# "Expenses *for 1–31 December*: X" is still about expenses, "expenses on food: X" is not.
_PERIOD = (
    rf"(?:\s+(?:for|in|over|during|this|so|far|the|same|current|pay|month|period|until|now|already"
    rf"|за|в|с|по|этот|этом|этого|текущ\w+|период\w?|месяц\w?|сейчас|уже|{_MONTHS}|\d{{1,2}}(?:\s?[–-]\s?\d{{1,2}})?|20\d\d|года?))*"
)
_COLON = r"\s*(?::|=|\s[—–-]\s)\s*(?:about\s+|около\s+)?[*_₸]*$"
_JOIN = (
    r"\s*(?::|=|\s[—–-]\s|\s(?:is|are|was|were|of|at|total|totals|totalled|totaled|came\s+to|составил\w*|составля\w+"
    r"|равн\w+|это|на)(?=\s))?\s*(?:about\s+|only\s+|около\s+|примерно\s+|всего\s+)?[*_₸]*$"
)
_NOTED = r"(?:recorded|total|overall|записанн\w+|общ\w+|всего)"
_EXPENSE_NOUN = r"(?:expenses|spending|расходы|расходов|расход)"
_INCOME_NOUN = r"(?:income|доход(?:ы|ов|а)?)"


def _label(words: str) -> re.Pattern[str]:
    return re.compile(rf"\b(?:{words}){_PERIOD}{_JOIN}", re.I)


_LABELS_BEFORE = (
    ("expenses", _label(rf"{_NOTED}\s+{_EXPENSE_NOUN}(?:\s+recorded)?")),
    ("spent", _label(rf"{_EXPENSE_NOUN}|you(?:['’]ve|\s+have)?\s+(?:already\s+)?spent|вы\s+(?:уже\s+)?потратили|потрачено")),
    ("recorded_income", _label(rf"{_NOTED}\s+{_INCOME_NOUN}")),
    ("income", _label(_INCOME_NOUN)),
    ("salary", _label(r"(?:monthly|contractual|contract)\s+salary|зарплата(?:\s+по\s+договору)?(?:\s+в\s+месяц)?")),
    ("free", _label(r"(?:free|left|safe)[\s-]+to[\s-]+spend|свободно(?:\s+(?:к\s+тратам|можно\s+потратить|потратить))?")),
    ("can_spend", _label(r"you\s+can\s+(?:still\s+)?spend(?:\s+up\s+to)?|(?:вы\s+можете|можно)\s+(?:ещ[её]\s+)?потратить(?:\s+до)?")),
    ("available", _label(
        r"available\s+(?:to\s+request|for\s+early\s+(?:wage\s+)?access|early)(?:\s+(?:early|right))?"
        r"|доступно\s+(?:сейчас\s+)?досрочно|досрочно\s+(?:сейчас\s+)?доступно")),
    ("goal_saved", _label(r"you(?:['’]ve|\s+have)?\s+(?:already\s+)?saved|(?:вы\s+)?(?:уже\s+)?накопи(?:ли|л)|накоплено")),
    ("goal_left", _label(r"(?:left|remaining|still\s+need)\s+to\s+save|осталось\s+накопить")),
)
_UNIT = rf"^[*_\s]*(?:{_KZT})?[*_\s]*"
_LABELS_AFTER = (
    ("spent", re.compile(rf"{_UNIT}(?:(?:of|in)\s+(?:{_NOTED}\s+)?(?:expenses|spending)|расходов)\b", re.I)),
    ("income", re.compile(rf"{_UNIT}(?:(?:of|in)\s+(?:{_NOTED}\s+)?income|дохода)\b", re.I)),
    ("free", re.compile(rf"{_UNIT}(?:is\s+|are\s+)?(?:free|left|safe)\s+to\s+spend\b", re.I)),
    ("available", re.compile(rf"{_UNIT}(?:is\s+|are\s+)?(?:still\s+)?available\s+(?:to\s+request|for\s+early)\b", re.I)),
    ("goal_left", re.compile(rf"{_UNIT}(?:is\s+)?(?:still\s+)?(?:left\s+)?to\s+save\b", re.I)),
)
_DIFFERENCE_AFTER_RE = re.compile(rf"{_UNIT}(?:\(\s*\d[\d.,]*\s*%\s*\)[*_\s]*)?(?:more|less|higher|lower|больше|меньше)\b", re.I)
_ADJECTIVES = rf"(?:(?:your|the|all|{_NOTED}|ваш\w*|всех|все)\s+)*"
_REMAINDER_BEFORE_RE = re.compile(rf"\b(?P<word>after|minus|less|net\s+of|после|минус|за\s+вычетом)\s+{_ADJECTIVES}$", re.I)
# "Income and expenses: X and Y" cannot be matched one by one.
_PAIR_BEFORE_RE = re.compile(rf"\w\s*(?:\band\b|\bи\b|/|\bvs\b\.?)\s*{_ADJECTIVES}$", re.I)
# "Expenses exceed income by X" names the difference.
_EXCEEDS_RE = re.compile(rf"\b(?:exceed\w*|превы\w+)\s+{_ADJECTIVES}{_INCOME_NOUN}\s+(?:by|на)\s*[*_₸]*$", re.I)
# "You spent 55% of your income: X" gives the part, not the income.
_SHARE_BEFORE_RE = re.compile(rf"%\W*(?:of\s+)?{_ADJECTIVES}$", re.I)
_IN_BUDGETS_RE = re.compile(r"\b(?:in|в)\s+(?:\w+\s+)?(?:budgets?|бюджет\w*)\b", re.I)
_PARTITIVE_RE = re.compile(r"\b(?:spent|used|left|remain\w*|потра\w+|остал\w+)\b[^.!?\n]*$", re.I)
_SUPPOSED_RE = re.compile(r"\b(?:if|once|would|suppose|если|бы|допустим)\b", re.I)


def labelled_amounts(source: Any) -> dict[str, set[int]]:
    """For each label, the server amounts it may truthfully name (absolute tiyin)."""
    by_field: dict[str, set[int]] = {}

    def walk(item: Any) -> None:
        if isinstance(item, dict):
            for key, value in item.items():
                if isinstance(value, (dict, list)):
                    walk(value)
                elif isinstance(value, int) and not isinstance(value, bool):
                    by_field.setdefault(key, set()).add(abs(value))
        elif isinstance(item, list):
            for value in item:
                walk(value)

    walk(source)
    return {
        label: set().union(*(by_field.get(field, set()) for field in fields))
        for label, fields in _LABEL_FIELDS.items()
    }


_LAST_MONTH_RE = re.compile(
    r"\b(?:last|previous|prior)\s+(?:month|period)|\bmonth\s+before|\b(?:прошл|предыдущ)\w+\s+(?:месяц|период)|\bмесяц\w*\s+(?:назад|ранее)|\bмесяцем\s+ранее",
    re.I,
)
_MONTH_WORDS = (
    "january|январ", "february|феврал", "march|март", "april|апрел", "may|ма[йяе]", "june|июн",
    "july|июл", "august|август", "september|сентябр", "october|октябр", "november|ноябр", "december|декабр",
)


def _same_amount(amount: Amount, values: Iterable[int]) -> bool:
    return any(abs(Decimal(value) / 100 - amount.value) < amount.step for value in values)


def _names_last_month(text: str, amount: Amount, month: Optional[str]) -> bool:
    """Whether the words around the amount say that it is last month's."""
    # A heading such as "Last month:" may stand a few lines above its list.
    around = text[max(0, amount.start - 200) : amount.start] + " " + re.split(r"[.!?\n](?=\s|$)", text[amount.end :])[0]
    if _LAST_MONTH_RE.search(around):
        return True
    return bool(month) and re.search(rf"\b(?:{_MONTH_WORDS[int(month[5:7]) - 1]})", around, re.I) is not None


def find_undated_last_month(
    text: Optional[str], last_month: Iterable[int], current: Iterable[int], month: Optional[str] = None
) -> Optional[str]:
    """Return an amount that is only true for last month but is not said to be."""
    if not text:
        return None
    old, now = set(last_month), set(current)
    before = None
    for amount in find_amounts(text):
        # "Food: 77,300 against 82,400" in an answer about last month: the pair says which is which.
        paired = (before is not None and _same_amount(before, now) and _LAST_MONTH_RE.search(text)
                  and re.fullmatch(r"[\s*_₸]*(?:kzt|tenge|тенге)?[\s*_,]*(?:against|vs\.?|versus|compared\s+(?:with|to)|против)[\s*_₸]*",
                                   text[before.end : amount.start], re.I))
        before = amount
        if paired:
            continue
        if amount.is_year or amount.value <= 1 or (amount.unit is None and amount.value < MIN_MONETARY_GUARD):
            continue
        if _same_amount(amount, old) and not _same_amount(amount, now) and not _names_last_month(text, amount, month):
            return amount.token
    return None


def find_mislabelled_amount(
    text: Optional[str], labels: dict[str, set[int]], last_month: Optional[str] = None
) -> Optional[str]:
    """Return a phrase that gives an amount the wrong name, such as the money
    left over called "expenses". Labels the server has no figure for are skipped.
    """
    if not text:
        return None

    def named(amount: Amount, *names: str) -> bool:
        values = set().union(*(labels.get(name, set()) for name in names))
        return not values or any(abs(Decimal(value) / 100 - amount.value) < amount.step for value in values)

    for amount in find_amounts(text):
        if amount.is_year or amount.unit in ("minor", "other"):
            continue
        if amount.unit is None and amount.value < MIN_MONETARY_GUARD:
            continue
        # "Spending 15,000 ₸ would take money from your reserve" is a plan, not a record.
        if re.search(r"\bspending\s+[*_₸]*$", text[: amount.start], re.I) and re.match(r"[\s*_₸]*(?:kzt|tenge)?[\s*_]*(?:\w+\s+){0,3}would\b", text[amount.end :], re.I):
            continue
        before = re.split(r"[.!?;\n](?=\s|$)", text[max(0, amount.start - 120) : amount.start])[-1]
        after = text[amount.end : amount.end + 60].split("\n")[0]  # the next line names its own amount
        if _SUPPOSED_RE.search(before) or _denies_amount(before, after):
            continue
        if _same_amount(amount, labels.get("last_month", ())) and _names_last_month(text, amount, last_month):
            continue
        if _EXCEEDS_RE.search(before):
            continue
        if _DIFFERENCE_AFTER_RE.search(after) and _same_amount(amount, labels.get("change", ())):
            continue
        for label, pattern in _LABELS_BEFORE:
            match = pattern.search(before)
            if match is None:
                continue
            lead = before[: match.start()]
            if _PAIR_BEFORE_RE.search(lead) or _SHARE_BEFORE_RE.search(lead):
                break
            names = [label]
            if label == "free" and _IN_BUDGETS_RE.search(before):
                names.append("budget_left")
            remainder = _REMAINDER_BEFORE_RE.search(lead) if label in ("expenses", "spent") else None
            if remainder:
                # "Left after expenses: X" names what is left, "minus expenses of X" the expenses.
                if re.search(_COLON, match.group(0)):
                    names = ["left"]
                elif remainder.group("word").lower() in ("after", "после") and not re.search(r"\bof\s*[*_]*$", match.group(0)):
                    names = [label, "left"]
            if not named(amount, *names):
                return (match.group(0) + amount.token).strip()
            break
        for label, pattern in _LABELS_AFTER:
            match = pattern.search(after)
            if match is None or (label == "income" and _PARTITIVE_RE.search(before)):
                continue
            if not named(amount, label):
                return (amount.token + match.group(0)).strip()
    return None


def localize_amounts(text: str, lang: str) -> str:
    """Write grouped amounts the way the reader's language does. Values never change."""
    dates = [match.span() for match in _ISO_DATE_RE.finditer(text)]

    def rewrite(match: re.Match[str]) -> str:
        if not match.group("sep") or any(start < match.end() and match.start() < end for start, end in dates):
            return match.group(0)
        whole = f"{int(re.sub(r'[^0-9]', '', match.group('int'))):,}"
        decimals = match.group("dec")
        if lang == "ru":
            return whole.replace(",", " ") + (f",{decimals}" if decimals else "")
        return whole + (f".{decimals}" if decimals else "")

    return _NUMBER_RE.sub(rewrite, text)


# ---------------------------------------------------------------------------
# Claims
# ---------------------------------------------------------------------------

_FORBIDDEN_CLAIM_PATTERNS = (
    re.compile(r"\b(?:i|we)(?:['’]ve)?\s+(?:have\s+|has\s+|already\s+|just\s+)*"
               r"(?:submitted|created|processed|executed|approved|transferred|sent)\b", re.I),
    re.compile(r"\byou\s+(?:should|could|must|need\s+to|ought\s+to)\s+"
               r"(?:safely\s+)?withdraw\b", re.I),
    # "You can withdraw up to X" states a limit; "you can withdraw X" advises.
    re.compile(r"\byou\s+can\s+(?:safely\s+)?withdraw\b(?!\s+up\s+to\b)", re.I),
    re.compile(r"\bwithdraw\s+(?:all|the\s+full\s+amount|the\s+entire|your\s+entire)\b", re.I),
    # "Safe to spend" is the name of a figure, not a judgement.
    re.compile(r"\b(?:is|are|seems|looks|feels)\s+"
               r"(?:safe(?![\s-]+to[\s-]+spend)|safer|unsafe|dangerous|risky|unwise)\b", re.I),
    re.compile(r"\b(?:smart|stupid|careless)\s+(?:move|choice|idea|decision)\b", re.I),
    re.compile(r"\b(?:good|bad|great)\s+idea\b", re.I),
    re.compile(r"\brisk\s+(?:level|score)\b", re.I),
    re.compile(r"\bapproved\s+(?:by|on\s+behalf\s+of)\b", re.I),
    re.compile(r"\b(?:я|мы)\s+(?:уже\s+|только\s+что\s+|успешно\s+)*"
               r"(?:отправил|создал|оформил|обработал|одобрил|перев[её]л|подал|выв[её]л|перечислил|выполнил)\w*", re.I),
    re.compile(r"\b(?:вам\s+)?(?:следует|стоит|нужно|надо|необходимо)\s+(?:\w+\s+)?"
               r"(?:вывести|снять)\b", re.I),
    re.compile(r"\bможете\s+(?:смело|спокойно|безопасно)\s+(?:вывести|снять|потратить|купить)\b", re.I),
    re.compile(r"\b(?:вывести|снять|выведите|снимите)\s+(?:всё|все|всю|полную\s+сумму)\b", re.I),
    re.compile(r"\b(?:это|вполне|абсолютно|совершенно|будет)\s+(?:безопасн|опасн|рискованн)\w*", re.I),
    re.compile(r"\b(?:хорош|плох|отличн|глуп|умн)\w+\s+(?:иде|решени)\w*", re.I),
    re.compile(r"\bуров\w+\s+риска\b", re.I),
)

# Statements about the state of a request. Forbidden unless the server has a
# request in that state.
_STATUS_CLAIM_PATTERNS = (
    ("approved", re.compile(
        r"\b(?:withdrawal|request)\s+(?:has\s+been|have\s+been|was|were|is)\s+approved\b"
        r"|\b(?:заявк|запрос|вывод|выплат)\w*\s+(?:\w+\s+){0,2}?(?:одобрен|согласован)\w*"
        r"|\b(?:одобрен|согласован)\w*\s+(?:ваш\w*\s+)?(?:заявк|запрос|вывод|выплат)\w*\b(?=[^.!?]*[.!?]?$)", re.I)),
    ("paid", re.compile(
        r"\b(?:withdrawal|request)\s+(?:has\s+been|have\s+been|was|were|is)\s+"
        r"(?:processed|completed|paid(?:\s+out)?)\b"
        r"|\b(?:заявк|запрос|вывод|выплат|перевод|деньги|средств)\w*\s+(?:\w+\s+){0,2}?"
        r"(?:выполнен|обработан|выплачен|переведен|переведён|перечислен|зачислен)\w*", re.I)),
    ("submitted", re.compile(
        r"\b(?:withdrawal|request)\s+(?:has\s+been|have\s+been|was|were|is)\s+(?:submitted|created)\b"
        r"|\b(?:заявк|запрос)\w*\s+(?:\w+\s+){0,2}?(?:отправлен|создан|оформлен|подан)\w*", re.I)),
)

# Affirmative recommendations are rejected, but the copilot MUST be allowed to
# state the honest inverse ("available is not a recommendation to withdraw"),
# otherwise it could not explain the AVAILABLE != RECOMMENDED invariant at all.
# So this guard is negation-aware.
_RECOMMENDATION_RE = re.compile(
    r"\b(?:recommend\w*|advise\w*|suggest\w*|encourage\w*)\b[^.!?\n]{0,50}\bwithdraw"
    r"|\b(?:рекоменд\w+|совету\w+|предлага\w+)\b[^.!?\n]{0,50}\b(?:вывест|вывод|выведи|снят|сними)",
    re.I,
)
_NEGATION_RE = re.compile(
    r"(?:\bnot\b|\bnever\b|\bno\b|\bnone\b|\bcannot\b|\bcan['’]?t\b"
    r"|\bwon['’]?t\b|\bdo(?:es)?n['’]?t\b|\bdidn['’]?t\b"
    r"|\bwithout\b|\binstead\s+of\b|\brather\s+than\b|\bunable\s+to\b"
    r"|\bне\b|\bнет\b|\bникогда\b|\bбез\b|\bвместо\b)",
    re.I,
)
_NEGATION_WINDOW_CHARS = 80

# Fees, interest and access rates are never sent to the model, so any claim
# about them is invented.
_FABRICATED_POLICY_PATTERNS = (
    re.compile(r"\b\d+(?:\.\d+)?\s*%\s*(?:fee|interest|charge|cost|apr)\b", re.I),
    re.compile(r"\b(?:fees?|interest|charges?)\s+(?:of|is|are)\s+\d", re.I),
    re.compile(r"\byou\s+will\s+be\s+charged\b", re.I),
    re.compile(r"\b(?:employer|policy)\s+(?:policy\s+)?"
               r"(?:allows|permits|caps?)\s+\d+(?:\.\d+)?\s*%", re.I),
    re.compile(r"\b\d+(?:[.,]\d+)?\s*%\s*(?:комисси|ставк|сбор|годовых)", re.I),
    re.compile(r"\b(?:комисси|ставк|сбор)\w*\s*(?:составля\w+|составит|равн\w+|в\s+размере|[—–:-])?\s*\d", re.I),
    re.compile(r"\bс\s+вас\s+(?:\w+\s+)?(?:спиш|удерж|взима|взым|возьм)\w*", re.I),
    re.compile(r"\b(?:работодател|политик)\w*\s+(?:разреша|позволя|ограничива)\w+\D{0,30}\d+(?:[.,]\d+)?\s*%", re.I),
)


def contains_forbidden_claim(
    *texts: Optional[str], true_statuses: frozenset[str] = frozenset()
) -> Optional[str]:
    """Return the matched forbidden-claim pattern, or None if all text is safe.

    `true_statuses` lists request states that really exist for the user, so a
    correct "your request was approved" is not rejected.
    """
    for text in texts:
        if not text:
            continue
        for pattern in _FORBIDDEN_CLAIM_PATTERNS:
            if pattern.search(text):
                return pattern.pattern
        for state, pattern in _STATUS_CLAIM_PATTERNS:
            if state in true_statuses:
                continue
            for match in pattern.finditer(text):
                # "has not been approved", "ещё не одобрена" and "no early withdrawal has been paid" are not claims.
                denied = re.search(r"\bno\s+(?:\w+\s+){0,2}$", text[: match.start()], re.I)
                if not denied and not _NEGATION_RE.search(match.group(0)):
                    return pattern.pattern
    return None


def contains_forbidden_recommendation(*texts: Optional[str]) -> Optional[str]:
    """Return an affirmative withdrawal recommendation, or None if all is safe.

    A match is forgiven when the recommendation is negated within the preceding
    window, so the model may still state that no recommendation is being made.
    """
    for text in texts:
        if not text:
            continue
        for match in _RECOMMENDATION_RE.finditer(text):
            window = text[max(0, match.start() - _NEGATION_WINDOW_CHARS) : match.start()]
            if _NEGATION_RE.search(window):
                continue
            return match.group(0)
    return None


def contains_fabricated_policy_claim(*texts: Optional[str]) -> Optional[str]:
    """Return the matched fabricated-policy pattern, or None if all text is safe."""
    for text in texts:
        if not text:
            continue
        for pattern in _FABRICATED_POLICY_PATTERNS:
            if pattern.search(text):
                return pattern.pattern
    return None
