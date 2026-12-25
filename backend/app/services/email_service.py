"""Email delivery: an outbox in the database and one small worker.

`enqueue` saves the email in the caller's transaction, so an action and its
email are stored together or not at all. The worker sends it afterwards, and
nothing that goes wrong there can undo the action.

A lost answer from the provider is not a duplicate: every attempt carries the
same idempotency key, which Resend honours for 24 hours. Retries stop earlier.

Logs name the email's id and kind only, never the address, link or content.
"""

from __future__ import annotations

import asyncio
import logging
import re
from contextlib import suppress
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Optional, Protocol
from uuid import uuid4

import httpx
from sqlalchemy import event, func, select, update
from sqlalchemy.dialects.postgresql import insert as postgresql_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.models import (
    EMAIL_CANCELLED,
    EMAIL_FAILED,
    EMAIL_NOT_SENT,
    EMAIL_PENDING,
    EMAIL_SENDING,
    EMAIL_SENT,
    EmailOutbox,
    User,
)

logger = logging.getLogger("arqau.email")

RETRY_AFTER = tuple(timedelta(minutes=m) for m in (1, 5, 30, 120, 720))
MAX_ATTEMPTS = len(RETRY_AFTER) + 1
# Shorter than the provider's 24-hour memory of idempotency keys.
RETRY_WINDOW = timedelta(hours=23)
# A worker that died in the middle gives the email back after this long.
LEASE = timedelta(minutes=3)
# Seconds. Longer than one request to the provider usually takes.
STOP_TIMEOUT = 20
BATCH = 20


@dataclass(frozen=True)
class Message:
    to: str
    subject: str
    html: str
    text: str


class DeliveryError(Exception):
    """`code` is safe to store: it never contains the provider's own message."""

    def __init__(self, code: str, *, retry: bool, wait: Optional[timedelta] = None) -> None:
        super().__init__(code)
        self.code, self.retry, self.wait = code, retry, wait


class EmailProvider(Protocol):
    delivers: bool

    async def send(self, message: Message, key: str) -> Optional[str]:
        """Return the provider's message id, or raise DeliveryError."""


class LogProvider:
    """Sends nothing. The email stays in the outbox, marked as not sent."""

    delivers = False

    async def send(self, message: Message, key: str) -> Optional[str]:
        return None


class ResendProvider:
    delivers = True
    URL = "https://api.resend.com/emails"

    def __init__(self, api_key: str, sender: str, transport: Optional[httpx.AsyncBaseTransport] = None) -> None:
        self._headers = {"Authorization": f"Bearer {api_key}"}
        self._sender = sender
        self._transport = transport

    async def send(self, message: Message, key: str) -> Optional[str]:
        try:
            async with httpx.AsyncClient(timeout=15, transport=self._transport) as client:
                response = await client.post(
                    self.URL,
                    headers={**self._headers, "Idempotency-Key": key},
                    json={"from": self._sender, "to": [message.to], "subject": message.subject,
                          "html": message.html, "text": message.text},
                )
        except httpx.HTTPError as exc:
            raise DeliveryError(f"network_{type(exc).__name__}", retry=True) from None
        try:
            body = response.json()
        except ValueError:
            body = {}
        body = body if isinstance(body, dict) else {}
        if response.is_success:
            return str(body["id"])[:100] if body.get("id") else None

        status = response.status_code
        name = re.sub(r"[^a-z_]", "", str(body.get("name", "")).lower())[:60]
        wait = response.headers.get("retry-after", "")
        raise DeliveryError(
            f"http_{status}" + (f"_{name}" if name else ""),
            # 401 and 403 mean a wrong key or domain: worth another try once it is corrected.
            retry=status in (401, 403, 408, 429) or status >= 500 or name == "concurrent_idempotent_requests",
            wait=timedelta(seconds=min(int(wait), 3600)) if wait.isdigit() else None,
        )


def get_provider(settings: Optional[Settings] = None) -> EmailProvider:
    settings = settings or get_settings()
    if settings.email_provider == "resend":
        return ResendProvider(settings.resend_api_key, settings.email_from)
    return LogProvider()


# -- saving ------------------------------------------------------------------------


async def enqueue(
    db: AsyncSession, *, kind: str, key: str, data: dict,
    to: Optional[User] = None, email: Optional[str] = None, language: Optional[str] = None,
) -> None:
    """Save an email in the caller's transaction. The same `key` is saved once."""
    if to is not None and to.demo_sandbox_id:  # nobody reads the mail of a demo account
        return
    insert = postgresql_insert if db.get_bind().dialect.name == "postgresql" else sqlite_insert
    now = datetime.utcnow()
    await db.execute(
        insert(EmailOutbox).values(
            id=str(uuid4()), dedupe_key=key, kind=kind, data=data,
            recipient=to.email if to else email, recipient_user_id=to.id if to else None,
            language=language or (to.language if to else None) or "ru",
            status=EMAIL_PENDING, attempts=0, next_attempt_at=now, created_at=now,
        ).on_conflict_do_nothing(index_elements=["dedupe_key"])
    )
    db.sync_session.info["email_saved"] = True


_wake: Optional[asyncio.Event] = None


