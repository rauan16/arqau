"""Reading a bank statement (CSV) into records. No database here.

Banks agree on nothing: names of columns, order of days, signs and separators differ.
What cannot be read for certain is refused with a reason, never guessed.
"""

from __future__ import annotations

import csv
import re
from collections import Counter
from dataclasses import dataclass
from datetime import date, timedelta
from decimal import Decimal, InvalidOperation
from random import Random
from typing import Optional

from app.schemas.types import MAX_AMOUNT_MINOR
from app.services.pay_outlook import Flow, find_payments, month_start, on_day

MAX_ROWS = 1_500

NAMES = {
    "date": {"date", "transaction date", "posting date", "booking date", "operation date", "дата", "дата операции", "дата транзакции", "күні"},
    "amount": {"amount", "sum", "transaction amount", "сумма", "сумма операции", "сумма в валюте счета", "сома"},
    "debit": {"debit", "debit amount", "withdrawal", "withdrawals", "paid out", "money out", "expense", "расход", "расходы", "списание", "дебет"},
    "credit": {"credit", "credit amount", "deposit", "deposits", "paid in", "money in", "income", "приход", "доход", "доходы", "зачисление", "пополнение", "кредит"},
    "balance": {"balance", "remaining balance", "running balance", "остаток", "баланс", "остаток на счете"},
    "text": {"description", "details", "transaction description", "merchant", "payee", "narrative", "описание", "детали", "назначение", "назначение платежа", "получатель", "магазин"},
    "category": {"category", "категория", "санат"},
    "type": {"type", "transaction type", "тип", "вид", "операция", "тип операции"},
}
INCOME = {"income", "credit", "cr", "deposit", "приход", "доход", "пополнение", "зачисление"}
EXPENSE = {"expense", "debit", "dr", "withdrawal", "purchase", "payment", "расход", "покупка", "списание", "платеж", "снятие"}


class StatementError(ValueError):
    """The text is for the person. Its Russian version is in lib/appText.ts."""


NO_COLUMNS = "No columns with a date and an amount were found. Save the statement as CSV and try again."
TOO_MANY_ROWS = "The statement is too long. Choose a shorter period, for example eight months."
NO_DIRECTION = "The file does not show which amounts are income and which are expenses."
NO_ROWS = "No complete records were found in the file."


@dataclass(frozen=True)
class Row:
    day: date
    amount_minor: int  # an expense is below zero
    text: str = ""
    category: str = ""


@dataclass(frozen=True)
class Statement:
    rows: list[Row]
    skipped: int  # lines that hold no complete record
    balance_minor: Optional[int] = None  # after the newest record

    def balance_now(self, today: date) -> Optional[int]:
        """The balance, if the file reaches this month. An older one says nothing about now."""
        newest = max(row.day for row in self.rows)
        fresh = newest >= month_start(today) - timedelta(days=1)
        return self.balance_minor if fresh and self.balance_minor is not None and self.balance_minor >= 0 else None


@dataclass(frozen=True)
class FoundBill:
    title: str
    category: str
    amount_minor: int
    due_date: date
    due_day: int


def _name(cell: str) -> str:
    cell = re.sub(r"\(.*?\)|,.*$", "", cell.strip().strip("\ufeff").replace("ё", "е"))
    return " ".join(cell.split()).casefold()


def _columns(cells: list[str]) -> dict[str, int]:
    found: dict[str, int] = {}
    for index, cell in enumerate(cells):
        for kind, names in NAMES.items():
            if kind not in found and _name(cell) in names:
                found[kind] = index
                break
    return found


def parse_amount(text: str) -> Optional[int]:
    """Minor units. The last separator is a decimal one only with one or two digits after it."""
    text = text.strip().replace("\u2212", "-").replace("\u2013", "-")
    negative = text.startswith("(") and text.endswith(")")
    text = re.sub(r"(?i)kzt|usd|eur|тенге|тг\.?|[₸$€\s\u00a0\u202f'()]", "", text)
    if not re.fullmatch(r"[+-]?\d[\d.,]*-?", text):
        return None
    negative = negative or "-" in text
    text = text.strip("+-")
    whole, decimals = text, ""
    if match := re.fullmatch(r"(.*)[.,](\d{1,2})", text):
        whole, decimals = match.groups()
    whole = re.sub(r"[.,]", "", whole)
    try:
        minor = int(Decimal(f"{whole or 0}.{decimals or 0}") * 100)
    except InvalidOperation:
        return None
    return -minor if negative else minor


def _day_reader(cells: list[str]):
    """One order of day and month for the whole file. 03/04 alone is read as 3 April."""
    slashed = [tuple(map(int, m.groups())) for cell in cells if (m := re.match(r"\s*(\d{1,2})/(\d{1,2})/\d", cell))]
    month_first = any(b > 12 for _, b in slashed) and not any(a > 12 for a, _ in slashed)

    def read(cell: str) -> Optional[date]:
        if m := re.match(r"\s*(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?!\d)", cell):
            year, month, day = map(int, m.groups())
        elif m := re.match(r"\s*(\d{1,2})([./-])(\d{1,2})\2(\d{4}|\d{2})(?!\d)", cell):
            day, month, year = int(m[1]), int(m[3]), int(m[4])
            if m[2] == "/" and month_first:
                day, month = month, day
            year += 2000 if year < 100 else 0
        else:
            return None
        try:
            return date(year, month, day)
        except ValueError:
            return None

    return read


