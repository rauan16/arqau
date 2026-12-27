"""The public demo: every visitor gets a sample company of their own.

A copy is made of ordinary records marked with its id, so the real screens,
calculations and permissions work on it unchanged. Its accounts have random
addresses that cannot be registered, invited or signed in to with a password.

Nothing here can touch a real record: a copy is deleted by its own id, and only
rows that belong to accounts and companies marked with that id go with it.
"""

from __future__ import annotations

import logging
import secrets
from datetime import date, datetime, time, timedelta
from typing import Optional
from uuid import uuid4

from fastapi import HTTPException, status
from sqlalchemy import delete, func, or_, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.core.clock import LOCAL_TIMEZONE, local_date
from app.core.security import no_account_hash
from app.models import (
    COMPANY_MANAGER,
    COMPANY_OWNER,
    DEFAULT_ROLE,
    EMPLOYMENT_ACTIVE,
    PAY_HOURLY,
    PAY_MONTHLY,
    SHIFT_APPROVED,
    SHIFT_WAITING,
    AuditLog,
    Budget,
    DemoSandbox,
    Department,
    EarnedWages,
    EmailOutbox,
    Employee,
    Employer,
    EmployerAdmin,
    Employment,
    EwaPolicy,
    FinancialSettings,
    Goal,
    Invitation,
    Onboarding,
    PlannedBill,
    RefreshToken,
    SalaryProfile,
    Transaction,
    User,
    WageAccessRequest,
    WorkShift,
)
from app.services import audit_service as audit
from app.services import demo_data as sample
from app.services.company_service import name_key
from app.services.ewa_engine import calculate_ewa

logger = logging.getLogger("arqau.demo")

LIFETIME = timedelta(hours=24)
MAX_COPIES = 300
PURGE_AT_ONCE = 5
# Reserved by RFC 2606. Registration, sign-in and invitations refuse it.
DOMAIN = "demo.invalid"


def _new_id() -> str:
    return str(uuid4())


def _utc(day: date, hour: int, minute: int = 0) -> datetime:
    """A naive UTC timestamp of a local time."""
    local = datetime.combine(day, time(hour, minute), LOCAL_TIMEZONE)
    return (local - LOCAL_TIMEZONE.utcoffset(None)).replace(tzinfo=None)


def _months_back(today: date, months: int) -> date:
    first = today.replace(day=1)
    for _ in range(months):
        first = (first - timedelta(days=1)).replace(day=1)
    return first


def _month_end(day: date) -> date:
    return (day.replace(day=1) + timedelta(days=32)).replace(day=1) - timedelta(days=1)


# -- the sample company ----------------------------------------------------------------


