"""Who may do what, decided on the server for every request.

Company rights come only from the caller's EmployerAdmin row for that company,
read from the database each time, so removing someone takes effect at once. The
role inside a token is never used, and neither is a client-provided scope.

- super_admin: platform operator, every company.
- owner: everything in the company.
- manager: names, shifts, requests and departments in their scope. Never
  salaries, hourly rates, payroll, roles or the activity log.
- employee: their own records only.

Personal finances (transactions, budgets, goals, bills, chats, safe to spend)
have no company permission at all: no company code reads them.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import role_from_user
from app.models import (
    COMPANY_OWNER,
    ROLE_FINANCE_MANAGER,
    ROLE_SUPER_ADMIN,
    Employee,
    Employer,
    EmployerAdmin,
    Employment,
    SalaryProfile,
    User,
    WageAccessRequest,
)

COMPANY_VIEW = "company.view"
COMPANY_EDIT = "company.edit"  # profile and early-access rules
DEPARTMENTS_EDIT = "departments.edit"
MEMBERS_MANAGE = "members.manage"
ACTIVITY_VIEW = "activity.view"
EMPLOYEES_VIEW = "employees.view"
EMPLOYEES_EDIT = "employees.edit"  # name and number
EMPLOYEES_MANAGE = "employees.manage"  # invite, move, end employment
SALARY_VIEW = "salary.view"  # individual salaries and payroll totals
SALARY_EDIT = "salary.edit"
REQUESTS_VIEW = "requests.view"
REQUESTS_DECIDE = "requests.decide"
SHIFTS_DECIDE = "shifts.decide"  # add, approve and reject worked hours
REQUESTS_PAY = "requests.pay"  # the owner only

OWNER_PERMISSIONS = frozenset({
    COMPANY_VIEW, COMPANY_EDIT, DEPARTMENTS_EDIT, MEMBERS_MANAGE, ACTIVITY_VIEW,
    EMPLOYEES_VIEW, EMPLOYEES_EDIT, EMPLOYEES_MANAGE, SALARY_VIEW, SALARY_EDIT,
    REQUESTS_VIEW, REQUESTS_DECIDE, REQUESTS_PAY, SHIFTS_DECIDE,
})
MANAGER_PERMISSIONS = frozenset({
    COMPANY_VIEW, EMPLOYEES_VIEW, EMPLOYEES_EDIT,
    REQUESTS_VIEW, REQUESTS_DECIDE, SHIFTS_DECIDE,
})
# Marking a payment says that the company has paid, so the platform cannot do it either.
PLATFORM_PERMISSIONS = OWNER_PERMISSIONS - {REQUESTS_PAY}
# The older platform-wide finance_manager flag only takes rights away.
FINANCE_FLAG_LIMIT = frozenset({
    COMPANY_VIEW, ACTIVITY_VIEW, EMPLOYEES_VIEW, SALARY_VIEW, REQUESTS_VIEW, REQUESTS_PAY,
})


@dataclass(frozen=True)
class CompanyAccess:
    """The caller's rights in one company."""

    employer: Employer
    role: str
    # None means the whole company.
    department_id: Optional[str]
    permissions: frozenset[str]

    def can(self, permission: str) -> bool:
        return permission in self.permissions

    def covers(self, record: Employment | WageAccessRequest) -> bool:
        """Is this inside the caller's part of the company?

        An employment belongs to its current department, a request to the one
        it was made in.
        """
        return record.employer_id == self.employer.id and (
            self.department_id is None or record.department_id == self.department_id
        )


def is_super_admin(user: User) -> bool:
    return role_from_user(user) == ROLE_SUPER_ADMIN


def is_finance_manager(user: User) -> bool:
    return role_from_user(user) == ROLE_FINANCE_MANAGER


def _permissions(user: User, membership: EmployerAdmin) -> frozenset[str]:
    # An unknown role gets the smaller set.
    granted = OWNER_PERMISSIONS if membership.role == COMPANY_OWNER else MANAGER_PERMISSIONS
    return granted & FINANCE_FLAG_LIMIT if is_finance_manager(user) else granted


