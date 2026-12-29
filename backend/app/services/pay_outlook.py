"""How much has to last until the next pay, from the person's own records.

Finds the usual pay and the repeating payments, describes the last months the way the
model was trained to read them, and asks the model (reserve_model) for the need. The
same steps, written for arrays, are tested on real accounts in scripts/benchmark_real.py;
tests/test_pay_outlook.py checks that both give the same numbers.

No database and no AI provider. Amounts are integer minor units.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta
from itertools import accumulate
from statistics import median
from typing import Iterable, Optional

from app.services.reserve_model import predict_need

# Everything the calculation looks at: six pay periods, and the way back to the first.
HISTORY_DAYS = 250
PAST_CYCLES = 6
MIN_CYCLES = 3
# ARQAU sees records, not the bank account, and people with little on the account also
# spend less before pay. Told of too small a balance, the model asks for too little, so
# it never hears of less than two months of pay. See benchmark/real/README.md.
SMALLEST_BALANCE = 2.0
# Never more than the person's own worst stretch before pay, and a quarter on top. In the
# data, people who spend little sometimes take out large savings, and the model expects that.
WORST_STRETCH = 1.25

READY, TOO_SHORT, NO_REGULAR_PAY = "ready", "too_short", "no_regular_pay"


@dataclass(frozen=True)
class Flow:
    """One record. Income is above zero, an expense below."""

    day: date
    amount: float


@dataclass(frozen=True)
class RegularPayment:
    amount: float
    day_of_month: int
    last_paid: date


@dataclass(frozen=True)
class PayOutlook:
    status: str
    next_pay: Optional[date] = None
    usual_pay_minor: Optional[int] = None
    # What has to last until the next pay.
    need_minor: Optional[int] = None


def month_start(day: date, months: int = 0) -> date:
    """The first of the month, that many months later (or earlier)."""
    index = day.year * 12 + day.month - 1 + months
    return date(index // 12, index % 12 + 1, 1)


def on_day(first: date, day_of_month: int) -> date:
    """That day of the month, or its last day when the month is shorter."""
    return min(first + timedelta(days=day_of_month - 1), month_start(first, 1) - timedelta(days=1))


def find_pay(flows: list[Flow], today: date) -> Optional[tuple[int, float]]:
    """(day of the month, amount), if the last three full months show a pattern."""
    found = []
    for back in (3, 2, 1):
        start, end = month_start(today, -back), month_start(today, 1 - back)
        income = [flow for flow in flows if start <= flow.day < end and flow.amount > 0]
        if not income:
            return None
        found.append(max(income, key=lambda flow: flow.amount))
    days, amounts = [flow.day.day for flow in found], [flow.amount for flow in found]
    usual = median(amounts)
    if max(days) - min(days) > 3 or min(amounts) < usual / 2 or max(amounts) > usual * 2:
        return None
    return median(days), usual


def find_payments(flows: list[Flow], today: date, smallest: float) -> list[RegularPayment]:
    """The same amount in each of three months, 25 to 36 days apart."""
    by_amount: dict[float, list[date]] = {}
    for flow in flows:
        if flow.amount <= -smallest and today - timedelta(days=100) < flow.day <= today:
            by_amount.setdefault(-flow.amount, []).append(flow.day)
    payments = []
    for amount, days in sorted(by_amount.items()):
        days.sort()
        if len(days) >= 3 and all(25 <= (b - a).days <= 36 for a, b in zip(days, days[1:])):
            payments.append(RegularPayment(amount, int(median(day.day for day in days)), days[-1]))
    return payments


def still_due(payments: Iterable[RegularPayment], until: date) -> float:
    """What they still cost up to and including `until`. An overdue one is still owed."""
    total = 0.0
    for payment in payments:
        month = 1
        while on_day(month_start(payment.last_paid, month), payment.day_of_month) <= until:
            total += payment.amount
            month += 1
    return total


def next_pay_date(pay_day: int, today: date) -> date:
    this_month = on_day(month_start(today), pay_day)
    return this_month if this_month > today else on_day(month_start(today, 1), pay_day)


def describe(flows: list[Flow], today: date, balance: float, smallest: Optional[float] = None) -> Optional[dict]:
    """What the model reads, in months of pay, with `next_pay` and `pay`. None without a regular pay."""
    flows = sorted((flow for flow in flows if flow.day <= today), key=lambda flow: flow.day)
    pay = find_pay(flows, today)
    if pay is None:
        return None
    pay_day, usual = pay
    next_pay = next_pay_date(pay_day, today)
    ahead = (next_pay - today).days
    payments = find_payments(flows, today, usual / 100 if smallest is None else smallest)
    regular = {payment.amount for payment in payments}

    first = flows[0].day
    daily = [0.0] * ((today - first).days + 1)
    for flow in flows:
        daily[(flow.day - first).days] += flow.amount
    path = list(accumulate(daily))
    dips = []
    for back in range(1, PAST_CYCLES + 1):
        end = on_day(month_start(next_pay, -back), pay_day)
        start = end - timedelta(days=ahead)
        if start >= first and end <= today:
            stretch = path[(start - first).days : (end - first).days]
            dips.append(stretch[0] - min(stretch))

    def spent(after: date, until: date) -> float:
        return sum(-flow.amount for flow in flows if flow.amount < 0 and after < flow.day <= until)

    last_month = month_start(today, -1), month_start(today)
    everyday = sum(
        -flow.amount for flow in flows
        if flow.amount < 0 and -flow.amount not in regular and last_month[0] <= flow.day < last_month[1]
    )
    windows = [today - timedelta(days=30 * n) for n in range(4)]
    amounts = {
        "balance": balance,
        "bills_pay": still_due(payments, next_pay - timedelta(days=1)),
        "everyday": everyday,
        **{f"spent_{n}": spent(windows[n + 1], windows[n]) for n in range(3)},
    }
    if dips:
        amounts |= {
            "dip_last": dips[0], "dip_mean": sum(dips) / len(dips), "dip_max": max(dips),
            "dip_mean3": sum(dips[:3]) / len(dips[:3]), "dip_max3": max(dips[:3]),
        }
    return {
        "next_pay": next_pay, "pay": usual, "cycles": len(dips), "ahead": ahead,
        **{name: amount / usual for name, amount in amounts.items()},
    }


def pay_outlook(flows: list[Flow], today: date, balance: int) -> PayOutlook:
    """`balance` is the money the person has now, as far as ARQAU knows."""
    known = describe(flows, today, balance)
    if known is None:
        # Three full months are the least that can show a pattern.
        short = not flows or min(flow.day for flow in flows) >= month_start(today, -2)
        return PayOutlook(TOO_SHORT if short else NO_REGULAR_PAY)
    if known["cycles"] < MIN_CYCLES:
        return PayOutlook(TOO_SHORT, known["next_pay"], round(known["pay"]))
    known["balance"] = max(known["balance"], SMALLEST_BALANCE)
    need = min(predict_need(known), WORST_STRETCH * known["dip_max"]) * known["pay"]
    return PayOutlook(READY, known["next_pay"], round(known["pay"]), round(need))
