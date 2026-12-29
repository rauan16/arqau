"""The single source of truth for budgets, monthly totals and safe-to-spend.

Used by the finance API, the financial context and the AI, so every screen and
every AI answer reports the same figures. Integer tiyin only, no AI.
"""

from __future__ import annotations

from dataclasses import dataclass, field, replace
from datetime import date, timedelta
from typing import Iterable, Optional

from sqlalchemy import exists, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import local_date
from app.models import Budget, FinancialSettings, Goal, PlannedBill, Transaction
from app.services.pay_outlook import HISTORY_DAYS, Flow, PayOutlook, pay_outlook

# Purchase scenario outcomes.
PURCHASE_FITS = "fits"
PURCHASE_USES_BUDGETS = "uses_budgets"
PURCHASE_EXCEEDS_INCOME = "exceeds_income"
PURCHASE_NO_INCOME = "no_income_recorded"

# When free money is not enough, the shortfall is taken in this order.
PROTECTIONS = ("goals", "reserve", "budgets", "bills")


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
    # Weekly budgets: weeks that still start before the month ends.
    weeks_ahead: int = 0

    @property
    def remaining_minor(self) -> int:
        return self.limit_minor - self.spent_minor

    @property
    def reserved_minor(self) -> int:
        """Needed until the end of the month, not only this week."""
        return max(0, self.remaining_minor) + self.limit_minor * self.weeks_ahead


@dataclass(frozen=True)
class BillStatus:
    """An unpaid bill due by the end of the month, overdue ones included."""

    id: str
    title: str
    category: str
    amount_minor: int
    overdue: bool
    # The oldest unpaid date, and how many payments are owed since then.
    due_date: date
    payments: int = 1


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
    bills: list[BillStatus] = field(default_factory=list)
    has_bills: bool = False
    goals_minor: int = 0
    goals_without_plan: bool = False
    # None: never set by the person.
    reserve_minor: Optional[int] = None
    carried_over_minor: int = 0

    @property
    def net_minor(self) -> int:
        return self.income_minor - self.expense_minor

    @property
    def money_left_minor(self) -> int:
        """What is left before anything is set aside."""
        return self.net_minor + self.carried_over_minor

    @property
    def bills_minor(self) -> int:
        return sum(bill.amount_minor for bill in self.bills)

    def bills_in_minor(self, category: str) -> int:
        key = category_key(category)
        return sum(bill.amount_minor for bill in self.bills if category_key(bill.category) == key)

    @property
    def set_aside_minor(self) -> int:
        """Budget money not spent yet, without the part that is for listed bills.

        Together with the bills this reserves the larger of the two amounts for
        a category, never both.
        """
        return sum(
            max(0, budget.reserved_minor - self.bills_in_minor(budget.category))
            for budget in self.budgets
        )

    @property
    def needs_minor(self) -> dict[str, int]:
        """Money that already has a purpose."""
        return {
            "goals": self.goals_minor,
            "reserve": self.reserve_minor or 0,
            "budgets": self.set_aside_minor,
            "bills": self.bills_minor,
        }

    @property
    def money_known(self) -> bool:
        return self.income_minor > 0 or self.carried_over_minor > 0

    @property
    def free_minor(self) -> int:
        """Below zero when the month is already short."""
        return self.money_left_minor - sum(self.needs_minor.values())

    @property
    def safe_to_spend_minor(self) -> Optional[int]:
        """Money without a purpose. Unknown when no income is recorded."""
        return max(0, self.free_minor) if self.money_known else None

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
    return local_date(transaction.created_at) if transaction.created_at else None


def _in_window(day: Optional[date], window: Optional[tuple[date, date]]) -> bool:
    if window is None:
        return True
    return day is not None and window[0] <= day < window[1]


def month_key(day: date) -> str:
    return f"{day:%Y-%m}"


def next_month_due(due_date: date, due_day: int) -> date:
    """The same day next month, or its last day when the month is shorter."""
    start, end = month_window(month_window(due_date)[1])
    return start.replace(day=min(due_day, (end - timedelta(days=1)).day))


