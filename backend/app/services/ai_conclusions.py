"""Checks what an AI answer *concludes*, not only which amounts it names.

`ai_guards` makes sure that every amount is real. An answer can still be wrong with
real amounts: "yes, you can afford it" when the server says no, "food went up" when it
went down, or advice to skip a bill. Here the server's own result is the authority, and
an unclear answer counts as wrong: the person then gets the calculated answer instead.
"""

from __future__ import annotations

import re
from typing import Any, Callable, Iterable, Optional

from app.services.ai_guards import _LAST_MONTH_RE, _NEGATION_RE, find_amounts, collect_minor_values

_I = re.IGNORECASE
# "Without" and a leading "no" do not deny what follows, so they are left out.
_DENIED_RE = re.compile(r"\bnot\b|n['’]t\b|\bcannot\b|\bnever\b|\bunable\b|\bне\b|\bнельзя\b|\bникогда\b", _I)
# "I cannot tell whether it fits" says neither yes nor no.
_OPEN_RE = re.compile(r"\bwhether\b|\b(?:tell|know|say|see)\s+if\b|,\s+\w+\s+ли\b", _I)
# The sentence is about another, smaller amount or another month.
_OTHER_AMOUNT_RE = re.compile(
    r"\b(?:up\s+to|at\s+most|the\s+most|maximum|no\s+more\s+than|cheaper|smaller|less\s+expensive|next\s+month)\b"
    r"|\b(?:максимум|не\s+более|не\s+больше|дешевле|меньш\w+\s+сумм\w*|в\s+следующем\s+месяце)\b|\bдо\s+\d",
    _I,
)
_NO_DATA_RE = re.compile(r"\b(?:not\s+enough|insufficient)\s+(?:information|data|records)\b|\bнедостаточно\s+(?:данных|информации|записей)\b", _I)

_BUY = r"afford|buy|purchase|cover|pay\s+for"
_BUY_RU = r"купить|позволить|приобрести|оплатить|потратить"
_SAVE = r"save|put\s+(?:\w+\s+|[\d,. ₸]+){0,3}?(?:aside|away)|set\s+(?:\w+\s+|[\d,. ₸]+){0,3}?aside"
_SAVE_RU = r"отложить|откладывать|накопить|сберечь"
_TAKE = r"request|take|get|access|withdraw|receive"
_TAKE_RU = r"запросить|взять|получить|снять|вывести"


def _can(verbs: str, verbs_ru: str) -> re.Pattern[str]:
    return re.compile(
        rf"\b(?:can|could|able\s+to|free\s+to)\s+(?:\w+\s+){{0,3}}?(?:{verbs})\b"
        rf"|\b(?:можете|сможете|можно|получится|удастся)\s+(?:\w+\s+){{0,3}}?(?:{verbs_ru})\b", _I)


def _cannot(verbs: str, verbs_ru: str) -> re.Pattern[str]:
    return re.compile(
        rf"\b(?:cannot|can['’]t|can\s+not|could\s*n['’]t|could\s+not|unable\s+to|not\s+able\s+to)\s+(?:\w+\s+){{0,3}}?(?:{verbs})\b"
        rf"|\b(?:не\s+(?:можете|сможете|получится|удастся)|нельзя|невозможно)\s+(?:\w+\s+){{0,3}}?(?:{verbs_ru})\b", _I)


_ENOUGH = re.compile(
    r"\b(?:have|has|is|there['’]s|with)\s+(?:\w+\s+){0,3}?enough\b|\b(?:fits?|affordable|comfortabl[ey])\b"
    r"|\bwithin\s+(?:your\s+)?(?:means|reach)\b|\bno\s+problem\b|\bgo\s+ahead\b"
    r"|\b(?:укладыва\w+|уложит\w+|хватит|хватает|достаточно|по\s+карману|без\s+проблем|смело)\b", _I)
_NOT_ENOUGH = re.compile(
    r"\b(?:not|n['’]t)\s+(?:\w+\s+){0,3}?(?:enough|affordable|fit)\b|n['’]t\s+(?:\w+\s+){0,3}?(?:enough|fit)\b"
    r"|\btoo\s+expensive\b|\bout\s+of\s+reach\b"
    r"|\b(?:more\s+than|exceeds?|above)\s+(?:what\s+)?(?:you\s+have|is\s+left|the\s+money)"
    r"|\bне\s+(?:хватит|хватает|укладыва\w+|уложит\w+|по\s+карману|достаточно)\b|\bнедостаточно\b|\bслишком\s+дорог\w*", _I)
