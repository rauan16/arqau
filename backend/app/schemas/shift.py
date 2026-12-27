from datetime import date, datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field

ShiftStatus = Literal["waiting", "approved", "rejected"]


class ShiftCreate(BaseModel):
    work_date: date
    # Paid time, without unpaid breaks.
    minutes: int = Field(..., gt=0, le=24 * 60)


class CompanyShiftCreate(ShiftCreate):
    employment_id: str


class ShiftRead(BaseModel):
    id: str
    work_date: date
    minutes: int
    status: ShiftStatus
    created_at: datetime
    # Empty for a manager: they never see what a person is paid.
    hourly_rate_minor: Optional[int] = None
    amount_minor: Optional[int] = None


class CompanyShiftRead(ShiftRead):
    employment_id: str
    employee_name: str
    department_name: Optional[str] = None
    is_own: bool = False


class ShiftPerson(BaseModel):
    employment_id: str
    name: str


class CompanyShifts(BaseModel):
    items: list[CompanyShiftRead]
    # Whose shifts the caller may add: active, paid by the hour, not themselves.
    people: list[ShiftPerson]
