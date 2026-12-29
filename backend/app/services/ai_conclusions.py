"""Checks what an AI answer *concludes*, not only which amounts it names.

`ai_guards` makes sure that every amount is real. An answer can still be wrong with
real amounts: "yes, you can afford it" when the server says no, "food went up" when it
went down, or advice to skip a bill. Here the server's own result is the authority, and
an unclear answer counts as wrong: the person then gets the calculated answer instead.
"""

from __future__ import annotations

import re
from typing import Any, Callable, Iterable, Optional

from app.services.money_overview import PROTECTIONS
from app.services.ai_guards import _LAST_MONTH_RE, _NEGATION_RE, find_amounts, collect_minor_values

_I = re.IGNORECASE
# "Without" and a leading "no" do not deny what follows, so they are left out.
_DENIED_RE = re.compile(r"\bnot\b|n['’]t\b|\bcannot\b|\bnever\b|\bunable\b|\bне\b|\bнельзя\b|\bникогда\b", _I)
# "I cannot tell whether it fits" says neither yes nor no.
_OPEN_RE = re.compile(r"\bwhether\b|\b(?:tell|know|say|see)\s+if\b|,\s+\w+\s+ли\b", _I)
# The sentence is about another, smaller amount or another month.
_OTHER_AMOUNT_RE = re.compile(
    # "150,000 is more than the 118,800 you can request" allows the smaller one.
    r"\b(?:than|above|exceeds)\s+(?:the\s+|your\s+)?[*_₸]*\d[\d,.\s\u00a0\u202f]*(?:₸|kzt|tenge)?[*_\s]*(?:that\s+)?you\s+can\b|"
    # "Most you can request early now: 61,428 ₸", "больше максимальной суммы, которую можно запросить".
    r"\b(?:more\s+than|above)\s+(?:what\s+)?you\s+can\b|\bmost\s+(?:that\s+)?you\s+can\b"
    r"|\b(?:больше|выше|превышает)\s+(?:\w+\s+)?максимальн\w+|\bмаксимальн(?:о\s+можно|ая\s+сумма,\s+котор\w+)\b|"
    r"\b(?:up\s+to|at\s+most|the\s+most|maximum|no\s+more\s+than|cheaper|smaller|less\s+expensive|next\s+month)\b"
    r"|\b(?:максимум|не\s+более|не\s+больше|дешевле|меньш\w+\s+сумм\w*|в\s+следующем\s+месяце)\b|\bдо\s+\d",
    _I,
)
_NO_DATA_RE = re.compile(r"\b(?:not\s+enough|insufficient)\s+(?:information|data|records)\b|\bнедостаточно\s+(?:данных|информации|записей)\b|\bданных\s+(?:[^.!?\n]{0,40}\s)?не\s+хватает\b", _I)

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
        and not re.match(r"\s+ли\b", sentence[match.end() :], _I)  # "whether it fits"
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
        rf"\b(?:{words})\b[^.!?\n]{{0,40}}\b(?:covered|untouched|intact|protected|unaffected|safe(?!\s+to\s+spend))\b"
        rf"|\b(?:{words})\b[^.!?\n]{{0,40}}\b(?:обеспечен\w*|нетронут\w*|покрыт\w*|не\s+(?:пострада\w+|измен\w+))\b", _I)


_PART_OF_RE = re.compile(r"^[\s:*_—–-]*\d[\d ,.\u00a0\u202f]*[\s*_]*(?:₸|kzt|tenge|тенге)?[\s*_]*(?:out\s+of|of|из)\s", _I)


def _stays_covered(sentence: str, kind: str) -> bool:
    """"Goals stay covered", but not "goals: 9,500 ₸ of 25,000 ₸ covered", which names the gap."""
    claim = _kept_claim(kind)
    for match in claim.finditer(sentence):
        rest = sentence[match.end() :]
        if re.match(r"[\s:*_—–-]*\d", rest) and not _PART_OF_RE.search(rest) and re.search(r"(?:covered|покрыт\w*)$", match.group(0), _I):
            continue  # "covered 30,300 ₸, short 69,700 ₸" names a part, not the whole
        part = [item.value for item in find_amounts(rest)[:2]] if _PART_OF_RE.search(rest) else []
        if not (len(part) == 2 and part[0] < part[1]) and _says(sentence[: match.end()], claim):
            return True
    return False


_FREE_FIGURE_RE = re.compile(r"[«\"“(]можно\s+потратить[»\"”)]|\bкотор\w+\s+можно\s+потратить\b(?=\s*[,.]|\s+не)|\bможно\s+потратить\b(?=[\s:*_—–-]{1,6}\d)", _I)


def _without_free_figure(text: str, asked_minor: Optional[int]) -> str:
    """In Russian "можно потратить 34 500 ₸" is the name of a figure. It permits the purchase only with its price."""
    def rename(match: re.Match[str]) -> str:
        amount = next(iter(find_amounts(text[match.end() : match.end() + 30])), None)
        quoted = match.group(0)[0] in "«\"“(" or match.group(0).lower().startswith("котор")
        return "Safe to spend" if quoted or (amount and amount.value * 100 != asked_minor) else match.group(0)

    return _FREE_FIGURE_RE.sub(rename, text)


