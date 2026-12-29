from datetime import date
from typing import Annotated, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.types import PositiveAmountMinor


class StatementFile(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # The text of a CSV file. The whole request is limited to 64 KiB before this.
    content: Annotated[str, Field(min_length=1, max_length=65_536)]


class StatementImport(StatementFile):
    # Repeating payments the person agreed to keep as bills, by their amount.
    bills: Annotated[list[PositiveAmountMinor], Field(max_length=50)] = []
    # Take what is left from the balance in the file.
    use_balance: bool = False


class StatementExample(BaseModel):
    content: str


class StatementLine(BaseModel):
    date: date
    amount_minor: int
    text: str
    category: str


class StatementBill(BaseModel):
    title: str
    amount_minor: int
    due_date: date


class StatementPreview(BaseModel):
    first_day: date
    last_day: date
    found: int
    new: int
    duplicates: int
    skipped: int
    income_minor: int
    expense_minor: int
    # Money on the account now, when the file says so and it is recent enough to use.
    balance_minor: Optional[int] = None
    pay_status: Literal["ready", "too_short", "no_regular_pay"]
    usual_pay_minor: Optional[int] = None
    next_pay: Optional[date] = None
    bills: list[StatementBill]
    newest: list[StatementLine]
    # The demo swaps its made-up records for the file's. A real account only gets new ones.
    replaces: bool


class StatementResult(BaseModel):
    added: int
    duplicates: int
    bills: int