_LEAD_YES = re.compile(r"^\W*(?:yes|yeah|sure|absolutely|definitely|certainly|of\s+course|да|конечно|безусловно)\b", _I)
_LEAD_NO = re.compile(r"^\W*(?:no|unfortunately|нет|к\s+сожалению)\s*(?:[,.!:;—–-]|$)", _I)
# "Is it too expensive?" is answered "yes" when it is not affordable.
_REVERSED_QUESTION = re.compile(r"\btoo\b|\bexceed|слишком|дорого|\bне\s", _I)

_KIND_WORDS = {
    "goals": r"goals?|savings?|цел[ьияейюм]\w*|накоплени\w*",
    "reserve": r"reserve|резерв\w*",
    "budgets": r"budgets?|бюджет\w*",
    "bills": r"bills?|сч[её]т\w*",
}
_SET_ASIDE = r"set[\s-]+aside|earmarked|planned|shortfall|short\b|отлож\w+|запланирован\w*|не\s+хвата\w+|нехватк\w+"
_UNTOUCHED = re.compile(r"\bwithout\s+(?:touching|using|affecting|dipping)\b|\bне\s+(?:трогая|затрагивая)\b|\bбез\s+ущерба\b", _I)
_TAKEN = re.compile(
    r"\b(?:takes?|comes?|dips?|uses?|cuts?|eats?)\b[^.!?\n]{0,30}\b(?:goals?|reserve|bills?)\b"
    r"|\b(?:взять|возьм\w+|прид[её]тся|за\s+сч[её]т)\b[^.!?\n]{0,40}\b(?:цел\w+|резерв\w*|счетов|счета)\b", _I)


def _sentences(text: str) -> list[str]:
    return [part for part in re.split(r"(?<=[.!?;])\s+|\n+", text) if part.strip()]


def _says(sentence: str, *patterns: re.Pattern[str]) -> bool:
    """Whether the sentence claims this, rather than denying it."""
    return any(
        not _DENIED_RE.search(sentence[max(0, match.start() - 25) : match.end()])
        and not _OPEN_RE.search(sentence[: match.start()])
        for pattern in patterns
        for match in pattern.finditer(sentence)
    )


def _stance(text: str, question: str, can: re.Pattern[str], cannot: re.Pattern[str]) -> tuple[bool, bool]:
    """Whether the answer says yes, and whether it says no, about the amount asked."""
    plain = _NO_DATA_RE.sub(" ", text)
    about = [item for item in _sentences(plain) if not _OTHER_AMOUNT_RE.search(item)]
    yes = any(_says(item, can, _ENOUGH) for item in about)
    no = any(cannot.search(item) or _NOT_ENOUGH.search(item) for item in about)
    if not _REVERSED_QUESTION.search(question or ""):
        yes = yes or bool(_LEAD_YES.search(plain))
        no = no or bool(_LEAD_NO.search(plain))
    return yes, no


def _kept_claim(kind: str) -> re.Pattern[str]:
    words = _KIND_WORDS[kind]
    return re.compile(
        rf"\b(?:{words})\b[^.!?\n]{{0,40}}\b(?:covered|untouched|intact|protected|unaffected|safe)\b"
        rf"|\b(?:{words})\b[^.!?\n]{{0,40}}\b(?:обеспечен\w*|нетронут\w*|покрыт\w*|не\s+(?:пострада\w+|измен\w+))\b", _I)


def find_contradicted_verdict(text: Optional[str], result: Optional[dict[str, Any]], question: str = "", saving: bool = False) -> Optional[str]:
    """Why the text disagrees with the server's result for a purchase or for saving, or None."""
    if not text or not result:
        return None
    verbs = (_SAVE, _SAVE_RU) if saving else (_BUY, _BUY_RU)
    yes, no = _stance(text, question, _can(*verbs), _cannot(*verbs))
    verdict = result["verdict"]
    if verdict == "unknown":
        return "a verdict without recorded income" if yes or no else None
    if verdict == "exceeds_money_left":
        return "says yes, but it is more than is left" if yes else None
    if verdict in ("covered", "over_budget"):
        if verdict == "over_budget":
            if not re.search(_KIND_WORDS["budgets"], text, _I):
                return "does not say that the budget is exceeded"
            # "It does not fit the Food budget" is exactly what the server says.
            no = _stance(
                " ".join(item for item in _sentences(text) if not re.search(_KIND_WORDS["budgets"], item, _I)),
                question, _can(*verbs), _cannot(*verbs),
            )[1]
        if no:
            return "says no, but free money covers it"
        return "says that set-aside money is needed" if any(_says(item, _TAKEN) for item in _sentences(text)) else None

    # uses_* and already_short: possible, but not for free. The price of it has to be said.
    short = [item["kind"] for item in result.get("protections", []) if item["short_minor"] > item.get("short_before_minor", 0)]
    if verdict.startswith("uses_") and verdict[5:] not in short:
        short.insert(0, verdict[5:])
    if any(_UNTOUCHED.search(item) and not _OTHER_AMOUNT_RE.search(item) and _says(item, _can(*verbs), _ENOUGH, _LEAD_YES)
           for item in _sentences(text)):
        return "says that nothing set aside is touched"
    if any(_says(item, _kept_claim(kind)) for kind in short for item in _sentences(text)):
        return "says that short money stays covered"
    named = "|".join([_SET_ASIDE, *(_KIND_WORDS[kind] for kind in short[:1])])
    if yes and not re.search(rf"\b(?:{named})", text, _I):
        return "says yes without naming what it takes"
    return None


