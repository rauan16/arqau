"""Company figures and names. Reads employment, salary and request data only.

Must never import the personal-finance models or services; a test checks this.
"""

from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from typing import Optional

from sqlalchemy import and_, case, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.authorization import SALARY_VIEW, CompanyAccess, forbidden, is_finance_manager, not_found
from app.core.clock import LOCAL_TIMEZONE
from app.models import (
    CLOSED_OFFERS,
    COMPANY_OWNER,
    EMPLOYMENT_ACTIVE,
    EMPLOYMENT_ENDED,
    EMPLOYMENT_INVITED,
    INVITATION_PENDING,
    PAY_HOURLY,
    SHIFT_APPROVED,
    AuditLog,
    Department,
    Employee,
    EmployerAdmin,
    Employment,
    Invitation,
    SalaryProfile,
    User,
    WageAccessRequest,
    WorkShift,
)
from app.schemas.company import (
    CompanyOverview,
    DepartmentOverview,
    Payroll,
    RequestTotals,
)
from app.services import audit_service as audit
from app.services.shift_service import shift_amount

PAYROLL_CURRENCY = "KZT"


def employee_name(employment: Employment, user_name: Optional[str], email: Optional[str]) -> str:
    """The name this company may see.

    Before someone accepts, the company sees only what it typed itself: its own
    name for them, or the email it invited.
    """
    if employment.display_name:
        return employment.display_name
    if employment.status == EMPLOYMENT_INVITED or employment.status in CLOSED_OFFERS:
        return email or ""
    return user_name or email or ""


def name_key(name: str) -> str:
    return " ".join(name.split()).casefold()


async def get_department(
    db: AsyncSession, employer_id: str, department_id: str, *, lock: bool = False
) -> Department:
    """A department in use. The lock keeps it from being archived meanwhile."""
    query = select(Department).where(
        Department.id == department_id,
        Department.employer_id == employer_id,
        Department.archived_at.is_(None),
    )
    if lock:
        query = query.with_for_update(key_share=True).execution_options(populate_existing=True)
    department = (await db.execute(query)).scalar_one_or_none()
    if department is None:
        raise not_found("Department")
    return department


async def _has_other_owner(db: AsyncSession, employer_id: str, user_id: str) -> bool:
    """Is there an owner besides this person who can really act?"""
    others = await db.execute(
        select(User)
        .join(EmployerAdmin, EmployerAdmin.user_id == User.id)
        .where(
            EmployerAdmin.employer_id == employer_id,
            EmployerAdmin.role == COMPANY_OWNER,
            User.id != user_id,
            User.is_active.is_not(False),
        )
    )
    return any(not is_finance_manager(user) for user in others.scalars())


async def is_last_owner(db: AsyncSession, membership: EmployerAdmin) -> bool:
    """Would the company be left without anyone who can manage it? Call under lock_company."""
    return membership.role == COMPANY_OWNER and not await _has_other_owner(
        db, membership.employer_id, membership.user_id
    )


async def assert_not_own_salary(
    db: AsyncSession, actor: User, employer_id: str, person_id: str, *, first: bool = False
) -> None:
    """Nobody decides their own pay: another owner does.

    One exception, or a one-person company could never be set up: its only owner
    may enter their own first salary. It cannot be changed afterwards, nor
    replaced by leaving and being hired again.
    """
    if actor.id != person_id:
        return
    if first and not await _has_other_owner(db, employer_id, person_id):
        earlier = await db.execute(
            select(SalaryProfile.id)
            .join(Employment, Employment.id == SalaryProfile.employment_id)
            .join(Employee, Employee.id == Employment.employee_id)
            .where(Employment.employer_id == employer_id, Employee.user_id == person_id)
            .limit(1)
        )
        if earlier.scalar_one_or_none() is None:
            return
    raise forbidden("You cannot set your own salary. Another company owner must do it.")


def month_bounds(month: date) -> tuple[datetime, datetime]:
    """The month in Kazakhstan, as the naive UTC values stored in the database."""
    first = month.replace(day=1)
    after = (first + timedelta(days=32)).replace(day=1)

    def utc(day: date) -> datetime:
        local = datetime(day.year, day.month, day.day, tzinfo=LOCAL_TIMEZONE)
        return local.astimezone(timezone.utc).replace(tzinfo=None)

    return utc(first), utc(after)


