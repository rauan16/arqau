from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, EmailStr, Field, model_validator

from app.schemas.employment import EmploymentRead
from app.schemas.salary import PayTerms, PayType, SalaryProfileRead
from app.schemas.types import NaiveUtcDatetime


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


class EmployerEmployeeRead(EmployeeRead):
    """Employer directory row: the person plus this employer's terms."""

    employment_id: str
    employment_status: str
    start_date: Optional[datetime] = None
    end_date: Optional[datetime] = None
    department_id: Optional[str] = None
    department_name: Optional[str] = None
    # This person's company role, for those who manage access.
    company_role: Optional[str] = None
    is_you: bool = False
    # Empty for anyone without the right to see salaries.
    salary_profile_id: Optional[str] = None
    monthly_salary_amount_minor: Optional[int] = None
    pay_type: Optional[PayType] = None
    hourly_rate_minor: Optional[int] = None
    currency: Optional[str] = None


class EmployeeOnboardingCreate(PayTerms):
    """Create an employee, their employment, and salary profile atomically."""

    email: EmailStr
    external_employee_id: Optional[str] = None
    display_name: Optional[str] = None
    department_id: Optional[str] = None
    currency: str = Field(default="KZT", min_length=3, max_length=3)
    pay_schedule: Literal["monthly", "biweekly", "weekly", "other"] = "monthly"
    payday_day: Optional[int] = Field(default=None, ge=1, le=31)
    start_date: Optional[NaiveUtcDatetime] = None
    eligible_from: Optional[NaiveUtcDatetime] = None
    effective_from: Optional[NaiveUtcDatetime] = None


class EmployeeOnboardingResponse(BaseModel):
    employee: EmployeeRead
    employment: EmploymentRead
    salary_profile: SalaryProfileRead
