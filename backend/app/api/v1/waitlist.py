"""The Early Access list. Addresses can be added here and nowhere read."""

import logging
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth_rate_limit import enforce_waitlist_rate_limit
from app.database import get_db
from app.models import WaitlistEntry

logger = logging.getLogger("arqau.waitlist")
router = APIRouter(prefix="/waitlist", tags=["waitlist"])


class WaitlistJoin(BaseModel):
    email: EmailStr
    language: Literal["ru", "en"] = "ru"


class WaitlistJoined(BaseModel):
    status: Literal["received"] = "received"


@router.post("", response_model=WaitlistJoined, dependencies=[Depends(enforce_waitlist_rate_limit)])
async def join(data: WaitlistJoin, db: AsyncSession = Depends(get_db)):
    """The answer is the same for a new and a known address, so it tells nobody who is on the list."""
    email = str(data.email).lower()
    try:
        if (await db.execute(select(WaitlistEntry.id).where(WaitlistEntry.email == email))).first() is None:
            db.add(WaitlistEntry(email=email, language=data.language))
            await db.commit()
    except IntegrityError:  # the same address arrived twice at once and is saved already
        await db.rollback()
    except (SQLAlchemyError, OSError) as exc:  # OSError: no connection to the database
        # Only the type: the full text contains the address.
        logger.error("a waitlist address was not saved: %s", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="The request was not saved. Try again later."
        ) from None
    return WaitlistJoined()