def read_statement(content: str, today: date) -> Statement:
    lines = content.lstrip("\ufeff").splitlines()
    table: list[list[str]] = []
    columns: dict[str, int] = {}
    for start, line in enumerate(lines[:30]):  # a bank may print its own heading first
        for separator in ";,\t":
            header = next(csv.reader([line], delimiter=separator), [])
            columns = _columns(header)
            if "date" in columns and columns.keys() & {"amount", "debit", "credit"}:
                table = list(csv.reader(lines[start + 1 :], delimiter=separator))
                break
        if table:
            break
    if not table:
        raise StatementError(NO_COLUMNS)
    table = [cells for cells in table if any(cell.strip() for cell in cells)]
    if len(table) > MAX_ROWS:
        raise StatementError(TOO_MANY_ROWS)

    def cell(cells: list[str], kind: str) -> str:
        index = columns.get(kind)
        return cells[index].strip() if index is not None and index < len(cells) else ""

    read_day = _day_reader([cell(cells, "date") for cells in table])
    signed = any((parse_amount(cell(cells, "amount")) or 0) < 0 for cells in table)
    by_type = "amount" in columns and not signed
    rows, balances, skipped = [], [], 0
    for cells in table:
        day = read_day(cell(cells, "date"))
        if "amount" in columns:
            amount = parse_amount(cell(cells, "amount"))
            if by_type and amount is not None:
                kind = _name(cell(cells, "type"))
                amount = amount if kind in INCOME else -amount if kind in EXPENSE else None
                if amount is None:
                    raise StatementError(NO_DIRECTION)
        else:
            out, into = parse_amount(cell(cells, "debit")), parse_amount(cell(cells, "credit"))
            amount = None if out is None and into is None else abs(into or 0) - abs(out or 0)
        if day is None or not amount or day > today or abs(amount) > MAX_AMOUNT_MINOR:
            skipped += 1
            continue
        text, category = (" ".join(cell(cells, kind).split())[:80] for kind in ("text", "category"))
        rows.append(Row(day, amount, text, category))
        balances.append(parse_amount(cell(cells, "balance")))
    if not rows:
        raise StatementError(NO_ROWS)
    newest = len(rows) - 1 if rows[-1].day >= rows[0].day else 0
    return Statement(rows, skipped, balances[newest])


def without_known(rows: list[Row], known: Counter) -> list[Row]:
    """Leaves out records that are there already. Two equal purchases on one day stay two."""
    left, new = Counter(known), []
    for row in rows:
        key = (row.day, row.amount_minor)
        if left[key] > 0:
            left[key] -= 1
        else:
            new.append(row)
    return new


def find_bills(rows: list[Row], today: date) -> list[FoundBill]:
    """Payments of the same amount in each of the last three months, dearest first."""
    bills = []
    for payment in find_payments([Flow(row.day, row.amount_minor) for row in rows], today, smallest=1):
        due = on_day(month_start(payment.last_paid, 1), payment.day_of_month)
        if due < today - timedelta(days=7):
            continue  # it seems to have ended
        last = max((row for row in rows if row.amount_minor == -payment.amount), key=lambda row: row.day)
        title = last.text or last.category or f"{payment.amount // 100}"
        bills.append(FoundBill(title, last.category, int(payment.amount), due, payment.day_of_month))
    return sorted(bills, key=lambda bill: -bill.amount_minor)


# -- the example ------------------------------------------------------------------------

PAY, RENT, LOAN = ("Зарплата", "Salary"), ("Аренда квартиры", "Flat rent"), ("Платёж по рассрочке", "Phone instalment")
PHONE, INTERNET = ("Мобильная связь", "Mobile plan"), ("Интернет", "Internet")
FOOD, TRAVEL, CAFE = ("Еда", "Food"), ("Транспорт", "Transport"), ("Кафе", "Cafés")
CLOTHES = ("Одежда", "Clothes")
HOME, BILLS = ("Жильё", "Housing"), ("Связь", "Phone and internet")
SHOP, BUS, LUNCH = ("Супермаркет", "Supermarket"), ("Пополнение проездного", "Travel card"), ("Кофейня", "Coffee shop")
HEADER = ("Дата;Описание;Категория;Сумма;Остаток", "Date;Description;Category;Amount;Balance")


def sample_statement(today: date, language: str) -> str:
    """Eight months of a made-up person who is paid on the 10th. Ends today, the same for everyone."""
    word = 0 if language == "ru" else 1
    records: list[tuple[date, int, tuple, tuple]] = []
    for back in range(7, -1, -1):
        first = month_start(today, -back)
        chance = Random(f"{first:%Y-%m}")
        fixed = ((10, 385_000, PAY, PAY), (5, -140_000, RENT, HOME), (7, -24_900, LOAN, LOAN),
                 (15, -5_490, PHONE, BILLS), (20, -9_990, INTERNET, BILLS))
        records += [(on_day(first, day), tenge, text, category) for day, tenge, text, category in fixed]
        for week in range(4):
            for day, low, high, text, category in (
                (2, 9_000, 16_000, SHOP, FOOD), (6, 7_000, 13_000, SHOP, FOOD), (4, 2_500, 4_500, BUS, TRAVEL), (5, 2_000, 6_500, LUNCH, CAFE),
            ):
                records.append((on_day(first, week * 7 + day), -chance.randrange(low, high, 100), text, category))
        records.append((on_day(first, 23), -chance.randrange(40_000, 90_000, 500), CLOTHES, CLOTHES))
    records = sorted((record for record in records if record[0] <= today), key=lambda record: (record[0], -record[1]))
    balance, lines = 270_000, [HEADER[word]]
    for day, tenge, text, category in records:
        balance += tenge
        lines.append(f"{day:%d.%m.%Y};{text[word]};{category[word]};{tenge};{balance}")
    return "\n".join(lines) + "\n"