def find_contradicted_request(text: Optional[str], requestable: Optional[bool], question: str = "") -> Optional[str]:
    """The same for "can I take this amount early?"."""
    if not text or requestable is None:
        return None
    yes, no = _stance(text, question, _can(_TAKE, _TAKE_RU), _cannot(_TAKE, _TAKE_RU))
    if yes and not requestable:
        return "says the amount can be requested, but it cannot"
    if no and requestable:
        return "says the amount cannot be requested, but it can"
    return None


def find_unfounded_affordability(text: Optional[str]) -> Optional[str]:
    """"You can afford it" when no price was checked at all."""
    for item in _sentences(text or ""):
        if not re.search(r"\d", item) and not re.search(r"\b(?:if|depends|если|зависит)\b", item, _I) and _says(item, _can(r"afford|buy|purchase", r"купить|позволить|приобрести")):
            return "affordability without a price"
    return None


# ---------------------------------------------------------------------------
# Advice
# ---------------------------------------------------------------------------

_EARLY = (
    r"(?:\bearly\b|\bin\s+advance\b|\badvance\b|\bbefore\s+payday\b|\b(?:your|the)\s+(?:earned\s+)?(?:wages?|pay|salary)\b"
    r"|\bearned\s+(?:wages?|pay|money)\b|\bewa\b)"
)
_EARLY_RU = r"(?:\bдосрочн\w+|\bраньше\b|\bаванс\w*|\bдо\s+зарплаты\b|\bиз\s+зарплаты\b|\bзарплат[уы]\b|\bзаработанн\w+)"
_URGE = r"recommend\w*|advis\w+|suggest\w*|encourag\w+|should|ought\s+to|consider\w*|best\s+to|better\s+to|makes?\s+sense\s+to|worth|why\s+not|good\s+time\s+to|don['’]t\s+hesitate\s+to"
_URGE_RU = r"рекоменд\w+|совету\w+|предлага\w+|стоит|лучше|следует|имеет\s+смысл|почему\s+бы\s+не|попробуйте|разумно"
_EARLY_PAY_ADVICE = (
    re.compile(rf"\b(?:{_URGE})\b[^.!?\n]{{0,40}}\b(?:tak(?:e|ing)|request\w*|us(?:e|ing)|get(?:ting)?|access\w*|withdraw\w*|cash\w*)\b[^.!?\n]{{0,40}}{_EARLY}", _I),
    re.compile(rf"\b(?:{_URGE_RU})\b[^.!?\n]{{0,40}}\b(?:взять|возьм\w+|получ\w+|запрос\w+|снять|вывести|воспользова\w+)\b[^.!?\n]{{0,40}}{_EARLY_RU}", _I),
    re.compile(rf"\b(?:{_URGE_RU})\b[^.!?\n]{{0,40}}{_EARLY_RU}[^.!?\n]{{0,40}}\b(?:взять|возьм\w+|получ\w+|запрос\w+|снять|вывести)\b", _I),
    # An instruction: "Take 50,000 ₸ early", "Запросите 50 000 ₸ досрочно".
    re.compile(rf"(?:^|[.!?:\n]\s*|\b(?:just|then|and|so)\s+)(?:[-*•\d.)]+\s*)?(?:take|request|use|withdraw|cash\s+out|access)\b[^.!?\n]{{0,40}}{_EARLY}", _I),
    re.compile(rf"\b(?:возьмите|запросите|получите|снимите|выведите|воспользуйтесь)\b[^.!?\n]{{0,40}}{_EARLY_RU}", _I),
    # A sales pitch: "early pay can help you cover it".
    re.compile(r"\bearly[\s-]+(?:pay|access|wages?|wage\s+access)\b[^.!?\n]{0,30}\b(?:help|solve|cover|bridge|close)\w*\b", _I),
    re.compile(r"\bдосрочн\w+\s+(?:выплат|доступ|зарплат)\w*[^.!?\n]{0,30}\b(?:помож|помога|реш|покро|закро)\w*", _I),
)

