"""Invitations by email: creating, withdrawing, opening and answering them.

Creating one never looks at the users table. The answer, its status code and
the work done are the same whether the address belongs to nobody, to a user,
to someone employed elsewhere or to someone invited by others.

The link holds a 256-bit token. The database holds only its hash. The token is
an HMAC of the invitation's random id with the server's secret, so the worker
can write the link without the token ever being stored.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
from datetime import datetime, timedelta
from typing import Optional
from uuid import uuid4

from fastapi import HTTPException, status
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.core.authorization import EMPLOYEES_MANAGE, assert_company_permission, forbidden, lock_company, not_found
from app.models import (
    EMAIL_CANCELLED,
    EMAIL_FAILED,
    EMAIL_NOT_SENT,
    EMAIL_SENT,
    EMPLOYMENT_ACTIVE,
    INVITATION_ACCEPTED,
    INVITATION_DECLINED,
    INVITATION_PENDING,
    INVITATION_REPLACED,
    INVITATION_WITHDRAWN,
    NOT_EMPLOYED,
    Department,
    EmailOutbox,
    Employee,
    Employer,
    Employment,
    Invitation,
    SalaryProfile,
    User,
)
from app.schemas.invitation import (
    InvitationAnswer,
    InvitationCreate,
    InvitationPreview,
    InvitationRead,
    InvitationTerms,
)
from app.services import audit_service as audit
from app.services import notification_service as notify
from app.services.company_service import get_department

VALID_FOR = timedelta(days=7)
# Against using ARQAU to write to strangers. Counted in the database, so a restart changes nothing.
MAX_PER_PERSON_AND_HOUR = 60
MAX_TO_ONE_ADDRESS_AND_DAY = 5
SHOWN_AFTER_ANSWER = timedelta(days=30)


def conflict(detail: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_409_CONFLICT, detail=detail)


def invitation_token(invitation_id: str) -> str:
    secret = get_settings().secret_key.encode()
    digest = hmac.new(secret, f"arqau:invitation:{invitation_id}".encode(), hashlib.sha256).digest()
    return base64.urlsafe_b64encode(digest).rstrip(b"=").decode()


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def current_status(invitation: Invitation) -> str:
    if invitation.status == INVITATION_PENDING and invitation.expires_at <= datetime.utcnow():
        return "expired"
    return invitation.status


# -- the company ---------------------------------------------------------------------


async def _limit(db: AsyncSession, actor: User, employer_id: str, email: str) -> None:
    now = datetime.utcnow()

    async def count(*where) -> int:
        return (await db.execute(select(func.count()).select_from(Invitation).where(*where))).scalar_one()

    if (
        await count(Invitation.invited_by_user_id == actor.id, Invitation.created_at > now - timedelta(hours=1))
        >= MAX_PER_PERSON_AND_HOUR
        or await count(Invitation.employer_id == employer_id, Invitation.email == email,
                       Invitation.created_at > now - timedelta(days=1)) >= MAX_TO_ONE_ADDRESS_AND_DAY
    ):
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="Too many invitations. Try again later.")


async def _store(db: AsyncSession, actor: User, employer_id: str, email: str, terms: dict) -> Invitation:
    """Save an invitation, its log entry and its email. Call under lock_company."""
    await _limit(db, actor, employer_id, email)
    # The earlier link stops working: one address has one open invitation per company.
    await db.execute(
        update(Invitation)
        .where(Invitation.employer_id == employer_id, Invitation.email == email, Invitation.status == INVITATION_PENDING)
        .values(status=INVITATION_REPLACED, answered_at=datetime.utcnow())
    )
    if terms["department_id"]:
        await get_department(db, employer_id, terms["department_id"], lock=True)
    new_id = str(uuid4())
    invitation = Invitation(
        id=new_id, employer_id=employer_id, email=email, token_hash=token_hash(invitation_token(new_id)),
        status=INVITATION_PENDING, expires_at=datetime.utcnow() + VALID_FOR, invited_by_user_id=actor.id,
        created_at=datetime.utcnow(), **terms,
    )
    db.add(invitation)
    await db.flush()
    await audit.record_audit_event(
        db, actor_user_id=actor.id, employer_id=employer_id, action=audit.INVITATION_CREATED,
        entity_type="invitation", entity_id=invitation.id,
    )
    await notify.invitation_created(db, invitation)
    return invitation


async def create(db: AsyncSession, actor: User, employer_id: str, data: InvitationCreate) -> Invitation:
    await assert_company_permission(actor, db, employer_id, EMPLOYEES_MANAGE)
    email = str(data.email).lower()
    if email == actor.email.lower():
        # Their own address, so nothing is revealed. The own-salary rule lives in onboarding.
        raise conflict("Add yourself as an employee instead of sending an invitation")
    await lock_company(db, employer_id)
    await assert_company_permission(actor, db, employer_id, EMPLOYEES_MANAGE)
    invitation = await _store(db, actor, employer_id, email, {
        **data.model_dump(exclude={"email", "currency", "start_date"}),
        "currency": data.currency.upper(), "start_date": data.start_date or datetime.utcnow(),
    })
    await db.commit()
    return invitation


async def _own_pending(db: AsyncSession, actor: User, employer_id: str, invitation_id: str) -> Invitation:
    await assert_company_permission(actor, db, employer_id, EMPLOYEES_MANAGE)
    await lock_company(db, employer_id)
    # Again: access may have been taken away while waiting for the lock.
    await assert_company_permission(actor, db, employer_id, EMPLOYEES_MANAGE)
    invitation = await db.get(Invitation, invitation_id, with_for_update=True, populate_existing=True)
    if invitation is None or invitation.employer_id != employer_id:
        raise not_found("Invitation")
    if invitation.status != INVITATION_PENDING:
        raise conflict("This invitation was already answered")
    return invitation


async def resend(db: AsyncSession, actor: User, employer_id: str, invitation_id: str) -> Invitation:
    """A new link with the same terms. The earlier link stops working."""
    old = await _own_pending(db, actor, employer_id, invitation_id)
    invitation = await _store(db, actor, employer_id, old.email, {
        field: getattr(old, field) for field in (
            "language", "display_name", "external_employee_id", "department_id", "monthly_salary_amount_minor",
            "pay_type", "hourly_rate_minor", "currency", "pay_schedule", "payday_day", "start_date",
        )
    })
    await db.commit()
    return invitation


async def withdraw(db: AsyncSession, actor: User, employer_id: str, invitation_id: str) -> Invitation:
    invitation = await _own_pending(db, actor, employer_id, invitation_id)
    invitation.status = INVITATION_WITHDRAWN
    invitation.answered_at = datetime.utcnow()
    await audit.record_audit_event(
        db, actor_user_id=actor.id, employer_id=employer_id, action=audit.INVITATION_WITHDRAWN,
        entity_type="invitation", entity_id=invitation.id,
    )
    await db.commit()
    return invitation


async def list_for_company(
    db: AsyncSession, actor: User, employer_id: str, only: Optional[str] = None
) -> list[InvitationRead]:
    """Open invitations and recent refusals. Accepted ones are employees now."""
    query = (
        select(Invitation, Department.name, EmailOutbox.status)
        .outerjoin(Department, Department.id == Invitation.department_id)
        .outerjoin(EmailOutbox, EmailOutbox.dedupe_key == "invitation:" + Invitation.id)
        .where(Invitation.employer_id == employer_id)
        .order_by(Invitation.created_at.desc(), Invitation.id)
    )
    if only:
        query = query.where(Invitation.id == only)
    else:
        await assert_company_permission(actor, db, employer_id, EMPLOYEES_MANAGE)
        query = query.where(
            (Invitation.status == INVITATION_PENDING)
            | ((Invitation.status == INVITATION_DECLINED)
               & (Invitation.answered_at > datetime.utcnow() - SHOWN_AFTER_ANSWER))
        )
    emails = {EMAIL_SENT: "sent", EMAIL_FAILED: "failed", EMAIL_NOT_SENT: "not_sent", EMAIL_CANCELLED: "not_sent"}
    return [
        InvitationRead(
            **{field: getattr(invitation, field) for field in (
                "id", "email", "display_name", "external_employee_id", "department_id",
                "monthly_salary_amount_minor", "pay_type", "hourly_rate_minor", "currency", "start_date", "expires_at", "created_at")},
            status=current_status(invitation), department_name=department, email_status=emails.get(email, "queued"),
        )
        for invitation, department, email in (await db.execute(query)).all()
    ]


# -- the invited person ----------------------------------------------------------------


async def _by_token(db: AsyncSession, token: str) -> Invitation:
    invitation = (await db.execute(
        select(Invitation).where(Invitation.token_hash == token_hash(token))
    )).scalar_one_or_none()
    if invitation is None:
        raise not_found("Invitation")
    return invitation


def _hint(email: str) -> str:
    name, _, domain = email.partition("@")
    return f"{name[:1]}***@{domain}"


def _is_for(invitation: Invitation, user: User) -> bool:
    return invitation.email == user.email.lower()


async def _terms(db: AsyncSession, invitation: Invitation, employer: Employer) -> InvitationTerms:
    department = await db.get(Department, invitation.department_id) if invitation.department_id else None
    return InvitationTerms(
        invitation_id=invitation.id, employer_name=employer.display_name or employer.legal_name,
        monthly_salary_amount_minor=invitation.monthly_salary_amount_minor, currency=invitation.currency,
        pay_type=invitation.pay_type, hourly_rate_minor=invitation.hourly_rate_minor,
        department_name=department.name if department else None,
        start_date=invitation.start_date, expires_at=invitation.expires_at,
    )


async def preview(db: AsyncSession, token: str, user: Optional[User]) -> InvitationPreview:
    invitation = await _by_token(db, token)
    employer = await db.get(Employer, invitation.employer_id)
    state = current_status(invitation)
    for_you = _is_for(invitation, user) if user else None
    return InvitationPreview(
        status=state, employer_name=employer.display_name or employer.legal_name, email_hint=_hint(invitation.email),
        expires_at=invitation.expires_at, for_you=for_you,
        terms=await _terms(db, invitation, employer) if for_you and state == INVITATION_PENDING else None,
    )


async def may_register(db: AsyncSession, token: str, email: str) -> bool:
    """Whether this link still invites this address. Accepting it stays a separate step."""
    invitation = (await db.execute(
        select(Invitation).where(Invitation.token_hash == token_hash(token))
    )).scalar_one_or_none()
    return (invitation is not None and current_status(invitation) == INVITATION_PENDING
            and invitation.email == email.lower())


async def list_for_person(db: AsyncSession, user: User) -> list[InvitationTerms]:
    """Only for a confirmed address: anyone can register with someone else's."""
    if not user.is_verified:
        return []
    rows = await db.execute(
        select(Invitation, Employer).join(Employer, Employer.id == Invitation.employer_id).where(
            Invitation.email == user.email.lower(), Invitation.status == INVITATION_PENDING,
            Invitation.expires_at > datetime.utcnow(),
        ).order_by(Invitation.created_at.desc())
    )
    return [await _terms(db, invitation, employer) for invitation, employer in rows.all()]


