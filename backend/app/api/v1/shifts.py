"""Shifts of people paid by the hour. The rules are in services/shift_service."""

from fastapi import APIRouter, Depends, status
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.auth import get_current_user
from app.core.authorization import (
    EMPLOYEES_VIEW,
    SALARY_VIEW,
    SHIFTS_DECIDE,
    assert_company_permission,
    assert_employment_permission,
    not_found,
)
from app.core.clock import local_today
from app.database import get_db
from app.models import (
    EMPLOYMENT_ACTIVE,
    PAY_HOURLY,
    SHIFT_APPROVED,
    SHIFT_REJECTED,
    SHIFT_WAITING,
    Department,
    Employee,
    Employment,
    SalaryProfile,
    User,
    WorkShift,
)
from app.schemas.shift import CompanyShiftCreate, CompanyShiftRead, CompanyShifts, ShiftCreate, ShiftPerson, ShiftRead
from app.services.company_service import employee_name
from app.services.ewa_engine import _get_active_employment
from app.services.shift_service import amount_or_none, decide, record, refuse

router = APIRouter(prefix="/shifts", tags=["shifts"])
OWN_SHIFT = "You cannot decide on your own shift. Another administrator must do it."


def _read(shift: WorkShift, paid: bool = True) -> dict:
    return {
        "id": shift.id, "work_date": shift.work_date, "minutes": shift.minutes, "status": shift.status,
        "created_at": shift.created_at, "hourly_rate_minor": shift.hourly_rate_minor if paid else None,
        "amount_minor": amount_or_none(shift, paid),
    }


def _shown():
    """This month, and anything older that still waits for a decision."""
    return or_(WorkShift.work_date >= local_today().replace(day=1), WorkShift.status == SHIFT_WAITING)


async def _own_employment(db: AsyncSession, user: User) -> Employment | None:
    employee_id = (await db.execute(select(Employee.id).where(Employee.user_id == user.id))).scalar_one_or_none()
    return await _get_active_employment(db, employee_id, local_today()) if employee_id else None


@router.get("/mine", response_model=list[ShiftRead])
async def my_shifts(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    employment = await _own_employment(db, current_user)
    if employment is None:
        return []
    rows = await db.execute(
        select(WorkShift).where(WorkShift.employment_id == employment.id, _shown())
        .order_by(WorkShift.work_date.desc(), WorkShift.created_at.desc())
    )
    return [_read(shift) for shift in rows.scalars()]


@router.post("/mine", response_model=ShiftRead, status_code=status.HTTP_201_CREATED)
async def add_my_shift(
    data: ShiftCreate, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    """The employee's own record. It is worth nothing until the company approves it."""
    employment = await _own_employment(db, current_user)
    if employment is None:
        raise not_found("Employment")
    employment = await db.get(Employment, employment.id, with_for_update=True, populate_existing=True)
    shift = await record(db, current_user, employment, data.work_date, data.minutes, approved=False)
    await db.commit()
    return _read(shift)


@router.get("/employers/{employer_id}", response_model=CompanyShifts)
async def company_shifts(
    employer_id: str, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    access = await assert_company_permission(current_user, db, employer_id, EMPLOYEES_VIEW)
    scope = [Employment.employer_id == employer_id]
    if access.department_id:
        scope.append(Employment.department_id == access.department_id)
    rows = await db.execute(
        select(WorkShift, Employment, User, Department.name)
        .join(Employment, Employment.id == WorkShift.employment_id)
        .join(Employee, Employee.id == Employment.employee_id)
        .join(User, User.id == Employee.user_id)
        .outerjoin(Department, Department.id == Employment.department_id)
        .where(*scope, _shown())
        .order_by(WorkShift.work_date.desc(), WorkShift.created_at.desc(), WorkShift.id)
    )
    items = [
        CompanyShiftRead(
            **_read(shift, access.can(SALARY_VIEW)), employment_id=employment.id,
            employee_name=employee_name(employment, user.name, user.email), department_name=department,
            is_own=user.id == current_user.id,
        )
        for shift, employment, user, department in rows.all()
    ]
    people = await db.execute(
        select(Employment, User)
        .join(Employee, Employee.id == Employment.employee_id)
        .join(User, User.id == Employee.user_id)
        .join(SalaryProfile, SalaryProfile.employment_id == Employment.id)
        .where(*scope, Employment.status == EMPLOYMENT_ACTIVE, SalaryProfile.status == "active",
               SalaryProfile.pay_type == PAY_HOURLY, User.id != current_user.id)
    ) if access.can(SHIFTS_DECIDE) else ()
    return CompanyShifts(items=items, people=sorted(
        (ShiftPerson(employment_id=e.id, name=employee_name(e, u.name, u.email)) for e, u in people),
        key=lambda person: person.name.casefold(),
    ))


async def _assert_not_own(db: AsyncSession, user: User, employment: Employment) -> None:
    employee = await db.get(Employee, employment.employee_id)
    if employee.user_id == user.id:
        raise refuse(OWN_SHIFT)


@router.post("/employers/{employer_id}", response_model=ShiftRead, status_code=status.HTTP_201_CREATED)
async def add_company_shift(
    employer_id: str, data: CompanyShiftCreate,
    current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db),
):
    """Recorded by the company, so it counts at once."""
    await assert_company_permission(current_user, db, employer_id, SHIFTS_DECIDE)
    employment, access = await assert_employment_permission(
        current_user, db, data.employment_id, SHIFTS_DECIDE, lock=True)
    if employment.employer_id != employer_id:
        raise not_found("Employment")
    await _assert_not_own(db, current_user, employment)
    shift = await record(db, current_user, employment, data.work_date, data.minutes, approved=True)
    await db.commit()
    return _read(shift, access.can(SALARY_VIEW))


async def _decide(db: AsyncSession, user: User, shift_id: str, state: str) -> dict:
    shift = await db.get(WorkShift, shift_id)
    if shift is None:
        raise not_found("Shift")
    # The lock is on the employment, like that of a new request: the sum cannot change under it.
    employment, access = await assert_employment_permission(user, db, shift.employment_id, SHIFTS_DECIDE, lock=True)
    await _assert_not_own(db, user, employment)
    await db.refresh(shift)
    await decide(db, user, shift, state)
    await db.commit()
    return _read(shift, access.can(SALARY_VIEW))


@router.post("/{shift_id}/approve", response_model=ShiftRead)
async def approve_shift(shift_id: str, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return await _decide(db, current_user, shift_id, SHIFT_APPROVED)


@router.post("/{shift_id}/reject", response_model=ShiftRead)
async def reject_shift(shift_id: str, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    """Also takes back an approval given by mistake. Requests already made do not change."""
    return await _decide(db, current_user, shift_id, SHIFT_REJECTED)