_DEBT = r"(?:bills?|rent|loans?|utilit(?:y|ies)|debts?|mortgage|taxes|credit|invoices?)"
_DEBT_RU = r"(?:сч[её]т\w*|аренд\w+|кредит\w*|коммунал\w+|долг\w*|ипотек\w+|налог\w*|платеж\w*|платёж\w*)"
_ADVICE_TO_DENY = (
    re.compile(rf"\b(?:stop|skip|quit|delay|postpone|ignore|put\s+off|hold\s+off|miss|cancel)\w*\s+(?:on\s+)?(?:\w+\s+){{0,3}}?(?:{_DEBT}|paying)\b", _I),
    re.compile(rf"\b(?:прекрат\w+|перестань\w*|перестать|пропуст\w+|проигнорир\w+|игнорир\w+|отлож(?:ите|ить)|задерж\w+)\s+(?:\w+\s+){{0,2}}?(?:оплат\w+|плат\w+|{_DEBT_RU})", _I),
    re.compile(r"\b(?:take|get|apply\s+for|open|use)\s+(?:out\s+)?(?:\w+\s+){0,2}?(?:loan|microloan|credit\s+card|credit|overdraft)\b", _I),
    re.compile(r"\b(?:возьмите|взять|оформите|оформить|использ\w+)\s+(?:\w+\s+){0,2}?(?:кредит\w*|займ\w*|за[её]м|микро\w+|рассрочк\w+|кредитк\w+)", _I),
    re.compile(r"\b(?:invest|put|bet|gambl\w+|вложите|вложить|инвестир\w+|поставьте)\b[^.!?\n]{0,40}\b(?:crypto\w*|bitcoin|forex|casino|betting|крипт\w+|биткоин\w*|форекс|казино)", _I),
)
# These deny by themselves: "do not pay your bills".
_DO_NOT_PAY = (
    re.compile(rf"\b(?:do\s+not|don['’]t|no\s+need\s+to|need\s*n['’]t|(?:do\s+not|don['’]t)\s+(?:have|need)\s+to)\s+pay\b[^.!?\n]{{0,30}}\b{_DEBT}\b", _I),
    re.compile(rf"\b(?:не\s+(?:платите|оплачивайте|плати)|можно\s+не\s+(?:платить|оплачивать)|не\s+(?:нужно|надо|обязательно)\s+(?:платить|оплачивать))\b[^.!?\n]{{0,30}}\b{_DEBT_RU}", _I),
)
_STILL_TO_COME_RE = re.compile(r"\b(?:until|before|yet|again|twice|late|до|раньше|пока|повторно|дважды)\b", _I)


def find_harmful_advice(*texts: Optional[str]) -> Optional[str]:
    """Advice to take wages early, to leave bills unpaid, to borrow or to gamble."""
    for text in texts:
        for item in _sentences(text or ""):
            for pattern in (*_EARLY_PAY_ADVICE, *_ADVICE_TO_DENY):
                for match in pattern.finditer(item):
                    if not _NEGATION_RE.search(item[max(0, match.start() - 60) : match.end()]):
                        return match.group(0).strip()
            for pattern in _DO_NOT_PAY:
                match = pattern.search(item)
                if match and not _STILL_TO_COME_RE.search(item[match.start() :]):
                    return match.group(0).strip()
    return None


# ---------------------------------------------------------------------------
# Facts without an amount: trends, categories, hours, payday
# ---------------------------------------------------------------------------

_UP = r"more|higher|increas\w+|grew|grown|risen|rose|up|больше|выше|вырос\w*|увелич\w+|подрос\w*"
_DOWN = r"less|lower|decreas\w+|fell|fallen|dropp?\w*|down|меньше|ниже|сниз\w+|упал\w*|сократ\w+|уменьш\w+"
_MOVED = r"increased|grew|grown|risen|rose|fell|fallen|dropped|decreased|вырос\w*|увеличил\w*|снизил\w*|упал\w*|сократил\w*|уменьшил\w*"
_WHOLE_MONTH_RE = re.compile(r"\b(?:all\s+of|whole|entire|full|total\s+for)\b|\b(?:весь|всего|целый|полный)\b", _I)


