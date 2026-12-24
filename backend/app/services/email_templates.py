"""How ARQAU emails look and what they say, in Russian and English.

One layout for all: white page, black text, thin rules, one orange button.
Tables and inline styles, because mail programs ignore most of CSS. The text
must make sense with images switched off.

Emails never contain a salary or an amount: they are read on lock screens and
forwarded. The person sees figures after signing in.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import datetime
from html import escape
from typing import Optional

from app.core.clock import local_date
from app.services.email_service import Message

INK, SOFT, LINE, ORANGE, LINK = "#171310", "#5f5b57", "#e4e2df", "#f26722", "#b04010"
FONT = "Manrope,'Helvetica Neue',Helvetica,Arial,sans-serif"

MONTHS = {
    "ru": ("января", "февраля", "марта", "апреля", "мая", "июня",
           "июля", "августа", "сентября", "октября", "ноября", "декабря"),
    "en": ("January", "February", "March", "April", "May", "June",
           "July", "August", "September", "October", "November", "December"),
}


@dataclass
class Email:
    subject: str
    heading: str
    text: list[str]
    action: tuple[str, str]  # label, address
    facts: list[tuple[str, str]] = field(default_factory=list)
    more: list[str] = field(default_factory=list)
    # Why the person gets it and whether it can be turned off.
    reason: str = ""


def clean(value: Optional[str], limit: int = 80) -> str:
    """Text typed by a person, safe for a subject line and not usable as a link."""
    value = re.sub(r"(?i)\b(?:https?://|www\.)\S*", "", value or "")
    value = " ".join("".join(c if c.isprintable() else " " for c in value).split())
    return value if len(value) <= limit else value[: limit - 1].rstrip() + "…"


def day(value: datetime, language: str) -> str:
    """The calendar day in Kazakhstan of a stored UTC time."""
    local = local_date(value)
    return f"{local.day} {MONTHS[language][local.month - 1]} {local.year}"


def render(email: Email, *, to: str, language: str, site: str) -> Message:
    ru = language == "ru"
    security = (
        "ARQAU никогда не просит в письмах пароль, код или данные карты."
        if ru else "ARQAU never asks for a password, a code or card details by email."
    )
    label, url = email.action
    fallback = "Если кнопка не работает, откройте ссылку:" if ru else "If the button does not work, open this link:"

    def p(text: str, style: str = "") -> str:
        return f'<p style="margin:0 0 16px;font-size:16px;line-height:24px;color:{INK};{style}">{escape(text)}</p>'

    facts = "".join(
        f'<tr><td style="padding:10px 16px 10px 0;border-top:1px solid {LINE};font-size:14px;line-height:20px;'
        f'color:{SOFT};vertical-align:top;white-space:nowrap">{escape(name)}</td>'
        f'<td style="padding:10px 0;border-top:1px solid {LINE};font-size:14px;line-height:20px;color:{INK};'
        f'font-weight:600;word-break:break-word">{escape(value)}</td></tr>'
        for name, value in email.facts
    )
    if facts:
        facts = (f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" '
                 f'style="margin:8px 0 24px;border-bottom:1px solid {LINE}">{facts}</table>')
    more = "".join(p(text, f"font-size:14px;line-height:21px;color:{SOFT};margin-bottom:12px") for text in email.more)
    html = f"""<!DOCTYPE html>