async def _open(db: AsyncSession, data: InvitationAnswer, user: Optional[User]) -> Invitation:
    """The invitation this answer is about, locked and still open."""
    if data.token:
        invitation = await _by_token(db, data.token)
    else:
        invitation = await db.get(Invitation, data.invitation_id)
        # Without the link, only a confirmed address proves who is asking.
        if invitation is None or user is None or not user.is_verified or not _is_for(invitation, user):
            raise not_found("Invitation")
    invitation = await db.get(Invitation, invitation.id, with_for_update=True, populate_existing=True)
    state = current_status(invitation)
    if state != INVITATION_PENDING:
        raise conflict({
            "expired": "This invitation has expired",
            INVITATION_WITHDRAWN: "The company withdrew this invitation",
            INVITATION_REPLACED: "The company sent a newer invitation",
        }.get(state, "This invitation was already answered"))
    return invitation


async def accept(db: AsyncSession, user: User, data: InvitationAnswer) -> tuple[Employment, Employer]:
    """Create the employment. The only place where an invitation becomes one."""
    # Lock the person first, so accepting two offers at once cannot activate both.
    await db.execute(select(User.id).where(User.id == user.id).with_for_update(key_share=True))
    employee = (await db.execute(
        select(Employee).where(Employee.user_id == user.id).with_for_update()
    )).scalar_one_or_none()
    invitation = await _open(db, data, user)
    if not _is_for(invitation, user):
        raise forbidden("This invitation was sent to another email address")
    if employee:
        jobs = (await db.execute(select(Employment.employer_id).where(
            Employment.employee_id == employee.id, Employment.status.not_in(NOT_EMPLOYED)
        ))).scalars().all()
        if invitation.employer_id in jobs:
            raise conflict("You already work at this company")
        if jobs:
            raise conflict("You are already linked to another employer")
    if invitation.department_id:
        await get_department(db, invitation.employer_id, invitation.department_id, lock=True)

    if employee is None:
        employee = Employee(user_id=user.id, status="active")
        db.add(employee)
        await db.flush()
    employment = Employment(
        employee_id=employee.id, employer_id=invitation.employer_id, employment_type="full_time",
        status=EMPLOYMENT_ACTIVE, start_date=invitation.start_date, eligible_from=invitation.start_date,
        department_id=invitation.department_id, display_name=invitation.display_name,
        external_employee_id=invitation.external_employee_id,
    )
    db.add(employment)
    await db.flush()
    salary = SalaryProfile(
        employment_id=employment.id, currency=invitation.currency,
        monthly_salary_amount_minor=invitation.monthly_salary_amount_minor, pay_schedule=invitation.pay_schedule,
        pay_type=invitation.pay_type, hourly_rate_minor=invitation.hourly_rate_minor,
        payday_day=invitation.payday_day, effective_from=invitation.start_date, status="active", source="manual",
    )
    db.add(salary)
    await db.flush()
    invitation.status = INVITATION_ACCEPTED
    invitation.answered_at = datetime.utcnow()
    invitation.employment_id = employment.id
    if data.token:
        # The link was sent to this address only, so whoever has it reads that mailbox.
        user.is_verified = True

    await audit.record_audit_event(
        db, actor_user_id=invitation.invited_by_user_id, employer_id=invitation.employer_id,
        action=audit.SALARY_PROFILE_CREATED, entity_type="salary_profile", entity_id=salary.id,
        metadata=audit.salary_created(salary),
    )
    await audit.record_audit_event(
        db, actor_user_id=user.id, employer_id=invitation.employer_id, action=audit.EMPLOYMENT_ACCEPTED,
        entity_type="employment", entity_id=employment.id, metadata={"invitation_id": invitation.id},
    )
    await notify.invitation_accepted(db, employment, user)
    await db.commit()
    return employment, await db.get(Employer, invitation.employer_id)


async def decline(db: AsyncSession, data: InvitationAnswer, user: Optional[User]) -> None:
    """The link alone is enough: nobody should need an account to say no."""
    invitation = await _open(db, data, user)
    invitation.status = INVITATION_DECLINED
    invitation.answered_at = datetime.utcnow()
    await audit.record_audit_event(
        db, employer_id=invitation.employer_id, action=audit.INVITATION_DECLINED,
        entity_type="invitation", entity_id=invitation.id,
    )
    await db.commit()
