from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, EmailStr, Field, model_validator

from app.schemas.employment import EmploymentRead
from app.schemas.salary import SalaryProfileRead


class EmployeeCreate(BaseModel):
    user_id: Optional[str] = None
    email: Optional[EmailStr] = None
    external_employee_id: Optional[str] = None
    display_name: Optional[str] = None
    status: Optional[str] = "active"

    @model_validator(mode="after")
    def require_target(self):
        if bool(self.user_id) == bool(self.email):
            raise ValueError("Provide exactly one of user_id or email")
        return self


class EmployeeRead(BaseModel):
    id: str
    user_id: str
    external_employee_id: Optional[str] = None
    display_name: Optional[str] = None
    status: str
    created_at: datetime
    updated_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


class EmployeeUpdate(BaseModel):
    external_employee_id: Optional[str] = None
    display_name: Optional[str] = None
    status: Optional[str] = None



class EmployeeOnboardingCreate(BaseModel):
    """Create an employee, their employment, and salary profile atomically."""

    email: EmailStr
    external_employee_id: Optional[str] = None
    display_name: Optional[str] = None
    monthly_salary_amount_minor: int = Field(..., gt=0)
    currency: str = Field(default="KZT", min_length=3, max_length=3)
    pay_schedule: Literal["monthly", "biweekly", "weekly", "other"] = "monthly"
    payday_day: Optional[int] = Field(default=None, ge=1, le=31)
    start_date: Optional[datetime] = None
    eligible_from: Optional[datetime] = None
    effective_from: Optional[datetime] = None


class EmployeeOnboardingResponse(BaseModel):
    employee: EmployeeRead
    employment: EmploymentRead
    salary_profile: SalaryProfileRead
