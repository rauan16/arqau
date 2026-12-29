from dataclasses import replace

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from app.core.clock import local_today
from app.database import get_db
from app.models import User, Transaction, Budget, Goal, PlannedBill
from app.schemas.finance import (
    TransactionCreate, TransactionResponse, FinanceSummary,
    BudgetCreate, BudgetResponse, BudgetUpdate, GoalCreate, GoalResponse, GoalUpdate,
    ReserveAdviceResponse, TransactionUpdate, PlannedBillCreate, PlannedBillPayment, PlannedBillResponse, PlannedBillUpdate,
)
from app.schemas.types import MAX_AMOUNT_MINOR
from app.services.money_overview import category_key, load_money_overview, load_reserve_advice, month_key, next_month_due
from app.api.v1.auth import get_current_user
import uuid

router = APIRouter(tags=["finance"])


@router.get("/finance/summary", response_model=FinanceSummary)
async def get_summary(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    async def total(kind: str) -> int:
        result = await db.execute(
            select(func.coalesce(func.sum(Transaction.amount_minor), 0)).where(
                Transaction.user_id == current_user.id, Transaction.type == kind
            )
        )
        return result.scalar() or 0

    count_result = await db.execute(
        select(func.count(Transaction.id)).where(Transaction.user_id == current_user.id)
    )
    total_income = await total("income")
    total_expense = await total("expense")
    month = await load_money_overview(db, current_user.id, local_today())
    return FinanceSummary(
        total_income_minor=total_income,
        total_expense_minor=total_expense,
        net_balance_minor=total_income - total_expense,
        transaction_count=count_result.scalar() or 0,
        month_start=month.period_start.isoformat(),
        month_end=month.period_end.isoformat(),
        month_income_minor=month.income_minor,
        month_expense_minor=month.expense_minor,
        month_net_minor=month.net_minor,
        carried_over_minor=month.carried_over_minor,
        bills_unpaid_minor=month.bills_minor,
        budgets_set_aside_minor=month.set_aside_minor,
        goals_set_aside_minor=month.goals_minor,
        reserve_minor=month.reserve_minor,
        safe_to_spend_minor=month.safe_to_spend_minor,
        safe_to_spend_per_day_minor=month.safe_to_spend_per_day_minor,
        days_left_in_month=month.days_left,
    )


@router.get("/finance/reserve-advice", response_model=ReserveAdviceResponse)
async def get_reserve_advice(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    overview = await load_money_overview(db, current_user.id, local_today())
    bills = (await db.execute(select(PlannedBill).where(PlannedBill.user_id == current_user.id))).scalars().all()
    advice = await load_reserve_advice(db, current_user.id, overview, bills)
    safe = None
    if advice.reserve_minor is not None:
        safe = replace(overview, reserve_minor=advice.reserve_minor).safe_to_spend_minor
    return ReserveAdviceResponse(
        status=advice.outlook.status,
        next_pay=advice.outlook.next_pay,
        usual_pay_minor=advice.outlook.usual_pay_minor,
        need_minor=advice.outlook.need_minor,
        covered_minor=advice.covered_minor,
        reserve_minor=advice.reserve_minor,
        safe_to_spend_minor=safe,
    )


@router.get("/transactions", response_model=list[TransactionResponse])
async def get_transactions(limit: int = Query(100, ge=1, le=500), offset: int = Query(0, ge=0), current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(Transaction).where(Transaction.user_id == current_user.id).order_by(
            Transaction.date.desc().nulls_last(), Transaction.created_at.desc()
        ).limit(limit).offset(offset)
    )
    txs = result.scalars().all()
    return [
        TransactionResponse(
            id=tx.id,
            user_id=tx.user_id,
            type=tx.type,
            amount_minor=tx.amount_minor,
            category=tx.category,
            merchant=tx.merchant,
            description=tx.description,
            date=tx.date,
            created_at=tx.created_at.isoformat() if tx.created_at else None,
        )
        for tx in txs
    ]


@router.post("/transactions", response_model=TransactionResponse)
async def create_transaction(data: TransactionCreate, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    tx = Transaction(
        id=str(uuid.uuid4()),
        user_id=current_user.id,
        type=data.type,
        amount_minor=data.amount_minor,
        category=data.category,
        merchant=data.merchant,
        description=data.description,
        date=data.date or local_today().isoformat(),
    )
    db.add(tx)
    await db.commit()
    await db.refresh(tx)
    return TransactionResponse(
        id=tx.id,
        user_id=tx.user_id,
        type=tx.type,
        amount_minor=tx.amount_minor,
        category=tx.category,
        merchant=tx.merchant,
        description=tx.description,
        date=tx.date,
        created_at=tx.created_at.isoformat() if tx.created_at else None,
    )


@router.put("/transactions/{tx_id}", response_model=TransactionResponse)
async def update_transaction(tx_id: str, data: TransactionUpdate, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Transaction).where(Transaction.id == tx_id, Transaction.user_id == current_user.id))
    tx = result.scalar_one_or_none()
    if not tx:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Transaction not found")
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(tx, key, value)
    await db.commit()
    await db.refresh(tx)
    return TransactionResponse(
        id=tx.id,
        user_id=tx.user_id,
        type=tx.type,
        amount_minor=tx.amount_minor,
        category=tx.category,
        merchant=tx.merchant,
        description=tx.description,
        date=tx.date,
        created_at=tx.created_at.isoformat() if tx.created_at else None,
    )


@router.delete("/transactions/{tx_id}")
async def delete_transaction(tx_id: str, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Transaction).where(Transaction.id == tx_id, Transaction.user_id == current_user.id))
    tx = result.scalar_one_or_none()
    if not tx:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Transaction not found")
    await db.delete(tx)
    await db.commit()
    return None


async def _budget_responses(db: AsyncSession, user_id: str) -> list[BudgetResponse]:
    overview = await load_money_overview(db, user_id, local_today())
    return [
        BudgetResponse(
            id=budget.id,
            user_id=user_id,
            category=budget.category,
            limit_minor=budget.limit_minor,
            spent_minor=budget.spent_minor,
            period=budget.period,
            remaining_minor=budget.remaining_minor,
        )
        for budget in overview.budgets
    ]


async def _forbid_duplicate_budget(db: AsyncSession, budget: Budget) -> None:
    """Two budgets for one category would count the same expense twice."""
    result = await db.execute(
        select(Budget.category).where(Budget.user_id == budget.user_id, Budget.id != budget.id)
    )
    if category_key(budget.category) in {category_key(item) for item in result.scalars()}:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A budget for this category already exists",
        )


