"""The public demo. The rules are in app/services/demo_service.py."""

from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.auth import _issue_tokens, get_optional_user
from app.config import get_settings
from app.core.auth_rate_limit import enforce_demo_rate_limit, enforce_demo_switch_limit
from app.database import get_db
from app.models import User
from app.schemas.auth import TokenResponse
from app.services import demo_service as service

router = APIRouter(prefix="/demo", tags=["demo"])


class DemoStart(BaseModel):
    role: Literal["employee", "manager", "owner"] = "employee"
    language: Literal["ru", "en"] = "en"


def _enabled() -> None:
    if not get_settings().demo_enabled:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="The demo is turned off")


async def _sign_in(db: AsyncSession, copy, role: str) -> TokenResponse:
    # An ordinary session of the account with that role. It gets no other rights.
    return await _issue_tokens(db, await db.get(User, service.account_id(copy, role)))


@router.post("/session", response_model=TokenResponse, dependencies=[Depends(_enabled)])
async def start(
    data: DemoStart, request: Request,
    user: Optional[User] = Depends(get_optional_user), db: AsyncSession = Depends(get_db),
):
    """A new demo, or another role in the caller's own one."""
    if user is None:
        await enforce_demo_rate_limit(request)
        await service.make_room(db)
        return await _sign_in(db, await service.create_copy(db, data.language), data.role)
    copy = await service.copy_of(db, user)
    if copy is None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Sign out before you open the demo")
    await enforce_demo_switch_limit(copy.id)
    return await _sign_in(db, copy, data.role)


@router.post("/reset", response_model=TokenResponse, dependencies=[Depends(_enabled)])
async def reset(
    data: DemoStart, request: Request,
    user: Optional[User] = Depends(get_optional_user), db: AsyncSession = Depends(get_db),
):
    """Replace the caller's own demo with a fresh one. Real accounts are refused."""
    copy = await service.copy_of(db, user) if user else None
    if copy is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only a demo can be started over")
    await enforce_demo_rate_limit(request)
    # Both or neither.
    await service.delete_copy(db, copy.id)
    db.expunge_all()
    return await _sign_in(db, await service.create_copy(db, data.language), data.role)