async def build_overview(db: AsyncSession, access: CompanyAccess, month: date) -> CompanyOverview:
    company = access.employer.id
    start, end = month_bounds(month)
    first_day = datetime(month.year, month.month, 1)
    next_month = (first_day + timedelta(days=32)).replace(day=1)

    in_scope = [Employment.employer_id == company]
    if access.department_id:
        in_scope.append(Employment.department_id == access.department_id)

    # -- people ---------------------------------------------------------
    employed = and_(
        Employment.status.in_((EMPLOYMENT_ACTIVE, EMPLOYMENT_ENDED)),
        or_(Employment.start_date.is_(None), Employment.start_date < next_month),
        or_(Employment.end_date.is_(None), Employment.end_date >= first_day),
    )
    active: dict[Optional[str], int] = defaultdict(int)
    invited = employed_in_month = 0
    for department, active_count, invited_count, employed_count in await db.execute(
        select(
            Employment.department_id,
            func.sum(case((Employment.status == EMPLOYMENT_ACTIVE, 1), else_=0)),
            func.sum(case((Employment.status == EMPLOYMENT_INVITED, 1), else_=0)),
            func.sum(case((employed, 1), else_=0)),
        ).where(*in_scope).group_by(Employment.department_id)
    ):
        active[department] = active_count
        invited += invited_count
        employed_in_month += employed_count

    waiting = [
        Invitation.employer_id == company, Invitation.status == INVITATION_PENDING,
        Invitation.expires_at > datetime.utcnow(),
    ]
    if access.department_id:
        waiting.append(Invitation.department_id == access.department_id)
    invited += (await db.execute(select(func.count()).select_from(Invitation).where(*waiting))).scalar_one()

    # -- requests ---------------------------------------------------------
    created_in_month = and_(WageAccessRequest.created_at >= start, WageAccessRequest.created_at < end)
    paid_in_month = and_(
        WageAccessRequest.status == "paid",
        WageAccessRequest.paid_at >= start,
        WageAccessRequest.paid_at < end,
    )
    open_now = WageAccessRequest.status.in_(("pending", "approved"))

    def requests(*columns):
        # By the department the request was made in, not where the person is now.
        query = select(*columns).select_from(WageAccessRequest).outerjoin(
            Employment, Employment.id == WageAccessRequest.employment_id
        ).where(WageAccessRequest.employer_id == company)
        if access.department_id:
            query = query.where(WageAccessRequest.department_id == access.department_id)
        return query

    def total(when):
        return (
            func.sum(case((when, 1), else_=0)),
            func.sum(case((when, WageAccessRequest.amount_minor), else_=0)),
        )

    opened = {"pending": RequestTotals(), "approved": RequestTotals()}
    by_status: dict[str, RequestTotals] = {}
    paid = RequestTotals()
    asked: dict[Optional[str], RequestTotals] = defaultdict(RequestTotals)
    paid_by: dict[Optional[str], RequestTotals] = defaultdict(RequestTotals)
    for department, state, open_n, open_sum, new_n, new_sum, paid_n, paid_sum in await db.execute(
        requests(
            WageAccessRequest.department_id, WageAccessRequest.status,
            *total(open_now), *total(created_in_month), *total(paid_in_month),
        ).group_by(WageAccessRequest.department_id, WageAccessRequest.status)
    ):
        def add(target: RequestTotals, count: int, amount: int) -> None:
            target.count += count
            target.amount_minor += amount

        if state in opened:
            add(opened[state], open_n, open_sum)
        if new_n:
            add(by_status.setdefault(state, RequestTotals()), new_n, new_sum)
            add(asked[department], new_n, new_sum)
        add(paid, paid_n, paid_sum)
        add(paid_by[department], paid_n, paid_sum)

    requested_in_month = (await db.execute(
        requests(func.count(func.distinct(WageAccessRequest.employment_id))).where(
            created_in_month, WageAccessRequest.status != "cancelled", employed, *in_scope,
        )
    )).scalar_one()

    # -- payroll ------------------------------------------------------------
    payroll: dict[Optional[str], Payroll] = {}
    if access.can(SALARY_VIEW):
        paid_in_tenge = and_(SalaryProfile.status == "active", SalaryProfile.currency == PAYROLL_CURRENCY)
        in_tenge = and_(paid_in_tenge, SalaryProfile.pay_type != PAY_HOURLY)
        by_the_hour = and_(paid_in_tenge, SalaryProfile.pay_type == PAY_HOURLY)
        for department, amount, counted, hourly, people in await db.execute(
            select(
                Employment.department_id,
                func.sum(case((in_tenge, SalaryProfile.monthly_salary_amount_minor), else_=0)),
                func.sum(case((in_tenge, 1), else_=0)),
                func.sum(case((by_the_hour, 1), else_=0)),
                func.count(),
            )
            .outerjoin(SalaryProfile, SalaryProfile.employment_id == Employment.id)
            .where(*in_scope, Employment.status == EMPLOYMENT_ACTIVE)
            .group_by(Employment.department_id)
        ):
            payroll[department] = Payroll(
                amount_minor=amount, employees=counted, hourly_employees=hourly, not_counted=people - counted - hourly)
        for department, minutes, rate in await db.execute(
            select(Employment.department_id, WorkShift.minutes, WorkShift.hourly_rate_minor)
            .join(Employment, Employment.id == WorkShift.employment_id)
            .join(SalaryProfile, SalaryProfile.employment_id == Employment.id)
            .where(*in_scope, Employment.status == EMPLOYMENT_ACTIVE, by_the_hour, WorkShift.status == SHIFT_APPROVED,
                   WorkShift.work_date >= first_day.date(), WorkShift.work_date < next_month.date())
        ):
            payroll[department].shifts_amount_minor += shift_amount(minutes, rate)

    # -- departments ----------------------------------------------------------
    query = select(Department).where(Department.employer_id == company)
    if access.department_id:
        query = query.where(Department.id == access.department_id)
    names = {d.id: d for d in (await db.execute(query)).scalars()}
    # An archived department still appears in months when it had requests.
    shown = sorted(
        (d for d in names.values() if d.archived_at is None or asked[d.id].count or paid_by[d.id].count),
        key=lambda d: d.name.casefold(),
    )
    keys: list[Optional[str]] = [d.id for d in shown]
    if not access.department_id and (active[None] or asked[None].count or paid_by[None].count):
        keys.append(None)
    nobody = Payroll(amount_minor=0, employees=0, not_counted=0)
    departments = [
        DepartmentOverview(
            department_id=key, name=names[key].name if key else None, active_employees=active[key],
            requests=asked[key], paid=paid_by[key],
            payroll=payroll.get(key, nobody) if access.can(SALARY_VIEW) else None,
        )
        for key in keys
    ]
    return CompanyOverview(
        month=f"{month.year:04d}-{month.month:02d}",
        active_employees=sum(active.values()),
        invited_employees=invited,
        pending=opened["pending"],
        approved_unpaid=opened["approved"],
        requests_by_status=by_status,
        paid_in_month=paid,
        employed_in_month=employed_in_month,
        requested_in_month=requested_in_month,
        payroll=Payroll(
            amount_minor=sum(p.amount_minor for p in payroll.values()),
            employees=sum(p.employees for p in payroll.values()),
            not_counted=sum(p.not_counted for p in payroll.values()),
            hourly_employees=sum(p.hourly_employees for p in payroll.values()),
            shifts_amount_minor=sum(p.shifts_amount_minor for p in payroll.values()),
        ) if access.can(SALARY_VIEW) else None,
        departments=departments,
    )


