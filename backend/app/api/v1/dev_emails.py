"""Captured emails for local demonstrations. Added only when EMAIL_PREVIEW is on.

Nothing listed here was sent. The page contains working invitation links, so it
answers this computer only and is refused in production by the settings.
"""

from html import escape

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import HTMLResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import EmailOutbox
from app.services.notification_service import compose


def this_computer_only(request: Request) -> None:
    host = (request.headers.get("host") or "").rsplit(":", 1)[0]
    if request.client is None or request.client.host not in ("127.0.0.1", "::1") or host not in ("127.0.0.1", "localhost"):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)


router = APIRouter(prefix="/dev/emails", include_in_schema=False, dependencies=[Depends(this_computer_only)])

STYLE = (
    "<style>body{font:15px/1.5 Manrope,Helvetica,Arial,sans-serif;color:#171310;margin:0;padding:32px;max-width:900px}"
    "table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:10px 12px 10px 0;border-top:1px solid #e4e2df}"
    "a{color:#b04010}.note{background:#f26722;padding:10px 32px;margin:-32px -32px 24px;font-weight:700}</style>"
)


async def show(db: AsyncSession, row: EmailOutbox):
    try:
        return await compose(db, row, processed=row.status in ("sent", "not_sent"))
    except RuntimeError:  # the invitation's link was made with an earlier SECRET_KEY
        return None


@router.get("", response_class=HTMLResponse)
async def list_emails(db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(
        select(EmailOutbox).order_by(EmailOutbox.created_at.desc(), EmailOutbox.id).limit(100)
    )).scalars().all()
    lines = []
    for row in rows:
        message = await show(db, row)
        subject = f'<a href="/dev/emails/{row.id}">{escape(message.subject)}</a>' if message else "no longer relevant"
        lines.append(f"<tr><td>{row.created_at:%d.%m %H:%M} UTC</td><td>{escape(row.recipient)}</td>"
                     f"<td>{subject}</td><td>{escape(row.status)}</td></tr>")
    return HTMLResponse(
        f'<!DOCTYPE html><html lang="en"><meta charset="utf-8"><title>Captured emails</title>{STYLE}'
        '<p class="note">Demonstration. None of these emails was sent.</p><h1>Captured emails</h1>'
        f"<table><tr><th>Created</th><th>To</th><th>Subject</th><th>Status</th></tr>{''.join(lines)}</table>"
    )


@router.get("/{email_id}", response_class=HTMLResponse)
async def show_email(email_id: str, text: bool = False, db: AsyncSession = Depends(get_db)):
    row = await db.get(EmailOutbox, email_id)
    message = await show(db, row) if row else None
    if message is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Email not found or no longer relevant")
    return HTMLResponse(f"<meta charset=utf-8><pre>{escape(message.text)}</pre>" if text else message.html)