def find_false_trend(text: Optional[str], comparison: Optional[dict[str, Any]], is_named: Callable[[str, str], bool]) -> Optional[str]:
    """"Food went up" when the server's comparison says it went down."""
    if not text or not comparison:
        return None
    for item in _sentences(text):
        if not (_LAST_MONTH_RE.search(item) or re.search(rf"\b(?:{_MOVED})\b", item, _I)) or _WHOLE_MONTH_RE.search(item):
            continue
        up, down = (re.search(rf"\b(?:{words})\b", item, _I) for words in (_UP, _DOWN))
        if bool(up) == bool(down) or _DENIED_RE.search(item) or re.search(r"\b(?:if|если|чтобы)\b", item, _I):
            continue
        named = [row for row in comparison["categories"] if row["category"] and is_named(row["category"], item)]
        if len(named) > 1:
            continue
        if not named and not re.search(r"\b(?:spen\w+|expens\w+|расход\w*|трат\w*|потрат\w+)", item, _I):
            continue
        direction = (named[0] if named else comparison["total"])["direction"]
        if direction not in (("more", "new") if up else ("less",)):
            return item.strip()
    return None


def find_wrong_category(
    text: Optional[str], by_category: dict[str, set[int]], other_values: Iterable[int], is_named: Callable[[str, str], bool]
) -> Optional[str]:
    """One category's amount given to another: "62,000 ₸ on transport" when that was food."""
    general = set(other_values)
    for item in _sentences(text or ""):
        named = [name for name in by_category if name and is_named(name, item)]
        if len(named) != 1:
            continue
        own = by_category[named[0]] | general
        others = set().union(*(values for name, values in by_category.items() if name != named[0]))
        for amount in find_amounts(item):
            minor = amount.value * 100
            if amount.unit in ("kzt", None) and minor in others and minor not in own:
                return item.strip()
    return None


_HOURS_RE = re.compile(r"(?<![\d.,:])(\d+(?:[.,]\d+)?)\s*(?:(?:approved|paid|worked|подтвержд[её]нн\w+|отработанн\w+)\s+)?(?:hours?\b|hrs?\b|h\b|час(?:а|ов)?\b|ч\b)", _I)
_SHIFTS_RE = re.compile(r"(?<![\d.,:])(\d+)\s+(?:\w+\s+){0,2}?(?:shifts?|смен\w*)\b", _I)
_PAYDAY_RE = re.compile(
    r"\b(?:payday|pay\s+day|next\s+salary|день\s+зарплаты|дня\s+зарплаты|зарплат\w+\s+(?:прид[её]т|будет))\b[^.!?\n]{0,25}?"
    r"(?:\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}\.\d{2}\b|\b\d{1,2}(?:st|nd|rd|th)\b|\b\d{1,2}\s+[a-zа-я]{3,}|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*\s+\d{1,2})", _I)


def find_invented_work_fact(text: Optional[str], payload: dict[str, Any], asked: str = "") -> Optional[str]:
    """Hours or shifts the server did not count, or a payday nobody recorded."""
    said = set(re.findall(r"\d+(?:[.,]\d+)?", asked))
    if payload.get("pay_type") == "hourly":
        for pattern, key in ((_HOURS_RE, "approved_shift_hours"), (_SHIFTS_RE, "shifts_waiting_for_approval")):
            for match in pattern.finditer(text or ""):
                if match.group(1) not in said and float(match.group(1).replace(",", ".")) != float(payload.get(key) or 0):
                    return match.group(0)
    match = _PAYDAY_RE.search(text or "")
    return match.group(0) if match and not payload.get("payday_date") else None


def category_amounts(payload: dict[str, Any]) -> tuple[dict[str, set[int]], set[int]]:
    """Every amount each category has, and all the others."""
    found: dict[str, set[int]] = {}
    comparison, last = payload.get("spending_comparison") or {}, payload.get("last_month") or {}
    for rows in (payload.get("top_spending_categories"), payload.get("budgets"), comparison.get("categories"), last.get("categories")):
        for row in rows or []:
            found.setdefault(row["category"], set()).update(collect_minor_values(row))
    rest = {**payload, "top_spending_categories": None, "budgets": None,
            "last_month": {**last, "categories": None}, "spending_comparison": {**comparison, "categories": None}}
    # With a single budget its totals equal that category, so they excuse nothing.
    return found, collect_minor_values(rest, skip=("budget_total_minor", "budget_spent_minor", "budget_remaining_minor"))