def _bill_status(bill: PlannedBill, as_of: date) -> Optional[BillStatus]:
    if bill.due_date >= month_window(as_of)[1] or (bill.paid_on and not bill.repeats_monthly):
        return None
    payments = 1
    if bill.repeats_monthly:  # every missed month is still owed
        payments += (as_of.year - bill.due_date.year) * 12 + as_of.month - bill.due_date.month
    return BillStatus(
        id=bill.id,
        title=bill.title,
        category=bill.category or bill.title,
        amount_minor=bill.amount_minor * payments,
        overdue=bill.due_date < as_of,
        due_date=bill.due_date,
        payments=payments,
    )


def goal_month_minor(goal: Goal, as_of: date) -> int:
    """This month's goal money: what was saved plus the rest of the plan."""
    saved = (goal.month_saved_minor or 0) if goal.saved_month == month_key(as_of) else 0
    if goal.status != "active":
        return saved
    planned = max(0, (goal.monthly_plan_minor or 0) - saved)
    return saved + min(planned, max(0, goal.target_minor - (goal.current_minor or 0)))


def summarize(
    entries: Iterable[Entry],
    budgets: Iterable[Budget],
    as_of: date,
    bills: Iterable[PlannedBill] = (),
    goals: Iterable[Goal] = (),
    settings: Optional[FinancialSettings] = None,
) -> MoneyOverview:
    entries, bills, goals = list(entries), list(bills), list(goals)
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
                weeks_ahead=(
                    (window[1] - budget_days[1] + timedelta(days=6)).days // 7
                    if budget.period == "weekly" and budget_days[1] < window[1]
                    else 0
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
        bills=[status for bill in bills if (status := _bill_status(bill, as_of))],
        has_bills=bool(bills),
        goals_minor=sum(goal_month_minor(goal, as_of) for goal in goals),
        goals_without_plan=any(
            goal.status == "active" and goal.monthly_plan_minor is None for goal in goals
        ),
        reserve_minor=settings.reserve_minor if settings else None,
        carried_over_minor=(
            (settings.carried_over_minor or 0)
            if settings and settings.carried_over_month == month_key(as_of)
            else 0
        ),
    )


async def load_money_overview(db: AsyncSession, user_id: str, as_of: date) -> MoneyOverview:
    budgets = (
        await db.execute(
            select(Budget).where(Budget.user_id == user_id).order_by(Budget.category, Budget.id)
        )
    ).scalars().all()
    query = select(Transaction).where(Transaction.user_id == user_id)
    windows = [budget_window(budget.period, as_of) for budget in budgets]
    if None not in windows:  # only a budget without a known period needs all history
        first = min([month_window(as_of)[0], *(window[0] for window in windows)])
        query = query.where(or_(Transaction.date >= first.isoformat(), Transaction.date.is_(None)))
    transactions = (await db.execute(query)).scalars().all()
    bills = (
        await db.execute(
            select(PlannedBill).where(PlannedBill.user_id == user_id).order_by(PlannedBill.due_date)
        )
    ).scalars().all()
    goals = (await db.execute(select(Goal).where(Goal.user_id == user_id))).scalars().all()
    settings = await db.get(FinancialSettings, user_id)
    overview = summarize(
        (Entry(t.type, t.amount_minor, t.category or "", _entry_day(t)) for t in transactions),
        budgets,
        as_of,
        bills,
        goals,
        settings,
    )
    if settings and settings.reserve_auto:
        advice = await load_reserve_advice(db, user_id, overview, bills)
        if advice.reserve_minor is not None:  # otherwise the reserve the person typed stays
            overview = replace(overview, reserve_minor=advice.reserve_minor)
    if overview.has_transactions:
        return overview
    has_any = await db.scalar(select(exists().where(Transaction.user_id == user_id)))
    return replace(overview, has_transactions=bool(has_any))


@dataclass(frozen=True)
class ReserveAdvice:
    outlook: PayOutlook
    # Bills and budgets already cover a part of the need. The reserve is the rest.
    covered_minor: int = 0
    # None when there is no outlook.
    reserve_minor: Optional[int] = None