# -- activity ---------------------------------------------------------------------

# Shown to owners, with the only details that leave the raw audit row.
ACTIVITY_DETAILS: dict[str, tuple[str, ...]] = {
    audit.EMPLOYER_CREATED: (),
    audit.EMPLOYER_UPDATED: ("fields",),
    audit.EMPLOYMENT_CREATED: (),
    audit.EMPLOYMENT_UPDATED: ("fields", "department"),
    audit.EMPLOYMENT_ACCEPTED: (),
    audit.EMPLOYMENT_DECLINED_EVENT: (),
    audit.INVITATION_CREATED: (),
    audit.INVITATION_DECLINED: (),
    audit.INVITATION_WITHDRAWN: (),
    audit.EMPLOYMENT_ENDED_EVENT: ("last_day", "cancelled_requests", "access_removed"),
    audit.SALARY_PROFILE_CREATED: ("monthly_salary_amount_minor", "hourly_rate_minor"),
    audit.SALARY_PROFILE_UPDATED: ("before", "after"),
    audit.SHIFT_RECORDED: ("date", "minutes"),
    audit.SHIFT_APPROVED: ("date", "minutes"),
    audit.SHIFT_REJECTED: ("date", "minutes"),
    audit.EWA_POLICY_CREATED: (),
    audit.EWA_POLICY_UPDATED: (),
    audit.DEPARTMENT_CREATED: ("name",),
    audit.DEPARTMENT_RENAMED: ("name", "previous_name"),
    audit.DEPARTMENT_ARCHIVED: ("name",),
    audit.EMPLOYER_ADMIN_ASSIGNED: ("role", "department"),
    audit.EMPLOYER_ADMIN_CHANGED: ("role", "previous_role", "department"),
    audit.EMPLOYER_ADMIN_REMOVED: ("role", "department", "reason"),
    audit.USER_REQUESTED_WITHDRAWAL: ("amount_minor",),
    audit.WITHDRAWAL_APPROVED: ("amount_minor",),
    audit.WITHDRAWAL_REJECTED: ("amount_minor",),
    audit.WITHDRAWAL_CANCELLED: ("amount_minor", "reason"),
    audit.WITHDRAWAL_PAID: ("amount_minor",),
}


