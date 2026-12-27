"""What company members see and send. No personal-finance field belongs here."""

from datetime import date, datetime
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field, field_validator

from app.schemas.employer import EmployerRead

CompanyRole = Literal["owner", "manager"]


def _clean(value: Optional[str]) -> Optional[str]:
    return " ".join(value.split()) if value else value


class CompanyMembershipRead(BaseModel):
    """One of the signed-in person's companies and what they may do there."""

    employer: EmployerRead
    role: str
    department_id: Optional[str] = None
    department_name: Optional[str] = None
    permissions: list[str]


class DepartmentWrite(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)

    @field_validator("name")
    @classmethod
    def not_blank(cls, value: str) -> str:
        value = _clean(value) or ""
        if not value:
            raise ValueError("name cannot be empty")
        return value


class DepartmentRead(BaseModel):
    id: str
    name: str
    active_employees: int = 0


class MemberCreate(BaseModel):
    """Access is given to someone who already works here, never by email."""

    employment_id: str
    role: CompanyRole
    # Required, so that "whole company" (null) is always a decision.
    department_id: Optional[str] = Field(...)


class MemberUpdate(BaseModel):
    role: CompanyRole
    department_id: Optional[str] = Field(...)


class MemberRead(BaseModel):
    id: str
    name: str
    role: str
    department_id: Optional[str] = None
    department_name: Optional[str] = None
    is_you: bool
    created_at: datetime


class EmploymentEdit(BaseModel):
    display_name: Optional[str] = Field(None, max_length=120)
    external_employee_id: Optional[str] = Field(None, max_length=60)
    department_id: Optional[str] = None

    _clean = field_validator("display_name", "external_employee_id")(classmethod(lambda cls, v: _clean(v) or None))


class EmploymentEnd(BaseModel):
    # The last day worked. Today when omitted; a future day is refused.
    last_day: Optional[date] = None
    # Someone who owns the company may stop working there and stay its owner.
    keep_owner_access: bool = False


class EmploymentEndRead(BaseModel):
    employment_id: str
    status: str
    last_day: date
    cancelled_requests: int
    # Approved before the end and still owed to the person.
    unpaid_requests: int
    unpaid_amount_minor: int
    access_removed: bool


class RequestTotals(BaseModel):
    count: int = 0
    amount_minor: int = 0


class Payroll(BaseModel):
    """Current monthly salaries of active employees, in tenge."""

    amount_minor: int
    employees: int
    # Active employees without pay in tenge.
    not_counted: int
    # People paid by the hour have no monthly total: what their approved shifts of the month came to.
    hourly_employees: int = 0
    shifts_amount_minor: int = 0


class DepartmentOverview(BaseModel):
    # None: employees without a department.
    department_id: Optional[str] = None
    name: Optional[str] = None
    active_employees: int
    requests: RequestTotals
    paid: RequestTotals
    payroll: Optional[Payroll] = None


class CompanyOverview(BaseModel):
    month: str
    active_employees: int
    invited_employees: int
    # Open now, whatever the month.
    pending: RequestTotals
    approved_unpaid: RequestTotals
    # Created in the month, by current status.
    requests_by_status: dict[str, RequestTotals]
    paid_in_month: RequestTotals
    employed_in_month: int
    requested_in_month: int
    # None without the right to see salaries.
    payroll: Optional[Payroll] = None
    departments: list[DepartmentOverview]


class ActivityRead(BaseModel):
    id: str
    created_at: datetime
    action: str
    actor_name: Optional[str] = None
    subject_name: Optional[str] = None
    details: dict[str, Any]


class ActivityPage(BaseModel):
    items: list[ActivityRead]
    next_offset: Optional[int] = None