async def load_reserve_advice(
    db: AsyncSession, user_id: str, overview: MoneyOverview, bills: Iterable[PlannedBill]
) -> ReserveAdvice:
    """The reserve with which the money should last until the next pay."""
    since = overview.as_of - timedelta(days=HISTORY_DAYS)
    rows = (
        await db.execute(
            select(Transaction).where(
                Transaction.user_id == user_id,
                or_(Transaction.date >= since.isoformat(), Transaction.date.is_(None)),
            )
        )
    ).scalars().all()
    flows = [
        Flow(day, t.amount_minor if t.type == "income" else -t.amount_minor)
        for t in rows
        if (day := _entry_day(t)) and since <= day <= overview.as_of
    ]
    outlook = pay_outlook(flows, overview.as_of, max(0, overview.money_left_minor))
    return reserve_advice(outlook, overview, bills)


def reserve_advice(outlook: PayOutlook, overview: MoneyOverview, bills: Iterable[PlannedBill]) -> ReserveAdvice:
    covered = overview.bills_minor + overview.set_aside_minor
    if outlook.need_minor is None or outlook.next_pay is None:
        return ReserveAdvice(outlook, covered)
    # The person may know of a bill that the records do not show yet.
    known = sum(_owed_before(bill, outlook.next_pay) for bill in bills)
    need = max(outlook.need_minor, known)
    step = 10_000  # whole hundreds of tenge, upwards
    reserve = -(-max(0, need - covered) // step) * step
    return ReserveAdvice(replace(outlook, need_minor=need), covered, reserve)


def _owed_before(bill: PlannedBill, day: date) -> int:
    if bill.paid_on and not bill.repeats_monthly:
        return 0
    due, payments = bill.due_date, 0
    while due < day:
        payments += 1
        if not bill.repeats_monthly:
            break
        due = next_month_due(due, bill.due_day)
    return bill.amount_minor * payments


@dataclass(frozen=True)
class SpendingChange:
    """One category, or all spending, over the same days of two months."""

    category: str
    current_minor: int
    previous_minor: int

    @property
    def direction(self) -> str:
        """"new" means that nothing was spent on it before, so no percentage exists."""
        if self.current_minor == self.previous_minor:
            return "same"
        if not self.previous_minor:
            return "new"
        return "more" if self.current_minor > self.previous_minor else "less"

    @property
    def change_minor(self) -> int:
        """How far apart the two are. `direction` says which way."""
        return abs(self.current_minor - self.previous_minor)

    @property
    def change_percent(self) -> Optional[int]:
        """Rounded. None without an earlier amount, or when it would round to "0%"."""
        if not self.previous_minor:
            return None
        percent = (self.change_minor * 200 + self.previous_minor) // (self.previous_minor * 2)
        return percent if percent or not self.change_minor else None


def same_days_last_month(as_of: date) -> tuple[date, date]:
    """The 1st up to the same day of the previous month, or its last day when it is shorter."""
    last_day = as_of.replace(day=1) - timedelta(days=1)
    return last_day.replace(day=1), last_day.replace(day=min(as_of.day, last_day.day))


def compare_spending(entries: Iterable[Entry], as_of: date) -> tuple[SpendingChange, list[SpendingChange]]:
    """This month so far against the same days of last month: the total, then each category,
    the largest changes first. A month still running is never compared with a whole one."""
    before = same_days_last_month(as_of)
    now = (as_of.replace(day=1), as_of)
    names: dict[str, str] = {}
    sums: dict[str, list[int]] = {}
    for entry in entries:
        if entry.type != "expense" or entry.day is None:
            continue
        index = 0 if now[0] <= entry.day <= now[1] else 1 if before[0] <= entry.day <= before[1] else None
        if index is None:
            continue
        key = category_key(entry.category)
        names.setdefault(key, " ".join((entry.category or "").split()))
        sums.setdefault(key, [0, 0])[index] += entry.amount_minor
    changes = [SpendingChange(names[key], *pair) for key, pair in sums.items()]
    changes.sort(key=lambda item: (-item.change_minor, -item.current_minor, item.category))
    total = SpendingChange("", sum(item.current_minor for item in changes), sum(item.previous_minor for item in changes))
    return total, changes


def _shortfalls(needs: dict[str, int], shortage: int) -> dict[str, int]:
    """Split missing money between the protections, in the order of PROTECTIONS."""
    result = {}
    for kind in PROTECTIONS:
        result[kind] = min(needs[kind], shortage)
        shortage -= result[kind]
    return result


def analyze_purchase(
    overview: MoneyOverview, amount_minor: int, category: Optional[str] = None
) -> dict:
    """What a purchase would do to this month's money. Read-only arithmetic.

    A purchase in a budgeted category uses that budget first, because the money
    was already set aside for it, except the part needed for a listed bill.
    """
    key = category_key(category)
    budget = next(
        (item for item in overview.budgets if key and category_key(item.category) == key), None
    )
    budget_free = 0
    if budget:
        for_bills = overview.bills_in_minor(budget.category)
        budget_free = max(0, min(budget.remaining_minor, budget.reserved_minor - for_bills))
    from_budget = min(amount_minor, budget_free)

    left_before = overview.money_left_minor
    left_after = left_before - amount_minor
    needs_before = overview.needs_minor
    needs_after = {**needs_before, "budgets": needs_before["budgets"] - from_budget}
    free_after = left_after - sum(needs_after.values())
    short_before = _shortfalls(needs_before, max(0, -overview.free_minor))
    short_after = _shortfalls(needs_after, max(0, -free_after))
    broken = [kind for kind in PROTECTIONS if short_after[kind] > short_before[kind]]
    over_budget = budget is not None and budget.remaining_minor < amount_minor

    known = overview.money_known
    if not known:
        outcome, verdict = PURCHASE_NO_INCOME, "unknown"
    elif left_after < 0:
        outcome, verdict = PURCHASE_EXCEEDS_INCOME, "exceeds_money_left"
    elif free_after < 0:
        outcome = PURCHASE_USES_BUDGETS
        verdict = f"uses_{broken[0]}" if broken else "already_short"
    else:
        outcome, verdict = PURCHASE_FITS, "over_budget" if over_budget else "covered"

    reasons = []
    if known:
        if overview.free_minor < 0:
            reasons.append("already_short")
        if left_after < 0:
            reasons.append("exceeds_money_left")
        reasons += [f"uses_{kind}" for kind in broken]
        if over_budget:
            reasons.append("over_category_budget")

    missing = []
    if not known:
        missing.append("income")
    if not overview.has_bills:
        missing.append("bills")
    if overview.reserve_minor is None:
        missing.append("reserve")
    if overview.goals_without_plan:
        missing.append("goal_plan")
    if key and not budget:
        missing.append("category_budget")

    return {
        "outcome": outcome,
        "verdict": verdict,
        # The most that breaks nothing. Zero when the month is already short.
        "safer_amount_minor": (
            (overview.free_minor + budget_free if overview.free_minor >= 0 else 0) if known else None
        ),
        "protections": [
            {
                "kind": kind,
                "needed_minor": needs_after[kind],
                "covered_minor": needs_after[kind] - short_after[kind],
                "short_minor": short_after[kind],
                "short_before_minor": short_before[kind],
            }
            for kind in PROTECTIONS
        ] if known else [],
        "reasons": reasons,
        "missing_data": missing,
        "purchase_amount_minor": amount_minor,
        "category": budget.category if budget else None,
        # Asked for, but there is no such budget: the caller must be told.
        "unbudgeted_category": " ".join(category.split()) if key and not budget else None,
        "period_start": overview.period_start.isoformat(),
        "period_end": overview.period_end.isoformat(),
        "income_minor": overview.income_minor,
        "carried_over_minor": overview.carried_over_minor,
        "expense_minor": overview.expense_minor,
        "net_before_minor": left_before,
        "net_after_minor": left_after,
        "set_aside_in_budgets_minor": overview.set_aside_minor,
        "safe_to_spend_before_minor": overview.safe_to_spend_minor,
        "safe_to_spend_after_minor": max(0, free_after) if known else None,
        "shortfall_minor": max(0, -free_after) if known else None,
        "category_budget_remaining_before_minor": budget.remaining_minor if budget else None,
        "category_budget_remaining_after_minor": (
            budget.remaining_minor - amount_minor if budget else None
        ),
    }
