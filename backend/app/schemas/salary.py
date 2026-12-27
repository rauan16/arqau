from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator, model_validator

from app.schemas.types import MAX_AMOUNT_MINOR, MAX_HOURLY_RATE_MINOR, NaiveUtcDatetime

PayType = Literal["monthly", "hourly"]


class PayTerms(BaseModel):
    """Either a monthly salary or an hourly rate, never both."""

    pay_type: PayType = "monthly"
    monthly_salary_amount_minor: int = Field(0, ge=0, le=MAX_AMOUNT_MINOR)
    hourly_rate_minor: Optional[int] = Field(None, gt=0, le=MAX_HOURLY_RATE_MINOR)

    @model_validator(mode="after")
    def one_kind_of_pay(self):
        check_pay(self.pay_type, self.monthly_salary_amount_minor, self.hourly_rate_minor)
        return self


def check_pay(pay_type: str, monthly: int, hourly: Optional[int]) -> None:
    if pay_type == "hourly" and (monthly or not hourly):
        raise ValueError("Hourly pay needs an hourly rate and no monthly salary")
    if pay_type == "monthly" and (hourly or not monthly):
        raise ValueError("Monthly pay needs a monthly salary and no hourly rate")


class SalaryProfileCreate(PayTerms):
    employment_id: str
    currency: str = Field(..., min_length=3)
    pay_schedule: Literal["monthly", "biweekly", "weekly", "other"] = "monthly"
    payday_day: Optional[int] = Field(None, ge=1, le=31)
    effective_from: NaiveUtcDatetime
    effective_to: Optional[NaiveUtcDatetime] = None

    @field_validator("effective_to")
    @classmethod
    def effective_to_after_effective_from(cls, value: Optional[datetime], info) -> Optional[datetime]:
        if value and value < info.data["effective_from"]:
            raise ValueError("effective_to must be after or equal to effective_from")
        return value


class SalaryProfileRead(BaseModel):
    id: str
    employment_id: str
    currency: str
    monthly_salary_amount_minor: int
    pay_type: PayType = "monthly"
    hourly_rate_minor: Optional[int] = None
    pay_schedule: str
    payday_day: Optional[int] = None
    effective_from: datetime
    effective_to: Optional[datetime] = None
    status: str
    source: str
    created_at: datetime
    updated_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


class SalaryProfileUpdate(BaseModel):
    currency: Optional[str] = None
    monthly_salary_amount_minor: Optional[int] = Field(None, gt=0, le=MAX_AMOUNT_MINOR)
    pay_type: Optional[PayType] = None
    hourly_rate_minor: Optional[int] = Field(None, gt=0, le=MAX_HOURLY_RATE_MINOR)
    pay_schedule: Optional[Literal["monthly", "biweekly", "weekly", "other"]] = None
    payday_day: Optional[int] = Field(None, ge=1, le=31)
    effective_from: Optional[NaiveUtcDatetime] = None
    effective_to: Optional[NaiveUtcDatetime] = None
    status: Optional[str] = None
    source: Optional[str] = None

    @field_validator("effective_to")
    @classmethod
    def effective_to_after_effective_from(cls, value: Optional[datetime], info) -> Optional[datetime]:
        if value and info.data.get("effective_from") and value < info.data["effective_from"]:
            raise ValueError("effective_to must be after or equal to effective_from")
        return value