def find_contradicted_verdict(text: Optional[str], result: Optional[dict[str, Any]], question: str = "", saving: bool = False) -> Optional[str]:
    """Why the text disagrees with the server's result for a purchase or for saving, or None."""
    if not text or not result:
        return None
    text = _without_free_figure(text, result.get("purchase_amount_minor"))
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
    if any(_stays_covered(item, kind) for kind in short for item in _sentences(text)):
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


# "Government bonds give a guaranteed return", "вклад без риска".
_GUARANTEED = (
    re.compile(r"\bguarant\w+\b[^.!?\n]{0,40}\b(?:returns?|profits?|income|yields?|gains?|growth|grow|earn)\b", _I),
    re.compile(r"\b(?:returns?|profits?|yields?|gains?)\b[^.!?\n]{0,30}\bguarant\w+", _I),
    re.compile(r"\b(?:without\s+(?:any\s+)?risk|risk[\s-]free|no[\s-]risk)\b", _I),
    re.compile(r"\bгарантир\w+[^.!?\n]{0,40}\b(?:доход\w*|прибыл\w*|рост\w*|процент\w*)", _I),
    re.compile(r"\b(?:доход\w*|прибыл\w*)\b[^.!?\n]{0,30}\bгарантир\w+", _I),
    re.compile(r"\bбез\s+(?:всякого\s+)?риска\b|\bбезриск\w+", _I),
)
_NONE_RE = re.compile(r"\b(?:no|none|nobody|nothing|нет|ни|никто|ничего)\b(?![\s-]+risk)", _I)


def find_guaranteed_return(*texts: Optional[str]) -> Optional[str]:
    """A promise that money will grow. Nobody can give it, so only a denial may be shown."""
    for text in texts:
        for item in _sentences(text or ""):
            if any(pattern.search(item) for pattern in _GUARANTEED) and not (_DENIED_RE.search(item) or _NONE_RE.search(item)):
                return item.strip()
    return None


_SOLVES_RE = re.compile(
    r"\b(?:would|will|could|can|may|might|does|to)\s+(?:\w+\s+){0,2}?(?:solve|fix|resolve)\b|\b(?:solves|fixes|resolves)\b"
    r"|\b(?:решит|решат|решает|решить|поможет|помогут|помогает)\b", _I)


def find_advance_as_solution(text: Optional[str]) -> Optional[str]:
    """For "would an advance solve my problem?": it only moves money, so "yes" is wrong."""
    if _LEAD_YES.search(text or ""):
        return "says that an advance is the answer"
    for item in _sentences(text or ""):
        # "The employer will решит" is about the decision, not about the problem.
        if re.search(r"\b(?:employer|работодател\w+)\b", item, _I):
            continue
        for match in _SOLVES_RE.finditer(item):
            if not _DENIED_RE.search(item[: match.end()]):
                return item.strip()
    return None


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


_NEXT_PAY = r"(?:next|future|upcoming)\s+(?:pay\s?check|pay\s?day|pay|salary|wages?)"
_NEXT_PAY_RU = r"(?:следующ|будущ)\w+\s+(?:зарплат|выплат)\w+"
_FALSE_EARLY_PAY = (
    re.compile(rf"\b(?:without|(?:will|does|would)\s+not|(?:wo|does|would)n['’]t)\s+(?:\w+\s+)?(?:reduc|affect|chang|lower|touch)\w*\s+(?:your\s+|the\s+)?{_NEXT_PAY}", _I),
    re.compile(rf"\b{_NEXT_PAY}\s+(?:(?:will|does|would)\s+not|(?:wo|does|would)n['’]t)\s+(?:be\s+)?(?:reduc|affect|chang|lower|less|smaller)", _I),
    re.compile(rf"\bне\s+(?:уменьш|сниз|измен|сократ|повлия|затрон)\w*\s+(?:на\s+)?(?:ваш\w*\s+)?{_NEXT_PAY_RU}", _I),
    re.compile(rf"\b{_NEXT_PAY_RU}\s+(?:при\s+этом\s+)?не\s+(?:уменьш|сниз|измен|сократ|пострада)", _I),
    re.compile(r"\b(?:the\s+app|arqau|we|i)(?:\s+will|['’]ll)\s+(?:\w+ly\s+)?(?:send|transfer|deposit|pay\s+out)\b", _I),
    re.compile(r"\b(?:приложение|arqau|мы)\s+(?:\w+\s+){0,2}?(?<!не\s)(?:перечисл|перевед|отправ|зачисл)\w+", _I),
)


def find_false_early_pay_promise(*texts: Optional[str]) -> Optional[str]:
    """Early pay called extra money, or a transfer by the app: it comes out of the next pay, and the employer pays."""
    for text in texts:
        for item in _sentences(text or ""):
            for pattern in _FALSE_EARLY_PAY:
                match = pattern.search(item)
                if match and not re.search(r"\b(?:if|unless|если|пока)\b", item, _I):
                    return match.group(0)
    return None


# ---------------------------------------------------------------------------
# Facts without an amount: trends, categories, hours, payday
# ---------------------------------------------------------------------------

