"""Single records behind the monthly totals, for the copilot.

Bills in the order to pay them, each active goal, and last month's totals. Read
only: every sum comes from money_overview, nothing is calculated a second time.
Names of bills and goals stay on the server (see `provider_view`).
"""

from __future__ import annotations

from datetime import date, timedelta
from typing import Any, Optional

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Goal, Transaction
from app.schemas.ai_copilot import (
    BillFact,
    CopilotDetails,
    GoalFact,
    LastMonthCategory,
    LastMonthFacts,
    MonthFacts,
    SpendingChangeFact,
    SpendingComparisonFacts,
)
from app.services.money_overview import (
    Entry,
    MoneyOverview,
    SpendingChange,
    _entry_day,
    compare_spending,
    month_key,
    month_window,
    same_days_last_month,
    summarize,
)

MAX_BILLS = 8
MAX_GOALS = 5
MAX_CATEGORIES = 5
MAX_CHANGES = 8


def bill_facts(overview: MoneyOverview) -> list[BillFact]:
    """Overdue first, then the nearest date."""
    ordered = sorted(overview.bills, key=lambda bill: (not bill.overdue, bill.due_date, bill.title))
    return [
        BillFact(
            title=bill.title,
            amount_minor=bill.amount_minor,
            due_date=bill.due_date.isoformat(),
            overdue=bill.overdue,
            payments=bill.payments,
        )
        for bill in ordered[:MAX_BILLS]
    ]


def goal_facts(goals: list[Goal], as_of: date) -> list[GoalFact]:
    facts = []
    for goal in goals:
        saved = goal.current_minor or 0
        left = max(0, goal.target_minor - saved)
        this_month = (goal.month_saved_minor or 0) if goal.saved_month == month_key(as_of) else 0
        plan = goal.monthly_plan_minor
        facts.append(
            GoalFact(
                title=goal.title,
                target_minor=goal.target_minor,
                saved_minor=saved,
                left_to_save_minor=left,
                progress_percent=min(100, saved * 100 // goal.target_minor) if goal.target_minor > 0 else 0,
                monthly_plan_minor=plan,
                saved_this_month_minor=this_month,
                # Near the target less than the plan is needed.
                plan_left_this_month_minor=None if plan is None else min(max(0, plan - this_month), left),
            )
        )
    return facts


async def last_month_facts(db: AsyncSession, user_id: str, as_of: date) -> Optional[LastMonthFacts]:
    """Recorded totals of the month before, or None when nothing was recorded."""
    last_day = month_window(as_of)[0] - timedelta(days=1)
    start, end = month_window(last_day)
    rows = (
        await db.execute(
            select(Transaction).where(
                Transaction.user_id == user_id,
                or_(
                    Transaction.date.is_(None),
                    (Transaction.date >= start.isoformat()) & (Transaction.date < end.isoformat()),
                ),
            )
        )
    ).scalars().all()
    month = summarize((Entry(t.type, t.amount_minor, t.category or "", _entry_day(t)) for t in rows), [], last_day)
    if not month.income_minor and not month.expense_minor:
        return None
    return LastMonthFacts(
        month=month_key(last_day),
        last_month_income_minor=month.income_minor,
        last_month_expenses_minor=month.expense_minor,
        categories=[
            LastMonthCategory(category=item.category, last_month_spent_minor=item.amount_minor)
            for item in month.categories[:MAX_CATEGORIES]
        ],
    )


def month_facts(overview: MoneyOverview) -> MonthFacts:
    top = sum(item.amount_minor for item in overview.categories[:MAX_CATEGORIES])
    return MonthFacts(
        money_minor=overview.income_minor + overview.carried_over_minor,
        short_minor=max(0, -overview.free_minor) if overview.money_known else 0,
        other_spending_minor=overview.expense_minor - top,
        days_left=overview.days_left,
    )


def _change_fact(item: SpendingChange) -> SpendingChangeFact:
    return SpendingChangeFact(
        category=item.category,
        current_minor=item.current_minor,
        previous_minor=item.previous_minor,
        direction=item.direction,
        change_minor=item.change_minor,
        change_percent=item.change_percent,
    )


async def spending_comparison_facts(db: AsyncSession, user_id: str, as_of: date) -> Optional[SpendingComparisonFacts]:
    """This month so far against the same days of last month, or None without records from then."""
    start, end = same_days_last_month(as_of)
    rows = (
        await db.execute(
            select(Transaction).where(
                Transaction.user_id == user_id,
                or_(Transaction.date.is_(None), Transaction.date >= start.isoformat()),
            )
        )
    ).scalars().all()
    entries = [Entry(t.type, t.amount_minor, t.category or "", _entry_day(t)) for t in rows]
    dates = [entry.day for entry in entries if entry.day]
    oldest = await db.scalar(select(func.min(Transaction.date)).where(Transaction.user_id == user_id))
    try:
        dates.append(date.fromisoformat(str(oldest or "")[:10]))
    except ValueError:
        pass  # no dated transaction
    # Someone who began later has no earlier spending on record. That is not the same as spending nothing.
    if not dates or min(dates) > end:
        return None
    total, categories = compare_spending(entries, as_of)
    return SpendingComparisonFacts(
        current_start=as_of.replace(day=1).isoformat(),
        current_end=as_of.isoformat(),
        previous_start=start.isoformat(),
        previous_end=end.isoformat(),
        records_start=min(dates).isoformat() if min(dates) > start else None,
        total=_change_fact(total),
        categories=[_change_fact(item) for item in categories[:MAX_CHANGES]],
    )


async def load_details(db: AsyncSession, user_id: str, overview: MoneyOverview) -> CopilotDetails:
    goals = (
        await db.execute(
            select(Goal).where(Goal.user_id == user_id, Goal.status == "active").order_by(Goal.created_at).limit(MAX_GOALS)
        )
    ).scalars().all()
    return CopilotDetails(
        bills=bill_facts(overview),
        goal_plans=goal_facts(list(goals), overview.as_of),
        last_month=await last_month_facts(db, user_id, overview.as_of),
        month=month_facts(overview),
        spending_comparison=await spending_comparison_facts(db, user_id, overview.as_of),
    )


def provider_view(details: CopilotDetails) -> dict[str, Any]:
    """What the model may see: amounts and dates, never the names people wrote."""
    return {
        # "owed", not "amount": a bill still to pay must never pass as money spent.
        "unpaid_bills": [
            {"owed_minor": bill.amount_minor, **bill.model_dump(exclude={"title", "amount_minor"})}
            for bill in details.bills
        ],
        "goal_plans": [goal.model_dump(exclude={"title"}) for goal in details.goal_plans],
        "last_month": details.last_month.model_dump() if details.last_month else None,
        "spending_comparison": details.spending_comparison.model_dump() if details.spending_comparison else None,
        "money_this_month_minor": details.month.money_minor if details.month else None,
        "month_short_minor": details.month.short_minor if details.month else None,
        "days_left_in_month": details.month.days_left if details.month else None,
    }
