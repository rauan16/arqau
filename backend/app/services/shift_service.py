"""Worked shifts of people paid by the hour.

An MVP rule, not a payroll calculation: paid hours x the hourly rate. Overtime,
night, weekend and holiday rates, bonuses, taxes and deductions are not counted.
Only an approved shift is money, and only in the calendar month it was worked.
"""

from __future__ import annotations

from datetime import date, datetime
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import local_today
from app.models import (
    EMPLOYMENT_ACTIVE,
    PAY_HOURLY,
    SHIFT_APPROVED,
    SHIFT_REJECTED,
    SHIFT_WAITING,
    Employment,
    SalaryProfile,
    User,
    WorkShift,
)
from app.services import audit_service as audit

DAY_MINUTES = 24 * 60


def shift_amount(minutes: int, hourly_rate_minor: int) -> int:
    """Pay for one shift, rounded down to a tiyin."""
    return minutes * hourly_rate_minor // 60


def refuse(detail: str, code: int = status.HTTP_409_CONFLICT) -> HTTPException:
    return HTTPException(status_code=code, detail=detail)


async def record(
    db: AsyncSession, actor: User, employment: Employment, work_date: date, minutes: int, *, approved: bool
) -> WorkShift:
    """Add a shift. The caller holds the lock on the employment and commits."""
    today = local_today()
    profile = (await db.execute(
        select(SalaryProfile).where(SalaryProfile.employment_id == employment.id, SalaryProfile.status == "active")
        .execution_options(populate_existing=True)
    )).scalar_one_or_none()
    if employment.status != EMPLOYMENT_ACTIVE:
        raise refuse("This employment has ended")
    if profile is None or profile.pay_type != PAY_HOURLY or not profile.hourly_rate_minor:
        raise refuse("Shifts are only for people paid by the hour")
    if work_date > today:
        raise refuse("A shift cannot be in the future", 400)
    if work_date < today.replace(day=1):
        raise refuse("Only shifts of the current month can be added", 400)
    # The same days that the calculation counts.
    starts = [value.date() for value in (employment.start_date, employment.eligible_from, profile.effective_from) if value]
    if starts and work_date < max(starts):
        raise refuse("The shift is before the first working day", 400)
    recorded = (await db.execute(
        select(func.coalesce(func.sum(WorkShift.minutes), 0)).where(
            WorkShift.employment_id == employment.id, WorkShift.work_date == work_date,
            WorkShift.status != SHIFT_REJECTED,
        )
    )).scalar_one()
    if recorded + minutes > DAY_MINUTES:
        raise refuse("More than 24 hours are recorded for this day")
    now = datetime.utcnow()
    shift = WorkShift(
        employer_id=employment.employer_id, employment_id=employment.id, work_date=work_date, minutes=minutes,
        # Kept with the shift: a later change of the rate is for later shifts.
        hourly_rate_minor=profile.hourly_rate_minor, status=SHIFT_APPROVED if approved else SHIFT_WAITING,
        recorded_by_user_id=actor.id, created_at=now,
        decided_by_user_id=actor.id if approved else None, decided_at=now if approved else None,
    )
    db.add(shift)
    await db.flush()
    await _log(db, actor, shift, audit.SHIFT_RECORDED)
    if approved:
        await _log(db, actor, shift, audit.SHIFT_APPROVED)
    return shift


async def decide(db: AsyncSession, actor: User, shift: WorkShift, state: str) -> None:
    """Approve a waiting shift, or reject one that waits or was approved by mistake."""
    allowed = (SHIFT_WAITING,) if state == SHIFT_APPROVED else (SHIFT_WAITING, SHIFT_APPROVED)
    if shift.status not in allowed:
        raise refuse("This shift was already decided")
    shift.status = state
    shift.decided_by_user_id = actor.id
    shift.decided_at = datetime.utcnow()
    await _log(db, actor, shift, audit.SHIFT_APPROVED if state == SHIFT_APPROVED else audit.SHIFT_REJECTED)


async def _log(db: AsyncSession, actor: User, shift: WorkShift, action: str) -> None:
    await audit.record_audit_event(
        db, actor_user_id=actor.id, employer_id=shift.employer_id, action=action, entity_type="work_shift",
        entity_id=shift.id, metadata={
            "employment_id": shift.employment_id, "date": shift.work_date.isoformat(), "minutes": shift.minutes,
        },
    )


async def month_shifts(
    db: AsyncSession, employment_id: str, first: date, last: date
) -> tuple[int, int, int]:
    """(earned, approved minutes, waiting shifts) between two days, both included."""
    earned = minutes = waiting = 0
    rows = await db.execute(
        select(WorkShift.minutes, WorkShift.hourly_rate_minor, WorkShift.status).where(
            WorkShift.employment_id == employment_id, WorkShift.work_date >= first, WorkShift.work_date <= last,
            WorkShift.status != SHIFT_REJECTED,
        )
    )
    for shift_minutes, rate, state in rows:
        if state == SHIFT_APPROVED:
            minutes += shift_minutes
            earned += shift_amount(shift_minutes, rate)
        else:
            waiting += 1
    return earned, minutes, waiting


def amount_or_none(shift: WorkShift, visible: bool) -> Optional[int]:
    return shift_amount(shift.minutes, shift.hourly_rate_minor) if visible else None
