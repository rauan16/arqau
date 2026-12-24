"""Invitations by email. The rules are in app/services/invitation_service.py."""

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.auth import get_current_user, oauth2_scheme
from app.database import get_db
from app.models import Invitation, User
from app.schemas.employment import EmploymentRead
from app.schemas.invitation import (
    InvitationAccepted,
    InvitationAnswer,
    InvitationCreate,
    InvitationPreview,
    InvitationRead,
    InvitationTerms,
    InvitationToken,
)
from app.services import invitation_service as service

company_router = APIRouter(prefix="/employers", tags=["invitations"])
router = APIRouter(prefix="/invitations", tags=["invitations"])


async def get_optional_user(
    token: Optional[str] = Depends(oauth2_scheme), db: AsyncSession = Depends(get_db)
) -> Optional[User]:
    """None without a session. A broken session is still a 401, so the page can renew it."""
    return await get_current_user(token, db) if token else None


async def _read(db: AsyncSession, user: User, invitation: Invitation) -> InvitationRead:
    [shown] = await service.list_for_company(db, user, invitation.employer_id, only=invitation.id)
    return shown


@company_router.post("/{employer_id}/invitations", response_model=InvitationRead, status_code=status.HTTP_201_CREATED)
async def create_invitation(
    employer_id: str,
    data: InvitationCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Invite an address. The answer never tells whether it has an ARQAU account."""
    return await _read(db, current_user, await service.create(db, current_user, employer_id, data))


@company_router.get("/{employer_id}/invitations", response_model=list[InvitationRead])
async def list_invitations(
    employer_id: str, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    return await service.list_for_company(db, current_user, employer_id)


@company_router.post("/{employer_id}/invitations/{invitation_id}/resend", response_model=InvitationRead)
async def resend_invitation(
    employer_id: str,
    invitation_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await _read(db, current_user, await service.resend(db, current_user, employer_id, invitation_id))


@company_router.post("/{employer_id}/invitations/{invitation_id}/withdraw", response_model=InvitationRead)
async def withdraw_invitation(
    employer_id: str,
    invitation_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await _read(db, current_user, await service.withdraw(db, current_user, employer_id, invitation_id))


@router.get("/mine", response_model=list[InvitationTerms])
async def list_my_invitations(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return await service.list_for_person(db, current_user)


@router.post("/preview", response_model=InvitationPreview)
async def preview_invitation(
    data: InvitationToken,
    user: Optional[User] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    """What the link shows. POST, so the token stays out of addresses and logs."""
    return await service.preview(db, data.token, user)


@router.post("/accept", response_model=InvitationAccepted)
async def accept_invitation(
    data: InvitationAnswer, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    try:
        employment, employer = await service.accept(db, current_user, data)
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Please try again") from exc
    return InvitationAccepted(
        employer_name=employer.display_name or employer.legal_name, employment=EmploymentRead.model_validate(employment)
    )


@router.post("/decline", status_code=status.HTTP_204_NO_CONTENT)
async def decline_invitation(
    data: InvitationAnswer,
    user: Optional[User] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    await service.decline(db, data, user)
