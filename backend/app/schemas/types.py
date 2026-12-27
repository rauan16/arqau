"""Shared schema field types."""

from datetime import date, datetime, timezone
from typing import Annotated

from pydantic import AfterValidator, Field, StrictInt

# Money columns are 32-bit integers on PostgreSQL.
MAX_AMOUNT_MINOR = 2_147_483_647
# 25,000 tenge: a month of round-the-clock work at this rate still fits a money column.
MAX_HOURLY_RATE_MINOR = 2_500_000


def _to_naive_utc(value: datetime) -> datetime:
    """Columns store naive UTC; PostgreSQL rejects timezone-aware values."""
    if value.tzinfo is None:
        return value
    return value.astimezone(timezone.utc).replace(tzinfo=None)


NaiveUtcDatetime = Annotated[datetime, AfterValidator(_to_naive_utc)]

# Bounded so that date arithmetic around it can never overflow.
CalculationDate = Annotated[date, Field(ge=date(2000, 1, 1), le=date(2100, 12, 31))]

# Integer tiyin only: no floats, strings or booleans.
PositiveAmountMinor = Annotated[StrictInt, Field(gt=0, le=MAX_AMOUNT_MINOR)]
NonNegativeAmountMinor = Annotated[StrictInt, Field(ge=0, le=MAX_AMOUNT_MINOR)]
