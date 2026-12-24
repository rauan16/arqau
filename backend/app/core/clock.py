"""The calendar day people see: Kazakhstan time, not the server's UTC."""

from datetime import date, datetime, timedelta, timezone

# All of Kazakhstan has used UTC+5, without daylight saving, since March 2024.
# A fixed offset needs no time zone database on the server.
LOCAL_TIMEZONE = timezone(timedelta(hours=5), "Asia/Almaty")


def local_date(utc: datetime) -> date:
    """The local day of a stored naive UTC timestamp."""
    return utc.replace(tzinfo=timezone.utc).astimezone(LOCAL_TIMEZONE).date()


def local_today() -> date:
    return datetime.now(LOCAL_TIMEZONE).date()