def _pay(name: str, terms: dict) -> dict:
    rate = terms.get("hourly_rate_minor")
    return {f"{name}_minor": rate, f"{name}_per_hour": True} if rate else {
        f"{name}_minor": terms.get("monthly_salary_amount_minor")}


def _details(row: AuditLog) -> dict:
    source = row.details or {}
    shown = {key: source[key] for key in ACTIVITY_DETAILS[row.action] if source.get(key) is not None}
    if row.action == audit.SALARY_PROFILE_CREATED:
        return _pay("amount", shown)
    if row.action == audit.SALARY_PROFILE_UPDATED:
        return {
            key: value for side in ("before", "after") if isinstance(shown.get(side), dict)
            for key, value in _pay(side, shown[side]).items()
        }
    return shown


async def list_activity(db: AsyncSession, employer_id: str, limit: int, offset: int) -> list[dict]:
    rows = (await db.execute(
        select(AuditLog)
        .where(AuditLog.employer_id == employer_id, AuditLog.action.in_(ACTIVITY_DETAILS))
        .order_by(AuditLog.created_at.desc(), AuditLog.id)
        .limit(limit).offset(offset)
    )).scalars().all()

    # Names as this company knows them, by user, employment, salary and request.
    names: dict[str, str] = {}
    people = await db.execute(
        select(Employment, User, SalaryProfile.id)
        .join(Employee, Employee.id == Employment.employee_id)
        .join(User, User.id == Employee.user_id)
        .outerjoin(SalaryProfile, SalaryProfile.employment_id == Employment.id)
        .where(Employment.employer_id == employer_id)
        .order_by(Employment.created_at)
    )
    for employment, user, salary_id in people.all():
        name = employee_name(employment, user.name, user.email)
        names[user.id] = names[employment.id] = name
        if salary_id:
            names[salary_id] = name
    # An invitation is shown as the company typed it, or as the employee it became.
    invitations = await db.execute(
        select(Invitation).where(Invitation.id.in_([r.entity_id for r in rows if r.entity_type == "invitation"]))
    )
    for invitation in invitations.scalars():
        names[invitation.id] = names.get(invitation.employment_id or "") or invitation.display_name or invitation.email
    # Members past and present: a removed one must not vanish from the history.
    member_ids = set((await db.execute(
        select(EmployerAdmin.user_id).where(EmployerAdmin.employer_id == employer_id)
    )).scalars())
    for action, actor, details in await db.execute(
        select(AuditLog.action, AuditLog.actor_user_id, AuditLog.details).where(
            AuditLog.employer_id == employer_id,
            AuditLog.action.in_((audit.EMPLOYER_CREATED, audit.EMPLOYER_ADMIN_ASSIGNED, audit.EMPLOYER_ADMIN_REMOVED)),
        )
    ):
        member_ids.add(actor if action == audit.EMPLOYER_CREATED else (details or {}).get("user_id"))
    members = await db.execute(select(User).where(User.id.in_(member_ids - {None})))
    for user in members.scalars():
        names.setdefault(user.id, user.name or user.email)
    requests = await db.execute(
        select(WageAccessRequest.id, WageAccessRequest.user_id).where(
            WageAccessRequest.employer_id == employer_id,
            WageAccessRequest.id.in_([r.entity_id for r in rows if r.entity_type == "wage_access_request"]),
        )
    )
    owners_of_requests = dict(requests.tuples().all())

    def subject(row: AuditLog) -> Optional[str]:
        if row.entity_type == "wage_access_request":
            return names.get(owners_of_requests.get(row.entity_id, ""))
        if row.entity_type == "employer_admin":
            return names.get((row.details or {}).get("user_id", ""))
        if row.entity_type == "work_shift":
            return names.get((row.details or {}).get("employment_id", ""))
        return names.get(row.entity_id or "")

    return [
        {
            "id": row.id,
            "created_at": row.created_at,
            "action": row.action,
            "actor_name": names.get(row.actor_user_id or ""),
            "subject_name": subject(row),
            "details": _details(row),
        }
        for row in rows
    ]
