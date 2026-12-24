from datetime import date as Date
from datetime import datetime, timedelta
from typing import Annotated, Literal, Optional

from pydantic import AfterValidator, BaseModel, ConfigDict, StringConstraints, model_validator

from app.schemas.types import NonNegativeAmountMinor, PositiveAmountMinor

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
Note = Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)]


def _valid_entry_date(value: str) -> str:
    try:
        day = Date.fromisoformat(value[:10])
        if len(value) > 10:
            datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError as exc:
        raise ValueError("date must be an ISO date") from exc
    # One day of slack: users ahead of UTC may already be in tomorrow.
    if day > datetime.utcnow().date() + timedelta(days=1):
        raise ValueError("date cannot be in the future")
    return value


EntryDate = Annotated[str, AfterValidator(_valid_entry_date)]


class _Update(BaseModel):
    """Partial update: only listed fields, and no explicit nulls unless Optional."""

    model_config = ConfigDict(extra="forbid")


class TransactionCreate(BaseModel):
    type: Literal["income", "expense"]
    amount_minor: PositiveAmountMinor
    category: Optional[Note] = None
    merchant: Optional[Note] = None
    description: Optional[Note] = None
    date: Optional[EntryDate] = None


class TransactionUpdate(_Update):
    type: Literal["income", "expense"] = None
    amount_minor: PositiveAmountMinor = None
    category: Optional[Note] = None
    merchant: Optional[Note] = None
    description: Optional[Note] = None
    date: EntryDate = None


class TransactionResponse(BaseModel):
    id: str
    user_id: str
    type: str
    amount_minor: int
    category: Optional[str] = None
    merchant: Optional[str] = None
    description: Optional[str] = None
    date: Optional[str] = None
    created_at: Optional[str] = None

    model_config = {"from_attributes": True}


class FinanceSummary(BaseModel):
    total_income_minor: int
    total_expense_minor: int
    net_balance_minor: int
    transaction_count: int

    # Current calendar month, from the same calculation the AI uses.
    month_start: Optional[str] = None
    month_end: Optional[str] = None
    month_income_minor: int = 0
    month_expense_minor: int = 0
    month_net_minor: int = 0
    budgets_set_aside_minor: int = 0
    safe_to_spend_minor: Optional[int] = None
    safe_to_spend_per_day_minor: Optional[int] = None
    days_left_in_month: int = 0


class BudgetCreate(BaseModel):
    category: Name
    limit_minor: PositiveAmountMinor
    period: Optional[Literal["weekly", "monthly"]] = "monthly"


class BudgetUpdate(_Update):
    category: Name = None
    limit_minor: PositiveAmountMinor = None
    period: Literal["weekly", "monthly"] = None


class BudgetResponse(BaseModel):
    id: str
    user_id: str
    category: str
    limit_minor: int
    spent_minor: int
    period: str
    remaining_minor: int

    model_config = {"from_attributes": True}


class GoalCreate(BaseModel):
    title: Name
    target_minor: PositiveAmountMinor
    current_minor: Optional[NonNegativeAmountMinor] = 0
    deadline: Optional[Note] = None


class GoalUpdate(_Update):
    title: Name = None
    target_minor: PositiveAmountMinor = None
    current_minor: NonNegativeAmountMinor = None
    # Adds to the saved amount in the database, so two updates cannot overwrite
    # each other.
    add_minor: PositiveAmountMinor = None
    deadline: Optional[Note] = None
    status: Literal["active", "completed", "paused"] = None

    @model_validator(mode="after")
    def one_way_to_change_saved_amount(self):
        if {"current_minor", "add_minor"} <= self.model_fields_set:
            raise ValueError("Send current_minor or add_minor, not both")
        return self


class GoalResponse(BaseModel):
    id: str
    user_id: str
    title: str
    target_minor: int
    current_minor: int
    deadline: Optional[str] = None
    status: str
    progress_pct: int

    model_config = {"from_attributes": True}