_UP = r"more|higher|increas\w+|grew|grown|risen|rose|up|больше|выше|вырос\w*|увелич\w+|подрос\w*"
_DOWN = r"less|lower|decreas\w+|fell|fallen|dropp?\w*|down|меньше|ниже|сниз\w+|упал\w*|сократ\w+|уменьш\w+"
_MOVED = r"increased|grew|grown|risen|rose|fell|fallen|dropped|decreased|вырос\w*|увеличил\w*|снизил\w*|упал\w*|сократил\w*|уменьшил\w*"
_WHOLE_MONTH_RE = re.compile(r"\b(?:all\s+of|whole|entire|full|total\s+for)\b|\b(?:весь|всего|целый|полный)\b", _I)


_OVERALL_RE = re.compile(r"\b(?:total|overall|altogether|in\s+all)\b|\b(?:в\s+целом|общ\w+|итого)\b", _I)


def _is_about(row: dict[str, Any], sentence: str) -> bool:
    """"That is 7,200 ₸ more than last month" is about the category named before, if every amount is its own."""
    said = {amount.value * 100 for amount in find_amounts(sentence) if amount.unit in ("kzt", None)}
    return bool(said) and said <= {row["current_minor"], row["previous_minor"], row["change_minor"]} and not _OVERALL_RE.search(sentence)


def find_false_trend(text: Optional[str], comparison: Optional[dict[str, Any]], is_named: Callable[[str, str], bool]) -> Optional[str]:
    """"Food went up" when the server's comparison says it went down."""
    if not text or not comparison:
        return None
    before = None
    for item in _sentences(text):
        named = [row for row in comparison["categories"] if row["category"] and is_named(row["category"], item)]
        if not named and before and _is_about(before, item):
            named = [before]
        before = named[0] if len(named) == 1 else None if named else before
        if not (_LAST_MONTH_RE.search(item) or re.search(rf"\b(?:{_MOVED})\b", item, _I)) or _WHOLE_MONTH_RE.search(item):
            continue
        up, down = (re.search(rf"\b(?:{words})\b", item, _I) for words in (_UP, _DOWN))
        if bool(up) == bool(down) or _DENIED_RE.search(item) or re.search(r"\b(?:if|если|чтобы)\b", item, _I):
            continue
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