<html lang="{language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>{escape(email.subject)}</title>
<style>@media (max-width:600px){{.box{{padding:24px 20px 32px!important}}.go a{{display:block!important;text-align:center}}h1{{font-size:24px!important;line-height:30px!important}}}}</style>
</head>
<body style="margin:0;padding:0;background:#ffffff;font-family:{FONT};color:{INK};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden">{escape(email.text[0])}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px"><tr>
<td class="box" align="left" style="padding:40px 32px 48px;font-family:{FONT}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-bottom:2px solid {INK}"><tr>
<td style="padding:0 0 12px;font-size:18px;line-height:40px;font-weight:800;letter-spacing:0.08em;color:{INK}"><img src="{escape(site)}/email-logo.png" width="40" height="40" alt="" style="vertical-align:middle;border:0;margin-right:8px">ARQAU</td>
</tr></table>
<h1 style="margin:32px 0 16px;font-size:28px;line-height:34px;font-weight:700;letter-spacing:-0.01em;color:{INK}">{escape(email.heading)}</h1>
{"".join(p(text) for text in email.text)}
{facts}
<table role="presentation" class="go" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 28px"><tr><td>
<a href="{escape(url)}" style="display:inline-block;background:{ORANGE};color:{INK};font-size:16px;line-height:24px;font-weight:700;text-decoration:none;padding:12px 24px;border-radius:4px">{escape(label)}</a>
</td></tr></table>
{more}
<p style="margin:0;font-size:13px;line-height:20px;color:{SOFT}">{fallback}<br><a href="{escape(url)}" style="color:{LINK};word-break:break-all">{escape(url)}</a></p>
<p style="margin:32px 0 0;padding-top:16px;border-top:1px solid {LINE};font-size:13px;line-height:20px;color:{SOFT}">{escape(email.reason)} {security}</p>
</td></tr></table>
</td></tr></table>
</body>
</html>"""
    lines = [
        "ARQAU", "", email.heading, "", *(line for text in email.text for line in (text, "")),
        *(f"{name}: {value}" for name, value in email.facts), *([""] if email.facts else []),
        f"{label}: {url}", "", *(line for text in email.more for line in (text, "")),
        "--", f"{email.reason} {security}",
    ]
    return Message(to=to, subject=email.subject, html=html, text="\n".join(lines))


# -- texts ---------------------------------------------------------------------------


def _always(language: str) -> str:
    return "Это письмо приходит всегда: оно о вашей работе или деньгах." if language == "ru" else \
        "This email is always sent, because it is about your job or money."


def _optional(language: str) -> str:
    return "Такие письма можно отключить в настройках ARQAU." if language == "ru" else \
        "You can turn these emails off in ARQAU settings."


def invitation(language: str, *, company: str, inviter: str, email: str, expires_at: datetime, url: str) -> Email:
    until = day(expires_at, language)
    if language == "ru":
        return Email(
            subject=f"«{company}» приглашает вас в ARQAU",
            heading=f"Компания «{company}» приглашает вас как сотрудника",
            text=[
                "Вы станете её сотрудником в ARQAU, только если согласитесь. "
                "Условия вы увидите до ответа, после входа.",
                "Откройте приглашение и нажмите «Принять» или «Отклонить». Само открытие ссылки ни к чему не обязывает.",
            ],
            facts=[("Компания", company), ("Приглашает", inviter), ("Ваш email", email), ("Действует до", until)],
            action=("Открыть приглашение", url),
            more=[
                "Нет аккаунта ARQAU? Его можно создать после открытия ссылки. Используйте этот же email.",
                "После согласия компания будет видеть ваши запросы на досрочную выплату. "
                "Ваши расходы, бюджеты, цели и переписка с ассистентом остаются личными.",
                "ARQAU не проверяет, кто создал компанию. Если вы её не знаете, не принимайте приглашение. "
                "Никому не пересылайте ссылку.",
            ],
            reason="Вы получили это письмо, потому что компания указала ваш email.",
        )
    return Email(
        subject=f"{company} invites you to ARQAU",
        heading=f"{company} invites you as an employee",
        text=[
            "The company adds you as an employee in ARQAU only if you agree. "
            "You will see the terms before you answer, after signing in.",
            "Open the invitation and press Accept or Decline. Opening the link does not commit you to anything.",
        ],
        facts=[("Company", company), ("Invited by", inviter), ("Your email", email), ("Valid until", until)],
        action=("Open the invitation", url),
        more=[
            "No ARQAU account? You can create one after opening the link. Use this same email address.",
            "If you accept, the company can see your early-access requests. "
            "Your spending, budgets, goals and chats with the assistant stay private.",
            "ARQAU does not check who created a company. If you do not know it, do not accept. "
            "Do not forward the link to anyone.",
        ],
        reason="You received this email because the company entered your address.",
    )


def invitation_accepted(language: str, *, company: str, person: str, url: str) -> Email:
    if language == "ru":
        return Email(
            subject=f"{person}: приглашение принято", heading="Приглашение принято",
            text=[f"{person} теперь среди сотрудников компании «{company}» в ARQAU."],
            action=("Открыть сотрудников", url), reason=_optional(language),
        )
    return Email(
        subject=f"{person} accepted the invitation", heading="Invitation accepted",
        text=[f"{person} is now an employee of {company} in ARQAU."],
        action=("Open employees", url), reason=_optional(language),
    )


def request_new(language: str, *, company: str, department: str, url: str) -> Email:
    if language == "ru":
        return Email(
            subject=f"«{company}»: новый запрос на досрочную выплату", heading="Новый запрос ждёт решения",
            text=["Сотрудник попросил выплатить часть заработанного до дня зарплаты. "
                  "Кто и сколько, вы увидите после входа."],
            facts=[("Компания", company), *([("Отдел", department)] if department else [])],
            action=("Рассмотреть запрос", url), reason=_optional(language),
        )
    return Email(
        subject=f"{company}: new early-access request", heading="A new request is waiting for a decision",
        text=["An employee asked for part of their earned wages before payday. "
              "You will see who and how much after signing in."],
        facts=[("Company", company), *([("Department", department)] if department else [])],
        action=("Review the request", url), reason=_optional(language),
    )


def request_approved(language: str, *, company: str, url: str) -> Email:
    if language == "ru":
        return Email(
            subject="Запрос одобрен, но ещё не выплачен", heading="Запрос одобрен. Это ещё не выплата",
            text=[f"Компания «{company}» одобрила ваш запрос на досрочную выплату. Деньги пока не отправлены.",
                  "Выплачивает работодатель, а не ARQAU. Мы напишем, когда он отметит выплату. "
                  "Срок уточните у работодателя."],
            action=("Посмотреть запрос", url), reason=_always(language),
        )
    return Email(
        subject="Request approved, not paid yet", heading="Approved. This is not a payment yet",
        text=[f"{company} approved your early-access request. No money has been sent yet.",
              "Your employer pays you, not ARQAU. We will write when they record the payment. "
              "Ask your employer when to expect it."],
        action=("View the request", url), reason=_always(language),
    )


def request_rejected(language: str, *, company: str, explanation: str, url: str) -> Email:
    if language == "ru":
        return Email(
            subject="Запрос на досрочную выплату отклонён", heading="Запрос отклонён",
            text=[f"Компания «{company}» отклонила ваш запрос на досрочную выплату. Зарплата за период не меняется."],
            facts=[("Причина", explanation or "Работодатель не указал причину")],
            action=("Посмотреть запрос", url), reason=_always(language),
        )
    return Email(
        subject="Early-access request rejected", heading="Request rejected",
        text=[f"{company} rejected your early-access request. Your salary for the period does not change."],
        facts=[("Reason", explanation or "Your employer did not give a reason")],
        action=("View the request", url), reason=_always(language),
    )


def request_paid(language: str, *, company: str, url: str) -> Email:
    if language == "ru":
        return Email(
            subject="Работодатель отметил запрос как выплаченный", heading="Запрос отмечен как выплаченный",
            text=[f"Компания «{company}» отметила, что выплатила ваш запрос. ARQAU не переводит деньги и не может это проверить.",
                  "Проверьте поступление. Если денег нет, обратитесь к работодателю."],
            action=("Посмотреть запрос", url), reason=_always(language),
        )
    return Email(
        subject="Your employer marked the request as paid", heading="Request marked as paid",
        text=[f"{company} recorded that it paid your request. ARQAU does not transfer money and cannot check this.",
              "Check that you received it. If you did not, contact your employer."],
        action=("View the request", url), reason=_always(language),
    )


def employment_ended(language: str, *, company: str, last_day: str, url: str) -> Email:
    date = datetime.fromisoformat(last_day)
    shown = f"{date.day} {MONTHS[language][date.month - 1]} {date.year}"
    if language == "ru":
        return Email(
            subject=f"«{company}»: работа завершена", heading="Работа в компании завершена",
            text=[f"Компания «{company}» отметила в ARQAU, что вы больше у неё не работаете.",
                  "Запросы, ожидавшие решения, отменены. Одобренные компания по-прежнему должна выплатить."],
            facts=[("Последний рабочий день", shown)], action=("Открыть историю", url),
            more=["Аккаунт и ваши личные записи остаются. Если это ошибка, обратитесь к работодателю."],
            reason=_always(language),
        )
    return Email(
        subject=f"{company}: employment ended", heading="Your employment has ended",
        text=[f"{company} recorded in ARQAU that you no longer work there.",
              "Requests waiting for a decision were cancelled. Approved ones still have to be paid by the company."],
        facts=[("Last working day", shown)], action=("Open history", url),
        more=["Your account and personal records stay. If this is a mistake, contact your employer."],
        reason=_always(language),
    )


def pay_terms_changed(language: str, *, company: str, url: str) -> Email:
    if language == "ru":
        return Email(
            subject=f"Компания «{company}» изменила условия вашей зарплаты", heading="Условия зарплаты изменены",
            text=[f"Компания «{company}» изменила в ARQAU вашу зарплату или порядок её выплаты. "
                  "От этого зависит, сколько можно получить досрочно.",
                  "Суммы в письмах мы не пишем. Посмотрите их после входа."],
            action=("Посмотреть условия", url), more=["Если вы не ждали изменений, обратитесь к работодателю."],
            reason=_always(language),
        )
    return Email(
        subject=f"{company} changed your pay terms", heading="Your pay terms changed",
        text=[f"{company} changed your salary or how it is paid in ARQAU. "
              "This affects how much you can get before payday.",
              "We do not write amounts in emails. You will see them after signing in."],
        action=("View the terms", url), more=["If you did not expect this, contact your employer."],
        reason=_always(language),
    )


FIELDS = {
    "department_id": ("отдел", "department"),
    "display_name": ("имя", "name"),
    "external_employee_id": ("табельный номер", "employee number"),
}


def details_changed(language: str, *, company: str, fields: list[str], url: str) -> Email:
    names = ", ".join(FIELDS[name][0 if language == "ru" else 1] for name in fields if name in FIELDS)
    if language == "ru":
        return Email(
            subject=f"Компания «{company}» изменила ваши данные", heading="Ваши данные в компании изменены",
            text=[f"Компания «{company}» изменила ваши данные сотрудника в ARQAU."], facts=[("Изменено", names)],
            action=("Открыть ARQAU", url), more=["Если это ошибка, обратитесь к работодателю."],
            reason=_optional(language),
        )
    return Email(
        subject=f"{company} updated your details", heading="Your details at work changed",
        text=[f"{company} changed your employee details in ARQAU."], facts=[("Changed", names)],
        action=("Open ARQAU", url), more=["If this is a mistake, contact your employer."],
        reason=_optional(language),
    )
