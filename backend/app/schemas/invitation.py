from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator

from app.schemas.employment import EmploymentRead
from app.schemas.salary import PayTerms, PayType
from app.schemas.types import NaiveUtcDatetime

Language = Literal["ru", "en"]


class InvitationCreate(PayTerms):
    email: EmailStr
    display_name: Optional[str] = Field(None, max_length=120)
    external_employee_id: Optional[str] = Field(None, max_length=60)
    department_id: Optional[str] = None
    currency: str = Field(default="KZT", pattern=r"^[A-Za-z]{3}$")
    pay_schedule: Literal["monthly", "biweekly", "weekly", "other"] = "monthly"
    payday_day: Optional[int] = Field(default=None, ge=1, le=31)
    start_date: Optional[NaiveUtcDatetime] = None
    # Of the email. The person may not have an account, so the company chooses.
    language: Language = "ru"

    @field_validator("display_name", "external_employee_id")
    @classmethod
    def tidy(cls, value: Optional[str]) -> Optional[str]:
        return " ".join((value or "").split()) or None


class InvitationRead(BaseModel):
    """What the company sees: only what it typed, and the state of its own invitation."""

    id: str
    email: str
    status: Literal["pending", "expired", "accepted", "declined", "withdrawn", "replaced"]
    email_status: Literal["queued", "sent", "failed", "not_sent"]
    display_name: Optional[str] = None
    external_employee_id: Optional[str] = None
    department_id: Optional[str] = None
    department_name: Optional[str] = None
    monthly_salary_amount_minor: int
    pay_type: PayType = "monthly"
    hourly_rate_minor: Optional[int] = None
    currency: str
    start_date: datetime
    expires_at: datetime
    created_at: datetime


class InvitationToken(BaseModel):
    token: str = Field(..., min_length=20, max_length=100)


class InvitationAnswer(BaseModel):
    """The link's token, or the id of an invitation listed for a confirmed address."""

    token: Optional[str] = Field(None, min_length=20, max_length=100)
    invitation_id: Optional[str] = None

    @model_validator(mode="after")
    def exactly_one(self):
        if bool(self.token) == bool(self.invitation_id):
            raise ValueError("Provide exactly one of token or invitation_id")
        return self


class InvitationTerms(BaseModel):
    invitation_id: str
    employer_name: str
    monthly_salary_amount_minor: int
    pay_type: PayType = "monthly"
    hourly_rate_minor: Optional[int] = None
    currency: str
    department_name: Optional[str] = None
    start_date: datetime
    expires_at: datetime


class InvitationPreview(BaseModel):
    """Behind the link. The terms appear only for the signed-in recipient."""

    status: Literal["pending", "expired", "accepted", "declined", "withdrawn", "replaced"]
    employer_name: str
    # "a***@example.com": enough to recognise one's own address.
    email_hint: str
    expires_at: datetime
    # None when nobody is signed in.
    for_you: Optional[bool] = None
    terms: Optional[InvitationTerms] = None


class InvitationAccepted(BaseModel):
    employer_name: str
    employment: EmploymentRead