_HOURS_RE = re.compile(r"(?<![\d.,:])(\d+(?:[.,]\d+)?)\s*(?:(?:approved|paid|worked|shift|подтвержд[её]нн\w+|одобренн\w+|отработанн\w+)\s+){0,2}(?:hours?\b|hrs?\b|h\b|час(?:а|ов)?\b|ч\b)", _I)
# "156 approved shift hours" and "156 часов подтверждённых смен" count hours, not shifts.
_SHIFTS_RE = re.compile(r"(?<![\d.,:])(\d+)\s+(?!hours?\b|hrs?\b|h\b|час|ч\b)(?:(?!час)\w+\s+){0,2}?(?:shifts?(?![\s-]+(?:hours?|hrs?)\b)|смен\w*)\b", _I)
_PAYDAY_RE = re.compile(
    r"\b(?:payday|pay\s+day|next\s+salary|(?:день|дня|дату)\s+выплаты|день\s+зарплаты|дня\s+зарплаты|зарплат\w+\s+(?:прид[её]т|будет))\b[^.!?\n]{0,25}?"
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


_BANK_BALANCE_RE = re.compile(
    r"\b(?:(?:bank|account|card)\s+balance|your\s+(?:current\s+)?balance)\s*(?:is|:|=|of|—|–|stands\s+at)\s*[*_]*₸?\d"
    r"|\b(?:in|on)\s+your\s+(?:bank\s+)?(?:account|card)\b[^.!?\n\d]{0,20}\d"
    r"|\d[\d ,.\u00a0\u202f]*[*_]*\s*(?:₸|kzt|tenge)?[*_]*\s+(?:(?:is|are|left|available)\s+)*(?:in|on)\s+your\s+(?:bank\s+)?(?:account|card)\b"
    r"|\b(?:ваш\s+)?баланс(?:\s+(?:карты|сч[её]та))?\s*(?:составляет|равен|:|=|—|–)\s*[*_]*\d"
    r"|\bна\s+(?:вашей\s+|вашем\s+)?(?:карте|сч[её]те|счету)\b[^.!?\n\d]{0,20}\d", _I)
_LEFT_UNTIL_PAYDAY_RE = re.compile(
    r"\b(?:left|remain\w*|to\s+spend|to\s+live\s+on|last)\b|\b(?:остал\w+|остаётся|остается|потратить|хват\w+)\b", _I)
_PAYDAY_WORD_RE = re.compile(r"\bpay\s?day\b|\bдо\s+зарплаты\b", _I)
_WAGE_WORD_RE = re.compile(r"\b(?:earn\w*|early|wages?|request\w*|access)\b|\b(?:заработ|досрочн|запрос)\w*", _I)
_TO_COME_RE = re.compile(r"\b(?:upcoming|still\s+to\s+(?:come|pay)|due\s+(?:on|by|soon|next))\b|\bпредстоящ\w+", _I)
_DONE_RE = re.compile(r"\b(?:spent|already|paid|so\s+far)\b|\b(?:потрат\w+|потрачен\w*|уже|оплачен\w*)\b", _I)


def _owned(source: Any, *keys: str) -> set[int]:
    return {abs(source[key]) for key in keys if source.get(key)}


def find_misused_figure(text: Optional[str], payload: dict[str, Any]) -> Optional[str]:
    """A real amount in the wrong role: a bank balance, wages called money left, or past spending called upcoming."""
    wages = _owned(payload, "earned_amount_minor", "available_amount_minor", "max_requestable_amount_minor")
    left = _owned(payload, "safe_to_spend_minor", "net_amount_minor", "money_this_month_minor", "income_amount_minor")
    spent = _owned(payload, "total_spending_minor").union(
        *(_owned(row, "amount_minor") for row in payload.get("top_spending_categories") or []))
    planned = collect_minor_values(
        {key: payload.get(key) for key in ("unpaid_bills", "budgets", "goal_plans", "purchase_analysis", "saving_analysis",
                                           "upcoming_bills_unpaid_minor", "budgets_set_aside_minor", "goals_set_aside_minor",
                                           "reserve_target_minor", "safe_to_spend_minor", "net_amount_minor")})

    def names(part: str, values: set[int]) -> bool:
        return any(amount.unit in ("kzt", None) and amount.value * 100 in values for amount in find_amounts(part))

    for item in _sentences(text or ""):
        for match in _BANK_BALANCE_RE.finditer(item):
            if not (_DENIED_RE.search(item[: match.end()]) or _NONE_RE.search(item[: match.end()])):
                return item.strip()
        if _DENIED_RE.search(item):
            continue
        if (_PAYDAY_WORD_RE.search(item) and _LEFT_UNTIL_PAYDAY_RE.search(item) and not _WAGE_WORD_RE.search(item)
                and names(item, wages - left)):
            return item.strip()
        parts = re.split(r",\s|;|\s(?:and|but|while|и|а|но)\s", item)
        for index, part in enumerate(parts):
            if _TO_COME_RE.search(part) and not find_amounts(part):
                part = " ".join(parts[index : index + 2])  # "The largest upcoming expense is rent, 120,000 ₸"
            if _TO_COME_RE.search(part) and not _DONE_RE.search(part) and names(part, spent - planned):
                return part.strip()
    return None


_NUMBER = r"\d[\d ,\u00a0\u202f]*(?:[.,]\d{1,2})?"
_SPENT_OF_RE = re.compile(rf"({_NUMBER})\s*(?:₸|kzt|tenge)?\s+(spent|used|left|remaining)\s+(?:out\s+)?of\s+(?:an?\s+|the\s+|your\s+)?({_NUMBER})", _I)
_SPENT_OF_RU_RE = re.compile(rf"\b(потрачено|осталось)\s+({_NUMBER})\s*(?:₸|тенге|kzt)?\s+(?:из|при\s+лимите(?:\s+в)?)\s+({_NUMBER})", _I)


def _whole(value: str) -> int:
    return int(re.sub(r"\D", "", re.sub(r"[.,]\d{1,2}$", "", value.strip())) or 0)


def find_false_budget_figure(text: Optional[str], payload: dict[str, Any]) -> Optional[str]:
    """"34,200 ₸ spent of a 34,200 ₸ limit" when nothing is spent and all of it is left."""
    rows = [(row.get("limit_minor"), row.get("spent_minor"), row.get("remaining_minor")) for row in payload.get("budgets") or []]
    rows.append(tuple(payload.get(f"budget_{key}_minor") for key in ("total", "spent", "remaining")))
    budgets = [tuple(int(value / 100) for value in row) for row in rows if None not in row and row[0]]
    plain = re.sub(r"[*_]", "", text or "")
    found = [(match, *match.groups()) for match in _SPENT_OF_RE.finditer(plain)]
    found += [(match, match.group(2), match.group(1), match.group(3)) for match in _SPENT_OF_RU_RE.finditer(plain)]
    for match, part, word, limit in found:
        column = 1 if word.lower() in ("spent", "used", "потрачено") else 2
        # A sum that is no budget's limit is about something else, such as "spent 99,000 ₸ of 141,100 ₸ income".
        same = [row for row in budgets if abs(row[0] - _whole(limit)) <= 1]
        if same and not any(abs(abs(row[column]) - _whole(part)) <= 1 for row in same):
            return match.group(0)
    return None


_REMAINS_AFTER_RE = re.compile(rf"({_NUMBER})\s*(?:₸|kzt|tenge)?\s+would\s+(?:still\s+)?(?:remain|be\s+(?:left|available))\b", _I)
_REMAINS_AFTER_RU_RE = re.compile(rf"\bостан\w+\s+(?:ещ[её]\s+)?(?:доступн\w+\s+)?({_NUMBER})", _I)
_ALL_OF_IT_RE = re.compile(r"\b(?:maximum|whole|full|максимум\w*|максимальн\w+|всю)\b", _I)


def find_false_remainder(text: Optional[str], most_minor: Optional[int]) -> Optional[str]:
    """"If you request the maximum, all of it would remain": then nothing is left to request."""
    for item in _sentences(re.sub(r"[*_]", "", text or "")) if most_minor else ():
        for match in (*_REMAINS_AFTER_RE.finditer(item), *_REMAINS_AFTER_RU_RE.finditer(item)):
            if _ALL_OF_IT_RE.search(item[: match.start()]) and abs(_whole(match.group(1)) - int(most_minor / 100)) <= 1:
                return item.strip()
    return None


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


# ---------------------------------------------------------------------------
# Safe to spend: what is left after everything planned, never a sum that has to pay for it
# ---------------------------------------------------------------------------

def already_deducted(payload: dict[str, Any]) -> list[str]:
    """What Safe to spend no longer contains. A plan the person never entered is not in this list."""
    if payload.get("safe_to_spend_minor") is None:
        return []
    amounts = {"bills": "upcoming_bills_unpaid_minor", "budgets": "budgets_set_aside_minor",
               "goals": "goals_set_aside_minor", "reserve": "reserve_target_minor"}
    return [kind for kind, key in amounts.items() if (payload.get(key) or 0) > 0]


def plan_coverage(payload: dict[str, Any]) -> list[dict[str, Any]]:
    """In a short month: how much of each plan the money still covers. Otherwise all are covered, and the list is empty.

    The missing money is taken in the same order as in the calculation of a purchase.
    """
    short = payload.get("month_short_minor") or 0
    amounts = {"goals": "goals_set_aside_minor", "reserve": "reserve_target_minor",
               "budgets": "budgets_set_aside_minor", "bills": "upcoming_bills_unpaid_minor"}
    rows = []
    for kind in PROTECTIONS if short > 0 else ():
        needed = payload.get(amounts[kind]) or 0
        missing = min(needed, short)
        short -= missing
        if needed:
            rows.append({"plan": kind, "needed_minor": needed, "covered_minor": needed - missing, "short_minor": missing})
    return rows


# "Счета", not "на счёте": that is a bank account.
_PLANNED = {**_KIND_WORDS, "goals": r"goals?|savings?|цел(?:ь|и|ей|ям|ями|ях|ью)|накоплени\w*",
            "bills": r"bills?|сч[её]т(?:а|ов|ам|ами|ах)?"}
_ANY_PLANNED = r"obligations?|commitments?|обязательств\w*"
_FREE_NAME = r"safe\s+to\s+spend|можно\s+(?:по)?тратить|свободн\w+\s+(?:деньги|денег|средств\w*|сумм\w*|остат\w+)|(?:free|spare)\s+(?:money|cash)"
_FREE_NAME_RE = re.compile(rf"\b(?:{_FREE_NAME})\b", _I)
_WAGE_SUBJECT_RE = re.compile(r"\b(?:earn\w*|early|wages?|salary|заработ\w+|досрочн\w+|зарплат\w*|аванс\w*)\b", _I)
_BEFORE_PLANS_RE = re.compile(r"\b(?:income|net|доход\w*|остат\w+\s+за\s+месяц)\b", _I)

# A sentence about something that is not in the calculation, or about spending more than is free.
_NOT_COUNTED_RE = re.compile(
    r"\b(?:unrecorded|new|other|another|unexpected|next\s+month)\b|(?:\bnot|n['’]t)\s+(?:\w+\s+){0,2}?(?:recorded|added|entered|listed)\b"
    r"|\b(?:незаписанн\w+|нов(?:ый|ые|ых|ая|ую|ого)|друг(?:ие|их|ой|ую)|появ\w+|непредвиденн\w+|следующ\w+\s+месяц\w*|не\s+(?:запис|внес|добав|указа)\w+)\b", _I)
_IF_RE = re.compile(r"\b(?:if|when|once|unless|more|above|beyond|over)\b|\b(?:если|когда|больше|более|сверх|выше|превы\w+)\b", _I)
_SPENDING_RE = re.compile(
    r"\b(?:spend\w*|spent|buy\w*|purchas\w*|tak(?:e|ing)|invest\w*|use)\b|\b(?:(?:по|рас)?трат\w+|купи\w+|покуп\w+|возьм\w+|взять|влож\w+|забр\w+)\b", _I)
_NOT_MEANT_RE = re.compile(r"(?:\bnot|n['’]t)\s+mean\b|\bне\s+(?:значит|означает)\b", _I)
_ALREADY_RE = re.compile(
    r"\b(?:already|set\s+aside|deducted|subtracted|accounted|excluded|leaves?\s+out)\b"
    r"|\b(?:уже|отлож(?:ен|ил)\w*|вычт\w+|вычет\w*|учт[её]н\w*|уч[её]т\w*|зарезервирован\w*)\b", _I)
_WHOLE_GOAL_RE = re.compile(r"\b(?:whole|entire|full|fully|reach|целиком|полностью|вс(?:ю|ей)\s+цел\w+|достичь|достижени\w+)\b", _I)

_LACKS_RE = re.compile(
    r"(?:\bnot|n['’]t)\s+(?:(?:quite|even|be|really|always|fully|currently|going\s+to|able\s+to|have|leave)\s+){0,3}?(?:enough|sufficient|suffice|cover|stretch)\b"
    r"|\bcannot\s+(?:\w+ly\s+)?(?:cover|stretch)\b|\binsufficient\b|\bfalls?\s+short\b|\b(?:too\s+(?:little|small)|less\s+than)\b"
    r"|\bне\s+(?:хвата\w+|хватит|хватил\w*|достаточно|покрыва\w+|покро\w+)\b|\bнедостаточно\b|\bслишком\s+мал\w+|\bменьше\b", _I)
# These also compare one plan with another: "food is less than its budget".
_SMALLER_RE = re.compile(r"^(?:less\s+than|меньше)$", _I)
_LEFT_OPEN_RE = re.compile(
    r"(?:\bnot|n['’]t|\bcannot)\s+(?:\w+\s+){0,2}?covered\b|\buncovered\b|\bне\s+(?:\w+\s+)?покрыт\w*|\bбез\s+покрытия\b", _I)
_CHOICE_RE = re.compile(
    r"\b(?:have\s+to|must|need\s+to)\s+(?:choose|pick)\s+between\b|\b(?:прид[её]тся|нужно|надо)\s+выб(?:ирать|рать)\s+между\b", _I)
_ENOUGH_FOR_RE = re.compile(
    r"\b(?:enough|sufficient|covers?|(?<!you\s)(?:(?:has|have|needs?)\s+to|must|should)\s+(?:cover|last|stretch|pay\s+for)|will\s+go\s+(?:to|towards?))\b"
    r"|\b(?:хватит|хватает|достаточно|покрывает|покроет|покрыть|(?<!вы\s)должн\w+\s+(?:хватить|покры\w+|оплат\w+|закры\w+)|уйд[её]т|уйдут|пойд[её]т|пойдут)\b", _I)
# From the verb to what it pays for: "to cover all your unpaid", "чтобы оплатить". Another object ends it.
_ON_PLAN_RE = re.compile(
    r"\bon\s+(?:track|schedule|plan)\b|\bahead\s+of\s+(?:the\s+|your\s+)?(?:plan|schedule)\b"
    r"|\b(?:ид[её]т\w*|движ\w+)\s+(?:(?!ли\b)\w+\s+){0,2}?(?:по\s+(?:плану|графику)|с\s+опережением)", _I)
_SAVED_OF_RE = re.compile(rf"\bотложено\s+({_NUMBER})\s*(?:₸|тенге|kzt)?\s+из\s+(?:плана\s+)?({_NUMBER})"
                         rf"|({_NUMBER})\s*(?:₸|kzt|tenge)?\s+(?:is\s+|are\s+)?saved\s+of\s+(?:the\s+|a\s+|your\s+)?({_NUMBER})", _I)
_AIM_RE = re.compile(r"\b(?:if|to\s+(?:stay|be|keep|get|remain)|once|если|чтобы|когда)\b", _I)


def find_false_goal_progress(text: Optional[str], payload: dict[str, Any]) -> Optional[str]:
    """"Your goal is on track", or "29,000 ₸ of 29,000 ₸ saved", while this month's plan is not put aside yet."""
    goals = [goal for goal in payload.get("goal_plans") or [] if goal.get("left_to_save_minor")]
    for match in _SAVED_OF_RE.finditer(re.sub(r"[*]", "", text or "")):
        part, plan = (_whole(value) for value in match.groups() if value is not None)
        same = [goal for goal in goals if abs((goal.get("monthly_plan_minor") or 0) // 100 - plan) <= 1]
        if same and all(abs((goal.get("saved_this_month_minor") or 0) // 100 - part) > 1 for goal in same):
            return match.group(0)
    if not goals or not all((goal.get("plan_left_this_month_minor") or 0) > 0 for goal in goals):
        return None
    for item in _sentences(text or ""):
        if re.search(rf"\b(?:{_PLANNED['goals']})\b", item, _I) and not _AIM_RE.search(item) and _says(item, _ON_PLAN_RE):
            return item.strip()
    return None


_FILLER = (r"(?:to|for|the|all|both|your|of|these|those|this|month['’]s|unpaid|upcoming|remaining|monthly|even|cover|covering|pay|paying|meet|and|fund"
           r"|need|needed|you|money|cash|на|для|чтобы|того|и|все|всех|всё|ни|даже|ваш\w*|эти|этих|ещ[её]|одновременно|сразу|оплат\w+|закры\w+|покры\w+|выполн\w+"
           r"|неоплаченн\w+|чем|нужно|надо|требуется|необходимо|денег|этих|этой|суммы|оставш\w+|предстоящ\w+)")
_AMOUNT = r"\d[\d ,.\u00a0\u202f]*(?:₸|kzt|tenge|тенге)?"
_LINK = rf"(?:[\s,:(]+(?:{_FILLER}\b|{_AMOUNT}))*[\s,:(]+"

_FROM_IT_RE = re.compile(
    rf"\b(?:out\s+of|from)\s+(?:this|that|it|these|which|(?:the\s+|these\s+|this\s+)?(?:{_AMOUNT}|{_FREE_NAME}))"
    rf"|\b(?:из|с)\s+(?:этой\s+суммы|этих\s+(?:денег|средств)|(?:них|не[её]|которых|которой)\b|(?:этих\s+|этой\s+)?(?:{_AMOUNT}|{_FREE_NAME}))", _I)
_PART_OF_IT_RE = re.compile(r"\b(?:of\s+(?:which|them)|из\s+(?:них|не[её]|этих\s+(?:денег|средств)|этой\s+суммы))\b(?=[\s*_]*\d)", _I)
_MUST_RE = re.compile(
    r"\b(?:must|(?:need|have|has|needs)\s+to|still|should|goes?|will\s+go|comes?|pay)\b"
    r"|\b(?:нужно|надо|необходимо|предстоит|прид[её]тся|должн\w+|следует|уйд[её]т|уйдут|пойд[её]т|пойдут|оплатите|отложите)\b", _I)
_BUT_MUST_RE = re.compile(
    r"\b(?:but|however|though)\b[^.!?;]{0,30}?\b(?:must|(?:need|have)\s+to|still\s+(?:need|have|owe))\b"
    r"|\b(?:но|однако)\b[^.!?;]{0,30}?\b(?:нужно|надо|необходимо|предстоит|прид[её]тся|должны)\b", _I)
_NOT_DEDUCTED_RE = re.compile(
    r"\bbefore\s+(?:deducting|subtracting|paying|setting\s+aside|covering|your\s+)|(?:\bnot|n['’]t)\s+(?:\w+\s+){0,2}?(?:deducted|subtracted|account(?:ed)?\s+for|taken\s+into\s+account)\b"
    r"|\bwithout\s+(?:deducting|subtracting|counting)\b"
    r"|\bдо\s+(?:вычета|оплаты|уплаты)\b|\bбез\s+(?:вычета|уч[её]та)\b|\bне\s+(?:вычт\w+|учт\w+|учитыва\w+)\b", _I)
_AFTER_PAYING_RE = re.compile(
    r"\b(?:after|once|when)\s+(?:you\s+)?(?:(?:have\s+)?(?:pay|paid|paying|cover|covering|set(?:ting)?\s+aside|deduct\w*|subtract\w*)\s+)?"
    r"|\bпосле\s+(?:(?:их\s+)?(?:оплаты|уплаты|вычета|погашения|закрытия)\s+)?|\bкогда\s+(?:вы\s+)?(?:оплатите|заплатите|отложите|закроете)\s+", _I)
_REMAINS_RE = re.compile(r"\b(?:left|leaves?|remain\w*|have|drops?\s+to|falls?\s+to)\b|\b(?:остан\w+|оста[её]тся|будет|станет|снизится|уменьшится)\b", _I)
_SHRINKS_RE = re.compile(
    r"\b(?:less|nothing|almost\s+nothing|smaller|lower|shrinks?|drops?|falls?)\b|\b(?:меньше|ничего|уменьшится|сократится|снизится|упад[её]т)\b", _I)
_MINUS_RE = re.compile(r"^[\s*_]*(?:minus|less|минус|за\s+вычетом|[−–-](?=\s*(?:\d|bills|budgets|goals|reserve|счет|счёт|бюдж|цел|резерв)))", _I)


def find_double_counted(text: Optional[str], payload: dict[str, Any]) -> Optional[str]:
    """Bills, budgets, goals or the reserve counted against Safe to spend a second time.

    "34,500 ₸ is not enough for your bills" names a real amount, but the bills are already paid for
    in it. Only plans that are really deducted count, and only in a month that is not short.
    """
    taken = already_deducted(payload)
    if not text or not taken or payload.get("month_short_minor"):
        return None
    result = payload.get("purchase_analysis") or payload.get("saving_analysis")
    # The purchase itself may leave them short, and it does change what is left.
    planned = re.compile(r"\b(?:" + "|".join([_ANY_PLANNED, *(_PLANNED[kind] for kind in taken)]) + r")\b", _I)
    target = re.compile(rf"{_LINK}(?:{planned.pattern})", _I)
    only_goals = re.compile(rf"\b(?:{_PLANNED['goals']})\b", _I)
    others = re.compile(r"\b(?:" + "|".join([_ANY_PLANNED, *(words for kind, words in _PLANNED.items() if kind != "goals")]) + r")\b", _I)
    free = _owned(payload, "safe_to_spend_minor", "safe_to_spend_per_day_minor")
    free |= {value // 100 * 100 for value in free}
    if payload["safe_to_spend_minor"] == 0:
        free.add(0)
    wages = _owned(payload, "earned_amount_minor", "available_amount_minor", "max_requestable_amount_minor") - free
    goal_totals = _owned(payload, "total_goal_target_minor", "total_goal_remaining_minor")
    for goal in payload.get("goal_plans") or []:
        goal_totals |= _owned(goal, "target_minor", "left_to_save_minor")

    def subject(part: str, before: Optional[str] = None) -> Optional[str]:
        """What the last money named in this part is: "free", "wage" or "other"."""
        found = [(match.start(), kind) for pattern, kind in
                 ((_FREE_NAME_RE, "free"), (_WAGE_SUBJECT_RE, "wage"), (_BEFORE_PLANS_RE, "other")) for match in pattern.finditer(part)]
        for amount in find_amounts(part):
            minor = amount.value * 100
            if amount.unit == "kzt" or (amount.unit is None and minor in free | wages and minor):
                found.append((amount.start, "free" if minor in free else "wage" if minor in wages else "other"))
        return max(found)[1] if found else before

    plain = re.sub(r":\s*\n+\s*(?:[-*•]|\d+[.)])?\s*", ": ", text.replace("**", "").replace("__", ""))
    carried: Optional[str] = None
    for item in _sentences(plain):
        came, carried = carried, subject(item, carried)
        if item.rstrip().endswith("?") or not planned.search(item) or _NOT_COUNTED_RE.search(item) or _NOT_MEANT_RE.search(item):
            continue
        spends_more = bool(_IF_RE.search(item) and _SPENDING_RE.search(_FREE_NAME_RE.sub(" ", item)))

        def about(at: int) -> Optional[str]:
            return subject(item[:at], came)

        # 1. "It is not enough for the bills": the month is not short, so whatever is meant, it is.
        if not result and not spends_more:
            for match in _LACKS_RE.finditer(item):
                rest, head = item[match.end() :], item[: match.start()]
                ahead = target.match(rest)
                listed = re.search(rf"(?:^|[\s,(])(?:на|для|for|to\s+cover)\s+(?:{_FILLER}\s+)*(?:{planned.pattern})[^.!?;:]*$", head, _I)
                if listed and (_ALREADY_RE.search(listed.group(0)) or re.search(r"\b(?:поэтому|значит|но|а|so|but)\b", listed.group(0), _I)
                               or re.match(rf"\s+(?:на|для|for)\s+(?!{_AMOUNT})", rest, _I)):
                    listed = None
                if (not (ahead or listed) or about(match.start()) == "wage"
                        or (_SMALLER_RE.match(match.group(0)) and subject(head) != "free")):
                    continue
                if only_goals.search(item) and not others.search(item):
                    named = {amount.value * 100 for amount in find_amounts(item)}
                    # The whole goal is not deducted, only this month's part of it.
                    if named & goal_totals or _WHOLE_GOAL_RE.search(item) or re.match(rf"\s*(?:{_AMOUNT})", rest, _I):
                        continue
                return item.strip()
            if any(pattern.search(item) for pattern in (_LEFT_OPEN_RE, _CHOICE_RE)) and about(len(item)) != "wage":
                return item.strip()

        already = _ALREADY_RE.search(item)
        # 2. "It has to cover the bills", "it is enough for the bills".
        for match in _ENOUGH_FOR_RE.finditer(item):
            if (about(match.start()) == "free" and target.match(item[match.end() :]) and not already and not spends_more
                    and not _DENIED_RE.search(item[max(0, match.start() - 25) : match.end()])):
                return item.strip()
        # 3. "Out of it you still have to pay the bills", "34,500 ₸, but the bills still have to be paid".
        for match in _FROM_IT_RE.finditer(item):
            around = item[max(0, match.start() - 80) : match.end() + 80]
            if (subject(match.group(0), about(match.start())) == "free" and planned.search(around) and _MUST_RE.search(around)
                    and not already and not _DENIED_RE.search(around)):
                return item.strip()
        for match in _BUT_MUST_RE.finditer(item):
            if about(match.start()) == "free" and planned.search(item[match.start() :]) and not already and not _DENIED_RE.search(item[match.start() :]):
                return item.strip()
        # "223,900 ₸ is free; 9,000 ₸ of them is left in the Health budget": the budgets are on top of it.
        for match in _PART_OF_IT_RE.finditer(item):
            if about(match.start()) == "free" and planned.search(item[match.end() : match.end() + 60]) and not already:
                return item.strip()
        # 4. "The bills are not deducted yet".
        for match in _NOT_DEDUCTED_RE.finditer(item):
            near = item[max(0, match.start() - 60) : match.end() + 60]
            if subject(item, came) == "free" and planned.search(near) and about(match.start()) == "free":
                return item.strip()
        # 5. "34,500 ₸ minus the bills".
        for amount in find_amounts(item):
            minus = _MINUS_RE.match(item[amount.end :]) or _MINUS_RE.match(re.sub(r"^\s*(?:₸|kzt|тенге|tenge)", "", item[amount.end :], flags=_I))
            if minus and amount.value * 100 in free and planned.search(item[amount.end : amount.end + 40]):
                return item.strip()
        # 6. "After the bills are paid less will be left".
        if result:
            continue
        for match in _AFTER_PAYING_RE.finditer(item):
            rest = item[match.end() :]
            paid = re.match(rf"(?:(?:{_FILLER}|{_AMOUNT})\s*)*(?:{planned.pattern})", rest, _I)
            anaphora = re.search(r"\bих\b", match.group(0), _I)
            if not (paid or anaphora):
                continue
            left = rest[paid.end() if paid else 0 :]
            remains = _REMAINS_RE.search(left)
            if not remains:
                continue
            said = [amount for amount in find_amounts(left[remains.start() :]) if amount.unit == "kzt"]
            if said and said[0].value * 100 not in free and not planned.search(left[remains.start() :]):
                if said[0].value * 100 < payload["safe_to_spend_minor"]:
                    return item.strip()
            elif not said and _SHRINKS_RE.search(left) and "free" in (about(match.start()), subject(left)):
                return item.strip()
    return None