async def _save_budget(db: AsyncSession, budget: Budget) -> BudgetResponse:
    budget_id, user_id = budget.id, budget.user_id
    await db.commit()
    return next(item for item in await _budget_responses(db, user_id) if item.id == budget_id)


@router.get("/budgets", response_model=list[BudgetResponse])
async def get_budgets(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return await _budget_responses(db, current_user.id)


@router.post("/budgets", response_model=BudgetResponse)
async def create_budget(data: BudgetCreate, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    budget = Budget(
        id=str(uuid.uuid4()),
        user_id=current_user.id,
        category=data.category,
        limit_minor=data.limit_minor,
        period=data.period or "monthly",
    )
    await _forbid_duplicate_budget(db, budget)
    db.add(budget)
    return await _save_budget(db, budget)


@router.put("/budgets/{budget_id}", response_model=BudgetResponse)
async def update_budget(budget_id: str, data: BudgetUpdate, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Budget).where(Budget.id == budget_id, Budget.user_id == current_user.id))
    budget = result.scalar_one_or_none()
    if not budget:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Budget not found")
    changes = data.model_dump(exclude_unset=True)
    for key, value in changes.items():
        setattr(budget, key, value)
    if "category" in changes:
        await _forbid_duplicate_budget(db, budget)
    return await _save_budget(db, budget)


@router.delete("/budgets/{budget_id}")
async def delete_budget(budget_id: str, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Budget).where(Budget.id == budget_id, Budget.user_id == current_user.id))
    budget = result.scalar_one_or_none()
    if not budget:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Budget not found")
    await db.delete(budget)
    await db.commit()
    return None


def _progress_pct(current_minor: int | None, target_minor: int) -> int:
    if target_minor <= 0:
        return 0
    return min(100, (current_minor or 0) * 100 // target_minor)


def _goal_response(goal: Goal) -> GoalResponse:
    return GoalResponse(
        id=goal.id,
        user_id=goal.user_id,
        title=goal.title,
        target_minor=goal.target_minor,
        current_minor=goal.current_minor,
        deadline=goal.deadline,
        status=goal.status,
        progress_pct=goal.progress_pct,
        monthly_plan_minor=goal.monthly_plan_minor,
        saved_this_month_minor=(
            (goal.month_saved_minor or 0) if goal.saved_month == month_key(local_today()) else 0
        ),
    )


@router.get("/goals", response_model=list[GoalResponse])
async def get_goals(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Goal).where(Goal.user_id == current_user.id))
    return [_goal_response(goal) for goal in result.scalars()]