async def add_sample_company(
    db: AsyncSession, people: dict[str, User], language: str, *, sandbox_id: Optional[str] = None,
    now: Optional[datetime] = None,
) -> Employer:
    """Write the company of demo_data for these accounts. The caller commits."""
    now = now or datetime.utcnow()
    today = local_date(now)

    def text(pair: sample.Text) -> str:
        return pair[0] if language == "ru" else pair[1]

    founded = now - timedelta(days=600)
    owner = people[sample.OWNER]
    company = Employer(
        id=_new_id(), legal_name=text(sample.LEGAL_NAME), display_name=text(sample.COMPANY), country="KZ",
        demo_sandbox_id=sandbox_id, created_at=founded, updated_at=founded,
    )
    db.add(company)
    await db.flush()

    def log(at: datetime, actor: User, action: str, kind: str, entity_id: str, details: Optional[dict] = None) -> None:
        db.add(AuditLog(id=_new_id(), created_at=at, actor_user_id=actor.id, employer_id=company.id, action=action,
                        entity_type=kind, entity_id=entity_id, details=details))

    log(founded, owner, audit.EMPLOYER_CREATED, "employer", company.id)
    departments = {}
    for number, (key, name) in enumerate(sample.DEPARTMENTS.items(), 1):
        at = founded + timedelta(minutes=number)
        departments[key] = Department(
            id=_new_id(), employer_id=company.id, name=text(name), name_key=name_key(text(name)), created_at=at)
        db.add(departments[key])
        log(at, owner, audit.DEPARTMENT_CREATED, "department", departments[key].id, {"name": text(name)})
    policy = EwaPolicy(id=_new_id(), employer_id=company.id, enabled=True, created_at=founded, updated_at=founded, **sample.POLICY)
    db.add(policy)
    log(founded + timedelta(minutes=5), owner, audit.EWA_POLICY_CREATED, "ewa_policy", policy.id)
    await db.flush()

    db.add(EmployerAdmin(id=_new_id(), user_id=owner.id, employer_id=company.id, role=COMPANY_OWNER, created_at=founded))
    employments: dict[str, Employment] = {}
    for key, person in sample.PEOPLE.items():
        if person.department is None:
            continue
        joined = now - timedelta(days=person.days)
        employee = Employee(id=_new_id(), user_id=people[key].id, status="active", created_at=joined, updated_at=joined)
        db.add(employee)
        await db.flush()
        employments[key] = employment = Employment(
            id=_new_id(), employee_id=employee.id, employer_id=company.id, employment_type="full_time",
            status=EMPLOYMENT_ACTIVE, start_date=joined, eligible_from=joined, display_name=text(person.full_name),
            department_id=departments[person.department].id, created_at=joined, updated_at=joined,
        )
        db.add(employment)
        await db.flush()
        db.add(SalaryProfile(
            id=_new_id(), employment_id=employment.id, currency="KZT", monthly_salary_amount_minor=person.salary * 100,
            pay_type=PAY_HOURLY if person.rate else PAY_MONTHLY, hourly_rate_minor=person.rate * 100 or None,
            pay_schedule="monthly", payday_day=1, effective_from=joined, created_at=joined, updated_at=joined,
        ))
        log(joined, people[key], audit.EMPLOYMENT_ACCEPTED, "employment", employment.id)
    manager, dining = people[sample.MANAGER], departments[sample.DINING]
    promoted = now - timedelta(days=500)
    # Handles the requests of one department. Does not see salaries.
    membership = EmployerAdmin(id=_new_id(), user_id=manager.id, employer_id=company.id, role=COMPANY_MANAGER,
                               department_id=dining.id, created_at=promoted)
    db.add(membership)
    log(promoted, owner, audit.EMPLOYER_ADMIN_ASSIGNED, "employer_admin", membership.id,
        {"user_id": manager.id, "role": COMPANY_MANAGER, "department": dining.name})

    # This month's shifts until yesterday. The newest one still waits for the manager or the owner.
    for key, employment in employments.items():
        person = sample.PEOPLE[key]
        worked = [day for day in person.shifts if day < today.day]
        decided_by = manager if employment.department_id == dining.id else owner
        for number, day in enumerate(worked, 1):
            waits = number == len(worked) and number > 1
            at = min(_utc(today.replace(day=day), 23), now)
            shift = WorkShift(
                id=_new_id(), employer_id=company.id, employment_id=employment.id, work_date=today.replace(day=day),
                minutes=sample.SHIFT_HOURS * 60, hourly_rate_minor=person.rate * 100, created_at=at,
                recorded_by_user_id=people[key].id, status=SHIFT_WAITING if waits else SHIFT_APPROVED,
            )
            db.add(shift)
            details = {"employment_id": employment.id, "date": shift.work_date.isoformat(), "minutes": shift.minutes}
            if not waits:
                shift.decided_by_user_id, shift.decided_at = decided_by.id, min(at + timedelta(hours=11), now)
            # The log would be shifts only: the sample one keeps the newest two of each person.
            if number > len(worked) - 2:
                log(at, people[key], audit.SHIFT_RECORDED, "work_shift", shift.id, details)
                if not waits:
                    log(shift.decided_at, decided_by, audit.SHIFT_APPROVED, "work_shift", shift.id, details)

    _add_finances(db, people[sample.EMPLOYEE], today, now, text)
    await db.flush()

    def request(key: str, tenge: int, state: str, period: date, asked: datetime, step: timedelta, reason=None) -> None:
        employment, person = employments[key], people[key]
        # The manager decides for the department, the owner pays.
        decided_by = manager if employment.department_id == dining.id else owner
        row = WageAccessRequest(
            id=_new_id(), user_id=person.id, amount_minor=tenge * 100, status=state, created_at=asked, updated_at=asked,
            pay_period_start=datetime.combine(period, time()),
            pay_period_end=datetime.combine(_month_end(period), time()),
            employer_id=company.id, employment_id=employment.id, department_id=employment.department_id,
        )
        db.add(row)
        details = {"amount_minor": row.amount_minor}
        log(asked, person, audit.USER_REQUESTED_WITHDRAWAL, "wage_access_request", row.id, details)
        if state in ("approved", "paid"):
            row.approved_at, row.approved_by_user_id = asked + step, decided_by.id
            log(row.approved_at, decided_by, audit.WITHDRAWAL_APPROVED, "wage_access_request", row.id, details)
        if state == "paid":
            row.paid_at, row.paid_by_user_id = asked + step * 2, owner.id
            log(row.paid_at, owner, audit.WITHDRAWAL_PAID, "wage_access_request", row.id, details)
        if state == "rejected":
            row.rejected_at, row.rejected_by_user_id, row.rejection_reason = asked + step, decided_by.id, reason
            log(row.rejected_at, decided_by, audit.WITHDRAWAL_REJECTED, "wage_access_request", row.id, details)

    last_month = _months_back(today, 1)
    for key, tenge, day, state, reason in sample.CLOSED_REQUESTS:
        request(key, tenge, state, last_month, _utc(last_month.replace(day=day), 10), timedelta(hours=3), reason and text(reason))
    for key, wanted, state in sample.OPEN_REQUESTS:
        # Never more than the person could ask for by now. Too little on the first
        # days of a month: then it is a request that waits since last month.
        free = (await calculate_ewa(db, people[key].id, today)).available_amount_minor // 100
        tenge = min(wanted, free * 6 // 10 // 1000 * 1000)
        if today.day > 1 and tenge >= 5_000:
            request(key, tenge, state, today.replace(day=1), now - timedelta(hours=20), timedelta(hours=2))
        else:
            asked = _utc(today.replace(day=1) - timedelta(days=1), 15)
            request(key, wanted, state, last_month, asked, timedelta(hours=1))
    await db.flush()
    return company


def _add_finances(db: AsyncSession, person: User, today: date, now: datetime, text) -> None:
    for back, entries in enumerate(sample.MONTHS):
        first = _months_back(today, back)
        for kind, day, category, merchant, tenge in entries:
            when = first.replace(day=day)
            if when <= today:  # the rest of the month has not happened yet
                db.add(Transaction(id=_new_id(), user_id=person.id, type=kind, amount_minor=tenge * 100,
                                   category=text(category), merchant=text(merchant), date=when.isoformat(),
                                   created_at=min(_utc(when, 12), now)))
    for category, tenge in sample.BUDGETS:
        db.add(Budget(id=_new_id(), user_id=person.id, category=text(category), limit_minor=tenge * 100))
    goal = sample.GOAL
    db.add(Goal(
        id=_new_id(), user_id=person.id, title=text(goal["title"]), target_minor=goal["target"] * 100,
        current_minor=goal["saved"] * 100, monthly_plan_minor=goal["monthly_plan"] * 100,
        progress_pct=goal["saved"] * 100 // goal["target"],
    ))
    for title, tenge, days in sample.BILLS:
        due = min(today + timedelta(days=days), _month_end(today))
        db.add(PlannedBill(id=_new_id(), user_id=person.id, title=text(title), amount_minor=tenge * 100,
                           due_date=due, due_day=due.day, repeats_monthly=True))
    db.add(FinancialSettings(user_id=person.id, reserve_minor=sample.RESERVE * 100))


# -- copies ------------------------------------------------------------------------------


async def create_copy(db: AsyncSession, language: str, now: Optional[datetime] = None) -> DemoSandbox:
    """A new sample company with its accounts. The caller commits."""
    now = now or datetime.utcnow()
    mark = secrets.token_hex(6)
    copy = DemoSandbox(id=_new_id(), created_at=now, expires_at=now + LIFETIME)
    db.add(copy)
    await db.flush()
    people = {}
    for key, person in sample.PEOPLE.items():
        people[key] = User(
            id=_new_id(), email=f"{key}.{mark}@{DOMAIN}", name=person.name[0 if language == "ru" else 1],
            hashed_password=no_account_hash(), language=language, role=DEFAULT_ROLE, demo_sandbox_id=copy.id,
        )
        db.add(people[key])
    await db.flush()
    await add_sample_company(db, people, language, sandbox_id=copy.id, now=now)
    copy.owner_id, copy.manager_id, copy.employee_id = (
        people[key].id for key in (sample.OWNER, sample.MANAGER, sample.EMPLOYEE))
    await db.flush()
    return copy


def account_id(copy: DemoSandbox, role: str) -> str:
    return {sample.OWNER: copy.owner_id, sample.MANAGER: copy.manager_id, sample.EMPLOYEE: copy.employee_id}[role]


def role_of(copy: DemoSandbox, user: User) -> Optional[str]:
    return next((role for role in (sample.EMPLOYEE, sample.MANAGER, sample.OWNER) if account_id(copy, role) == user.id), None)


async def copy_of(db: AsyncSession, user: User) -> Optional[DemoSandbox]:
    """The demo this account belongs to, while it lasts. None for a real account and after the end."""
    if user.demo_sandbox_id is None or not get_settings().demo_enabled:
        return None
    copy = await db.get(DemoSandbox, user.demo_sandbox_id)
    return copy if copy and copy.expires_at > datetime.utcnow() else None


async def delete_copy(db: AsyncSession, copy_id: str) -> None:
    """Remove one demo and everything in it. The caller commits."""
    if not copy_id:  # an empty mark would mean the real records
        raise ValueError("A demo id is required")
    users = select(User.id).where(User.demo_sandbox_id == copy_id).scalar_subquery()
    companies = select(Employer.id).where(Employer.demo_sandbox_id == copy_id).scalar_subquery()
    employees = select(Employee.id).where(Employee.user_id.in_(users)).scalar_subquery()
    jobs = or_(Employment.employer_id.in_(companies), Employment.employee_id.in_(employees))
    for model, where in (
        (EmailOutbox, EmailOutbox.recipient_user_id.in_(users)),
        (AuditLog, or_(AuditLog.actor_user_id.in_(users), AuditLog.employer_id.in_(companies))),
        (WageAccessRequest, or_(WageAccessRequest.user_id.in_(users), WageAccessRequest.employer_id.in_(companies))),
        (Invitation, or_(Invitation.employer_id.in_(companies), Invitation.invited_by_user_id.in_(users))),
        (EmployerAdmin, or_(EmployerAdmin.employer_id.in_(companies), EmployerAdmin.user_id.in_(users))),
        (WorkShift, WorkShift.employer_id.in_(companies)),
        (SalaryProfile, SalaryProfile.employment_id.in_(select(Employment.id).where(jobs).scalar_subquery())),
        (Employment, jobs),
        (Employee, Employee.user_id.in_(users)),
        (EwaPolicy, EwaPolicy.employer_id.in_(companies)),
        (Department, Department.employer_id.in_(companies)),
        (Employer, Employer.demo_sandbox_id == copy_id),
        *((model, model.user_id.in_(users)) for model in (
            RefreshToken, Transaction, Budget, Goal, PlannedBill, FinancialSettings, EarnedWages, Onboarding)),
        (User, User.demo_sandbox_id == copy_id),
        (DemoSandbox, DemoSandbox.id == copy_id),
    ):
        await db.execute(delete(model).where(where).execution_options(synchronize_session=False))


async def make_room(db: AsyncSession) -> None:
    """Delete demos that are over, a few at a time. One that still runs is never ended for a newcomer."""
    now = datetime.utcnow()
    oldest = select(DemoSandbox.id).order_by(DemoSandbox.created_at).with_for_update(skip_locked=True)
    ids = list((await db.execute(oldest.where(DemoSandbox.expires_at <= now).limit(PURGE_AT_ONCE))).scalars())
    for copy_id in ids:
        try:
            await delete_copy(db, copy_id)
            await db.commit()
        except SQLAlchemyError as exc:  # tried again with the next visitor
            logger.warning("a demo that is over was not removed: %s", type(exc).__name__)
            await db.rollback()
    live = (await db.execute(
        select(func.count()).select_from(DemoSandbox).where(DemoSandbox.expires_at > now)
    )).scalar_one()
    if live >= MAX_COPIES:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="The demo is busy. Try again later.")