async def list_company_access(user: User, db: AsyncSession) -> list[CompanyAccess]:
    """Every company the person is a member of, oldest first."""
    rows = await db.execute(
        select(EmployerAdmin, Employer)
        .join(Employer, Employer.id == EmployerAdmin.employer_id)
        .where(EmployerAdmin.user_id == user.id)
        .order_by(Employer.created_at, Employer.id)
    )
    return [
        CompanyAccess(employer, membership.role, membership.department_id, _permissions(user, membership))
        for membership, employer in rows.all()
    ]


async def get_company_access(user: User, db: AsyncSession, employer_id: str) -> Optional[CompanyAccess]:
    if is_super_admin(user):
        employer = await db.get(Employer, employer_id)
        return CompanyAccess(employer, "platform", None, PLATFORM_PERMISSIONS) if employer else None
    row = (await db.execute(
        select(EmployerAdmin, Employer)
        .join(Employer, Employer.id == EmployerAdmin.employer_id)
        .where(EmployerAdmin.user_id == user.id, EmployerAdmin.employer_id == employer_id)
        # A row already in this session may be older than the database.
        .execution_options(populate_existing=True)
    )).one_or_none()
    if row is None:
        return None
    membership, employer = row
    return CompanyAccess(employer, membership.role, membership.department_id, _permissions(user, membership))


def forbidden(detail: str = "Insufficient permissions") -> HTTPException:
    return HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=detail)


def not_found(what: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"{what} not found")


async def assert_company_permission(
    user: User, db: AsyncSession, employer_id: str, permission: str, what: str = "Employer"
) -> CompanyAccess:
    """Outsiders get 404, so companies cannot be probed; members without the right get 403."""
    access = await get_company_access(user, db, employer_id)
    if access is None:
        raise not_found(what)
    if not access.can(permission):
        raise forbidden()
    return access


async def assert_any_company_permission(user: User, db: AsyncSession, permission: str) -> None:
    if is_super_admin(user):
        return
    if not any(access.can(permission) for access in await list_company_access(user, db)):
        raise forbidden()


async def lock_company(db: AsyncSession, employer_id: str) -> None:
    """Serialize changes of roles. Taken before any other lock.

    key_share: every audit entry references the company, and a full lock would
    deadlock with a transaction that is just writing one.
    """
    await db.execute(select(Employer.id).where(Employer.id == employer_id).with_for_update(key_share=True))


async def _owns_employment(user: User, db: AsyncSession, employment: Employment) -> bool:
    employee = await db.get(Employee, employment.employee_id)
    return employee is not None and employee.user_id == user.id


async def assert_employment_permission(
    user: User, db: AsyncSession, employment_id: str, permission: str, *, lock: bool = False
) -> tuple[Employment, CompanyAccess]:
    """The employment, if the caller has this right over it. Outside their scope it is a 404."""
    employment = await db.get(Employment, employment_id)
    access = await _check_employment(user, db, employment, permission)
    if lock:
        employment = await db.get(Employment, employment_id, with_for_update=True, populate_existing=True)
        # While waiting for the lock the person may have moved, or the caller lost access.
        access = await _check_employment(user, db, employment, permission)
    return employment, access


async def _check_employment(
    user: User, db: AsyncSession, employment: Optional[Employment], permission: str
) -> CompanyAccess:
    access = await get_company_access(user, db, employment.employer_id) if employment else None
    if access is None or not access.covers(employment):
        raise not_found("Employment")
    if not access.can(permission):
        raise forbidden()
    return access


async def assert_employment_access(user: User, db: AsyncSession, employment_id: str) -> Employment:
    """The person themselves, or the company within the caller's scope."""
    employment = await db.get(Employment, employment_id)
    if employment and await _owns_employment(user, db, employment):
        return employment
    return (await assert_employment_permission(user, db, employment_id, EMPLOYEES_VIEW))[0]


async def assert_salary_profile_access(user: User, db: AsyncSession, salary_profile_id: str) -> SalaryProfile:
    """The person themselves, or a company member who may see salaries."""
    profile = await db.get(SalaryProfile, salary_profile_id)
    employment = await db.get(Employment, profile.employment_id) if profile else None
    if not employment:
        raise not_found("Salary profile")
    if await _owns_employment(user, db, employment):
        return profile
    access = await get_company_access(user, db, employment.employer_id)
    if access is None or not access.covers(employment):
        raise not_found("Salary profile")
    if not access.can(SALARY_VIEW):
        raise forbidden()
    return profile
