"""Bank statement (CSV): look first, then add. The file itself is never stored."""

import uuid
from collections import Counter
from dataclasses import dataclass
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.auth import get_current_user
from app.core.clock import local_today
from app.database import get_db
from app.models import FinancialSettings, PlannedBill, Transaction, User
from app.schemas.statement import (
    StatementBill, StatementExample, StatementFile, StatementImport, StatementLine, StatementPreview, StatementResult,
)
from app.schemas.types import MAX_AMOUNT_MINOR
from app.services.money_overview import _entry_day, load_money_overview, month_key
from app.services.pay_outlook import Flow, pay_outlook
from app.services.statement import (
    FoundBill, Row, Statement, StatementError, find_bills, read_statement, sample_statement, without_known,
)

router = APIRouter(prefix="/finance/statement", tags=["finance"])


@dataclass(frozen=True)
class _Reading:
    statement: Statement
    new: list[Row]
    bills: list[FoundBill]
    replaces: bool


async def _read(db: AsyncSession, user: User, content: str) -> _Reading:
    today = local_today()
    try:
        statement = read_statement(content, today)
    except StatementError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    replaces = user.demo_sandbox_id is not None
    if replaces:
        return _Reading(statement, statement.rows, find_bills(statement.rows, today), True)
    own = (await db.execute(select(Transaction).where(Transaction.user_id == user.id))).scalars()
    known = Counter((_entry_day(t), t.amount_minor if t.type == "income" else -t.amount_minor) for t in own)
    amounts = set((await db.execute(select(PlannedBill.amount_minor).where(PlannedBill.user_id == user.id))).scalars())
    bills = [bill for bill in find_bills(statement.rows, today) if bill.amount_minor not in amounts]
    return _Reading(statement, without_known(statement.rows, known), bills, False)


@router.get("/example", response_model=StatementExample)
async def get_example(language: Literal["en", "ru"] = "en", _: User = Depends(get_current_user)):
    """Eight months of a made-up person, up to today."""
    return StatementExample(content=sample_statement(local_today(), language))


@router.post("/preview", response_model=StatementPreview)
async def preview(data: StatementFile, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """What the file holds. Nothing is saved."""
    found = await _read(db, current_user, data.content)
    rows, today = found.statement.rows, local_today()
    outlook = pay_outlook([Flow(row.day, row.amount_minor) for row in rows], today, 0)
    return StatementPreview(
        first_day=min(row.day for row in rows),
        last_day=max(row.day for row in rows),
        found=len(rows),
        new=len(found.new),
        duplicates=len(rows) - len(found.new),
        skipped=found.statement.skipped,
        income_minor=sum(row.amount_minor for row in rows if row.amount_minor > 0),
        expense_minor=-sum(row.amount_minor for row in rows if row.amount_minor < 0),
        balance_minor=found.statement.balance_now(today),
        pay_status=outlook.status,
        usual_pay_minor=outlook.usual_pay_minor,
        next_pay=outlook.next_pay,
        bills=[StatementBill(title=bill.title, amount_minor=bill.amount_minor, due_date=bill.due_date) for bill in found.bills],
        newest=[
            StatementLine(date=row.day, amount_minor=row.amount_minor, text=row.text, category=row.category)
            for row in sorted(rows, key=lambda row: row.day, reverse=True)[:5]
        ],
        replaces=found.replaces,
    )


@router.post("/import", response_model=StatementResult)
async def import_statement(
    data: StatementImport, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    # One at a time for a person: a second press must see what the first one added.
    await db.execute(select(User.id).where(User.id == current_user.id).with_for_update())
    found = await _read(db, current_user, data.content)
    today = local_today()
    if found.replaces:
        for model in (Transaction, PlannedBill):
            await db.execute(delete(model).where(model.user_id == current_user.id))
    now = datetime.utcnow()
    db.add_all(
        Transaction(
            id=str(uuid.uuid4()), user_id=current_user.id, type="income" if row.amount_minor > 0 else "expense",
            amount_minor=abs(row.amount_minor), category=row.category or None, merchant=row.text or None,
            date=row.day.isoformat(), created_at=now,
        )
        for row in found.new
    )
    bills = [bill for bill in found.bills if bill.amount_minor in data.bills]
    db.add_all(
        PlannedBill(
            id=str(uuid.uuid4()), user_id=current_user.id, title=bill.title, amount_minor=bill.amount_minor,
            category=bill.category or None, due_date=bill.due_date, due_day=bill.due_day, repeats_monthly=True,
        )
        for bill in bills
    )
    await db.flush()
    settings = await db.get(FinancialSettings, current_user.id)
    if settings and found.replaces:
        settings.carried_over_minor = settings.carried_over_month = None
    balance = found.statement.balance_now(today)
    if data.use_balance and balance is not None:
        if settings is None:
            settings = FinancialSettings(user_id=current_user.id)
            db.add(settings)
        month = await load_money_overview(db, current_user.id, today)
        # So that income, expenses and this add up to the money on the account.
        settings.carried_over_minor = min(max(0, balance - month.net_minor), MAX_AMOUNT_MINOR)
        settings.carried_over_month = month_key(today)
        settings.updated_at = now
    await db.commit()
    return StatementResult(added=len(found.new), duplicates=len(found.statement.rows) - len(found.new), bills=len(bills))