@router.post("/goals", response_model=GoalResponse)
async def create_goal(data: GoalCreate, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    progress_pct = _progress_pct(data.current_minor, data.target_minor)
    goal = Goal(
        id=str(uuid.uuid4()),
        user_id=current_user.id,
        title=data.title,
        target_minor=data.target_minor,
        current_minor=data.current_minor or 0,
        deadline=data.deadline,
        status="active",
        progress_pct=progress_pct,
        monthly_plan_minor=data.monthly_plan_minor,
    )
    db.add(goal)
    await db.commit()
    await db.refresh(goal)
    return _goal_response(goal)


@router.put("/goals/{goal_id}", response_model=GoalResponse)
async def update_goal(goal_id: str, data: GoalUpdate, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(Goal).where(Goal.id == goal_id, Goal.user_id == current_user.id).with_for_update()
    )
    goal = result.scalar_one_or_none()
    if not goal:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Goal not found")
    changes = data.model_dump(exclude_unset=True)
    if "add_minor" in changes:
        added = changes.pop("add_minor")
        changes["current_minor"] = (goal.current_minor or 0) + added
        if changes["current_minor"] > MAX_AMOUNT_MINOR:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Saved amount is too large")
        # This month's saving is no longer free to spend this month.
        month = month_key(local_today())
        earlier = (goal.month_saved_minor or 0) if goal.saved_month == month else 0
        goal.saved_month, goal.month_saved_minor = month, min(MAX_AMOUNT_MINOR, earlier + added)
    for key, value in changes.items():
        setattr(goal, key, value)
    goal.progress_pct = _progress_pct(goal.current_minor, goal.target_minor)
    await db.commit()
    await db.refresh(goal)
    return _goal_response(goal)


@router.delete("/goals/{goal_id}")
async def delete_goal(goal_id: str, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Goal).where(Goal.id == goal_id, Goal.user_id == current_user.id))
    goal = result.scalar_one_or_none()
    if not goal:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Goal not found")
    await db.delete(goal)
    await db.commit()
    return None


def _bill_response(bill: PlannedBill) -> PlannedBillResponse:
    finished = bill.paid_on is not None and not bill.repeats_monthly
    return PlannedBillResponse(
        id=bill.id,
        title=bill.title,
        amount_minor=bill.amount_minor,
        category=bill.category,
        due_date=bill.due_date,
        repeats_monthly=bill.repeats_monthly,
        paid_on=bill.paid_on,
        status="paid" if finished else "overdue" if bill.due_date < local_today() else "due",
    )


async def _own_bill(db: AsyncSession, bill_id: str, user_id: str) -> PlannedBill:
    result = await db.execute(
        select(PlannedBill)
        .where(PlannedBill.id == bill_id, PlannedBill.user_id == user_id)
        .with_for_update()
    )
    bill = result.scalar_one_or_none()
    if not bill:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Bill not found")
    return bill


@router.get("/planned-bills", response_model=list[PlannedBillResponse])
async def get_planned_bills(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(PlannedBill)
        .where(PlannedBill.user_id == current_user.id)
        .order_by(PlannedBill.due_date, PlannedBill.id)
    )
    return [_bill_response(bill) for bill in result.scalars()]


@router.post("/planned-bills", response_model=PlannedBillResponse, status_code=status.HTTP_201_CREATED)
async def create_planned_bill(data: PlannedBillCreate, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    bill = PlannedBill(
        id=str(uuid.uuid4()),
        user_id=current_user.id,
        due_day=data.due_date.day,
        **data.model_dump(),
    )
    db.add(bill)
    await db.commit()
    return _bill_response(bill)


@router.put("/planned-bills/{bill_id}", response_model=PlannedBillResponse)
async def update_planned_bill(bill_id: str, data: PlannedBillUpdate, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    bill = await _own_bill(db, bill_id, current_user.id)
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(bill, key, value)
    if data.due_date is not None:
        bill.due_day = data.due_date.day
    await db.commit()
    return _bill_response(bill)


@router.post("/planned-bills/{bill_id}/pay", response_model=PlannedBillResponse)
async def pay_planned_bill(bill_id: str, data: PlannedBillPayment, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Note that a bill was paid. ARQAU does not move any money.

    The expense is recorded in the same transaction unless the person already
    has it. Otherwise the money would look free again.
    """
    user_id = current_user.id
    bill = await _own_bill(db, bill_id, user_id)
    # A repeated click carries the old date and must not pay the next month.
    if bill.due_date != data.due_date or (bill.paid_on and not bill.repeats_monthly):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This payment is already recorded")
    today = local_today()
    if data.record_expense:
        db.add(Transaction(
            id=str(uuid.uuid4()),
            user_id=user_id,
            type="expense",
            amount_minor=bill.amount_minor,
            category=bill.category or bill.title,
            description=bill.title,
            date=today.isoformat(),
        ))
    bill.paid_on = today
    if bill.repeats_monthly:
        bill.due_date = next_month_due(bill.due_date, bill.due_day)
    await db.commit()
    return _bill_response(bill)


@router.delete("/planned-bills/{bill_id}")
async def delete_planned_bill(bill_id: str, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    await db.delete(await _own_bill(db, bill_id, current_user.id))
    await db.commit()
    return None