@event.listens_for(Session, "after_commit")
def _wake_worker(session: Session) -> None:
    if session.info.pop("email_saved", False) and _wake is not None:
        _wake.set()


# -- sending -----------------------------------------------------------------------


async def _claim(sessions: async_sessionmaker, now: datetime) -> Optional[EmailOutbox]:
    """Take one due email. Two workers can never take the same one."""
    due = (EmailOutbox.status.in_((EMAIL_PENDING, EMAIL_SENDING)), EmailOutbox.next_attempt_at <= now)
    async with sessions() as db:
        candidates = (await db.execute(
            select(EmailOutbox).where(*due).order_by(EmailOutbox.next_attempt_at, EmailOutbox.id).limit(BATCH)
        )).scalars().all()
        for row in candidates:
            exhausted = row.attempts >= MAX_ATTEMPTS or (
                row.first_attempt_at is not None and now - row.first_attempt_at > RETRY_WINDOW
            )
            values = {"status": EMAIL_FAILED, "last_error": row.last_error or "interrupted"} if exhausted else {
                "status": EMAIL_SENDING, "attempts": row.attempts + 1,
                "first_attempt_at": row.first_attempt_at or now, "next_attempt_at": now + LEASE,
            }
            taken = await db.execute(
                update(EmailOutbox)
                .where(EmailOutbox.id == row.id, EmailOutbox.attempts == row.attempts, *due)
                .values(**values).execution_options(synchronize_session=False)
            )
            await db.commit()
            if taken.rowcount != 1:
                continue
            if exhausted:
                logger.error("email %s (%s) gave up", row.id, row.kind)
                continue
            await db.refresh(row)
            db.expunge(row)
            return row
    return None


async def _finish(sessions: async_sessionmaker, row: EmailOutbox, **values) -> None:
    async with sessions() as db:
        await db.execute(
            update(EmailOutbox)
            # Another worker may have taken over after the lease ran out.
            .where(EmailOutbox.id == row.id, EmailOutbox.status == EMAIL_SENDING, EmailOutbox.attempts == row.attempts)
            .values(**values).execution_options(synchronize_session=False)
        )
        await db.commit()


async def deliver_one(sessions: async_sessionmaker, provider: EmailProvider, now: Optional[datetime] = None) -> bool:
    """Send one due email. False when there is none."""
    from app.services.notification_service import compose  # it saves emails through this module

    now = now or datetime.utcnow()
    row = await _claim(sessions, now)
    if row is None:
        return False
    try:
        async with sessions() as db:
            message = await compose(db, row)
        if message is None:
            await _finish(sessions, row, status=EMAIL_CANCELLED)
            return True
        message_id = await provider.send(message, row.id)
    except Exception as exc:
        error = exc if isinstance(exc, DeliveryError) else DeliveryError(f"internal_{type(exc).__name__}", retry=True)
        retry = error.retry and row.attempts < MAX_ATTEMPTS
        # Without the traceback: it could quote the address or the link.
        logger.warning("email %s (%s) attempt %d failed: %s", row.id, row.kind, row.attempts, error.code)
        if retry:
            wait = max(RETRY_AFTER[row.attempts - 1], error.wait or timedelta())
            await _finish(sessions, row, status=EMAIL_PENDING, last_error=error.code, next_attempt_at=now + wait)
        else:
            await _finish(sessions, row, status=EMAIL_FAILED, last_error=error.code)
        return True
    await _finish(
        sessions, row, status=EMAIL_SENT if provider.delivers else EMAIL_NOT_SENT, last_error=None,
        provider_message_id=message_id, sent_at=now if provider.delivers else None,
    )
    logger.info("email %s (%s) %s", row.id, row.kind, "sent" if provider.delivers else "kept, no provider")
    return True


async def _seconds_until_next(sessions: async_sessionmaker) -> float:
    async with sessions() as db:
        at = (await db.execute(
            select(func.min(EmailOutbox.next_attempt_at))
            .where(EmailOutbox.status.in_((EMAIL_PENDING, EMAIL_SENDING)))
        )).scalar_one()
    # New emails wake the worker, so an idle one does not keep the database busy.
    return min(max((at - datetime.utcnow()).total_seconds(), 0.05), 900) if at else 900


async def run_worker(stop: asyncio.Event) -> None:
    from app.core import database  # the factory is replaced when the database is reconfigured

    global _wake
    _wake = asyncio.Event()
    provider = get_provider()
    while not stop.is_set():
        _wake.clear()
        try:
            while not stop.is_set() and await deliver_one(database.async_session, provider):
                pass
            pause = await _seconds_until_next(database.async_session)
        except Exception as exc:
            logger.warning("email worker: %s", type(exc).__name__)
            pause = 60
        if not stop.is_set():
            with suppress(asyncio.TimeoutError):
                await asyncio.wait_for(_wake.wait(), pause)


async def stop_worker(worker: asyncio.Task, stop: asyncio.Event) -> None:
    """Let the email in progress finish. Cancelling at once would leave its connection open."""
    stop.set()
    if _wake is not None:
        _wake.set()
    await asyncio.wait({worker}, timeout=STOP_TIMEOUT)
    if not worker.done():
        worker.cancel()
        await asyncio.wait({worker})
