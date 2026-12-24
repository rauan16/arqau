"""The single source of truth for budgets, monthly totals and safe-to-spend.

Used by the finance API, the financial context and the AI, so every screen and
every AI answer reports the same figures. Integer tiyin only, no AI.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, timedelta
from typing import Iterable, Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Budget, Transaction

# Purchase scenario outcomes.
PURCHASE_FITS = "fits"
PURCHASE_USES_BUDGETS = "uses_budgets"
PURCHASE_EXCEEDS_INCOME = "exceeds_income"
PURCHASE_NO_INCOME = "no_income_recorded"


def category_key(category: Optional[str]) -> str:
    """"Food", "food " and "FOOD" are the same category."""
    return " ".join((category or "").split()).casefold()


def month_window(day: date) -> tuple[date, date]:
    """First day of the month and first day of the next one."""
    start = day.replace(day=1)
    return start, (start + timedelta(days=32)).replace(day=1)


def budget_window(period: Optional[str], day: date) -> Optional[tuple[date, date]]:
    """Start and exclusive end of a budget period, or None for all time.

    Unknown periods count all time, so a custom period never silently produces
    an artificially low spend.
    """
    if period == "weekly":
        start = day - timedelta(days=day.weekday())
        return start, start + timedelta(days=7)
    if period in ("monthly", None):
        return month_window(day)
    return None


@dataclass(frozen=True)
class Entry:
    type: str
    amount_minor: int
    category: str
    day: Optional[date]


@dataclass(frozen=True)
class CategoryTotal:
    category: str
    amount_minor: int
    transaction_count: int


@dataclass(frozen=True)
class BudgetStatus:
    id: str
    category: str
    period: str
    limit_minor: int
    spent_minor: int

    @property
    def remaining_minor(self) -> int:
        return self.limit_minor - self.spent_minor


@dataclass(frozen=True)
class MoneyOverview:
    as_of: date
    period_start: date
    period_end: date
    has_transactions: bool
    income_minor: int
    expense_minor: int
    expense_count: int
    categories: list[CategoryTotal] = field(default_factory=list)
    budgets: list[BudgetStatus] = field(default_factory=list)

    @property
    def net_minor(self) -> int:
        return self.income_minor - self.expense_minor

    @property
    def set_aside_minor(self) -> int:
        """Budget money not spent yet."""
        return sum(max(0, budget.remaining_minor) for budget in self.budgets)

    @property
    def safe_to_spend_minor(self) -> Optional[int]:
        """Recorded income - expenses - unspent budgets. Unknown without income."""
        if self.income_minor <= 0:
            return None
        return max(0, self.net_minor - self.set_aside_minor)

    @property
    def days_left(self) -> int:
        """Days left in the month, today included."""
        return (self.period_end - self.as_of).days + 1

    @property
    def safe_to_spend_per_day_minor(self) -> Optional[int]:
        safe = self.safe_to_spend_minor
        return None if safe is None else safe // max(1, self.days_left)


def _entry_day(transaction: Transaction) -> Optional[date]:
    if transaction.date:
        try:
            return date.fromisoformat(str(transaction.date)[:10])
        except ValueError:
            pass
    return transaction.created_at.date() if transaction.created_at else None


def _in_window(day: Optional[date], window: Optional[tuple[date, date]]) -> bool:
    if window is None:
        return True
    return day is not None and window[0] <= day < window[1]


def summarize(entries: Iterable[Entry], budgets: Iterable[Budget], as_of: date) -> MoneyOverview:
    entries = list(entries)
    window = month_window(as_of)
    month = [entry for entry in entries if _in_window(entry.day, window)]
    expenses = [entry for entry in month if entry.type == "expense"]

    totals: dict[str, CategoryTotal] = {}
    for entry in expenses:
        key = category_key(entry.category)
        known = totals.get(key)
        totals[key] = CategoryTotal(
            category=known.category if known else " ".join((entry.category or "").split()),
            amount_minor=(known.amount_minor if known else 0) + entry.amount_minor,
            transaction_count=(known.transaction_count if known else 0) + 1,
        )

    statuses = []
    for budget in budgets:
        budget_days = budget_window(budget.period, as_of)
        key = category_key(budget.category)
        statuses.append(
            BudgetStatus(
                id=budget.id,
                category=budget.category,
                period=budget.period or "monthly",
                limit_minor=budget.limit_minor,
                spent_minor=sum(
                    entry.amount_minor
                    for entry in entries
                    if entry.type == "expense"
                    and category_key(entry.category) == key
                    and _in_window(entry.day, budget_days)
                ),
            )
        )

    return MoneyOverview(
        as_of=as_of,
        period_start=window[0],
        period_end=window[1] - timedelta(days=1),
        has_transactions=bool(entries),
        income_minor=sum(entry.amount_minor for entry in month if entry.type == "income"),
        expense_minor=sum(entry.amount_minor for entry in expenses),
        expense_count=len(expenses),
        categories=sorted(totals.values(), key=lambda item: (-item.amount_minor, item.category)),
        budgets=statuses,
    )


async def load_money_overview(db: AsyncSession, user_id: str, as_of: date) -> MoneyOverview:
    transactions = (
        await db.execute(select(Transaction).where(Transaction.user_id == user_id))
    ).scalars().all()
    budgets = (
        await db.execute(
            select(Budget).where(Budget.user_id == user_id).order_by(Budget.category, Budget.id)
        )
    ).scalars().all()
    return summarize(
        (Entry(t.type, t.amount_minor, t.category or "", _entry_day(t)) for t in transactions),
        budgets,
        as_of,
    )


def analyze_purchase(
    overview: MoneyOverview, amount_minor: int, category: Optional[str] = None
) -> dict:
    """What a purchase would do to this month's money. Read-only arithmetic.

    A purchase in a budgeted category uses that budget first, because the money
    was already set aside for it.
    """
    key = category_key(category)
    budget = next(
        (item for item in overview.budgets if key and category_key(item.category) == key), None
    )
    from_budget = min(amount_minor, max(0, budget.remaining_minor)) if budget else 0
    net_after = overview.net_minor - amount_minor
    free_after = net_after - (overview.set_aside_minor - from_budget)

    if overview.income_minor <= 0:
        outcome = PURCHASE_NO_INCOME
    elif net_after < 0:
        outcome = PURCHASE_EXCEEDS_INCOME
    elif free_after < 0:
        outcome = PURCHASE_USES_BUDGETS
    else:
        outcome = PURCHASE_FITS

    known = outcome != PURCHASE_NO_INCOME
    return {
        "outcome": outcome,
        "purchase_amount_minor": amount_minor,
        "category": budget.category if budget else None,
        # Asked for, but there is no such budget: the caller must be told.
        "unbudgeted_category": " ".join(category.split()) if key and not budget else None,
        "period_start": overview.period_start.isoformat(),
        "period_end": overview.period_end.isoformat(),
        "income_minor": overview.income_minor,
        "expense_minor": overview.expense_minor,
        "net_before_minor": overview.net_minor,
        "net_after_minor": net_after,
        "set_aside_in_budgets_minor": overview.set_aside_minor,
        "safe_to_spend_before_minor": overview.safe_to_spend_minor,
        "safe_to_spend_after_minor": max(0, free_after) if known else None,
        "shortfall_minor": max(0, -free_after) if known else None,
        "category_budget_remaining_before_minor": budget.remaining_minor if budget else None,
        "category_budget_remaining_after_minor": (
            budget.remaining_minor - amount_minor if budget else None
        ),
    }
