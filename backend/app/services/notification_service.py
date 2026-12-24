"""Which events are reported by email, to whom, and what the email is made of.

The functions called by the endpoints only save rows, inside the endpoint's own
transaction. `compose` runs later in the worker and checks that the email is
still true: an answered request or a withdrawn invitation is not announced.
"""

from __future__ import annotations

from datetime import datetime
from typing import Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.core.authorization import REQUESTS_DECIDE, get_company_access
from app.models import (
    COMPANY_OWNER,
    EMPLOYMENT_ACTIVE,
    INVITATION_PENDING,
    Department,
    EmailOutbox,
    Employee,
    Employer,
    EmployerAdmin,
    Employment,
    Invitation,
    User,
    WageAccessRequest,
)
from app.services import email_templates as templates
from app.services.company_service import employee_name
from app.services.email_service import Message, enqueue

INVITATION = "invitation"
INVITATION_ACCEPTED = "invitation_accepted"
REQUEST_NEW = "request_new"
REQUEST_APPROVED = "request_approved"
REQUEST_REJECTED = "request_rejected"
REQUEST_PAID = "request_paid"
EMPLOYMENT_ENDED = "employment_ended"
PAY_TERMS_CHANGED = "pay_terms_changed"
DETAILS_CHANGED = "details_changed"


# -- events ------------------------------------------------------------------------


async def invitation_created(db: AsyncSession, invitation: Invitation) -> None:
    await enqueue(
        db, kind=INVITATION, key=f"{INVITATION}:{invitation.id}", data={"invitation_id": invitation.id},
        email=invitation.email, language=invitation.language,
    )


async def invitation_accepted(db: AsyncSession, employment: Employment, person: User) -> None:
    """The company's owners learn that someone joined."""
    owners = await db.execute(
        select(User).join(EmployerAdmin, EmployerAdmin.user_id == User.id).where(
            EmployerAdmin.employer_id == employment.employer_id, EmployerAdmin.role == COMPANY_OWNER,
            User.id != person.id, User.is_active.is_not(False), User.email_company_updates,
        )
    )
    for owner in owners.scalars().all():
        await enqueue(
            db, kind=INVITATION_ACCEPTED, key=f"{INVITATION_ACCEPTED}:{employment.id}:{owner.id}", to=owner,
            data={"employer_id": employment.employer_id, "employment_id": employment.id},
        )


async def request_created(db: AsyncSession, request: WageAccessRequest) -> None:
    """Only the people who may decide this very request: right, department, not their own."""
    members = await db.execute(
        select(User).join(EmployerAdmin, EmployerAdmin.user_id == User.id).where(
            EmployerAdmin.employer_id == request.employer_id, User.id != request.user_id,
            User.is_active.is_not(False), User.email_new_requests,
        )
    )
    for member in members.scalars().all():
        if await _may_decide(db, member, request):
            await enqueue(
                db, kind=REQUEST_NEW, key=f"{REQUEST_NEW}:{request.id}:{member.id}", to=member,
                data={"employer_id": request.employer_id, "request_id": request.id},
            )


async def _may_decide(db: AsyncSession, member: User, request: WageAccessRequest) -> bool:
    access = await get_company_access(member, db, request.employer_id)
    return access is not None and access.can(REQUESTS_DECIDE) and access.covers(request)


async def request_decided(db: AsyncSession, request: WageAccessRequest) -> None:
    """Approved, rejected or marked as paid: the person who asked is told."""
    kind = {"approved": REQUEST_APPROVED, "rejected": REQUEST_REJECTED, "paid": REQUEST_PAID}[request.status]
    person = await db.get(User, request.user_id)
    if person.is_active is not False:
        await enqueue(
            db, kind=kind, key=f"{kind}:{request.id}", to=person,
            data={"employer_id": request.employer_id, "request_id": request.id},
        )


async def employment_changed(
    db: AsyncSession, employment: Employment, *, kind: str, change_id: str, actor: User, **details
) -> None:
    """Tell someone what their company changed. `change_id` is the log entry of the change."""
    employee = await db.get(Employee, employment.employee_id)
    person = await db.get(User, employee.user_id)
    if (
        person.id == actor.id or person.is_active is False
        or (kind == DETAILS_CHANGED and not person.email_company_updates)
        # Before someone accepts, there is no employment to change.
        or (kind != EMPLOYMENT_ENDED and employment.status != EMPLOYMENT_ACTIVE)
    ):
        return
    await enqueue(
        db, kind=kind, key=f"{kind}:{change_id}", to=person, data={"employer_id": employment.employer_id, **details}
    )


# -- content -------------------------------------------------------------------------


def invitation_url(token: str, language: str) -> str:
    # After "#": browsers never send this part to a server, so it stays out of logs.
    return f"{get_settings().app_public_url}/invite?lang={language}#{token}"


async def compose(db: AsyncSession, row: EmailOutbox, *, processed: bool = False) -> Optional[Message]:
    """The finished email, or None when there is nothing left to say.

    `processed`: only to look at an email that has already left, whatever happened since.
    """
    from app.services.invitation_service import invitation_token, token_hash

    site, language, data = get_settings().app_public_url, row.language, row.data
    if row.recipient_user_id:
        recipient = await db.get(User, row.recipient_user_id)
        if recipient.is_active is False and not processed:
            return None

    if row.kind == INVITATION:
        invitation = await db.get(Invitation, data["invitation_id"])
        open_now = invitation.status == INVITATION_PENDING and invitation.expires_at > datetime.utcnow()
        if not open_now and not processed:
            return None
        employer = await db.get(Employer, invitation.employer_id)
        inviter = await db.get(User, invitation.invited_by_user_id)
        token = invitation_token(invitation.id)
        if token_hash(token) != invitation.token_hash:
            raise RuntimeError("SECRET_KEY changed after the invitation was created")
        email = templates.invitation(
            language, company=_company(employer), inviter=templates.clean(inviter.name) or inviter.email,
            email=invitation.email, expires_at=invitation.expires_at, url=invitation_url(token, language),
        )
        return templates.render(email, to=row.recipient, language=language, site=site)

    company = _company(await db.get(Employer, data["employer_id"]))
    history = f"{site}/dashboard/history"
    if row.kind == INVITATION_ACCEPTED:
        employment = await db.get(Employment, data["employment_id"])
        person = await db.get(User, (await db.get(Employee, employment.employee_id)).user_id)
        email = templates.invitation_accepted(
            language, company=company, person=templates.clean(employee_name(employment, person.name, person.email)),
            url=f"{site}/business/employees",
        )
    elif row.kind == REQUEST_NEW:
        request = await db.get(WageAccessRequest, data["request_id"])
        # Decided already, or this person lost the right to decide meanwhile.
        if not processed and (request.status != "pending" or not await _may_decide(db, recipient, request)):
            return None
        department = await db.get(Department, request.department_id) if request.department_id else None
        email = templates.request_new(
            language, company=company, department=templates.clean(department.name) if department else "",
            url=f"{site}/business/requests",
        )
    elif row.kind == REQUEST_APPROVED:
        request = await db.get(WageAccessRequest, data["request_id"])
        if request.status != "approved" and not processed:  # paid meanwhile, which has its own email
            return None
        email = templates.request_approved(language, company=company, url=history)
    elif row.kind == REQUEST_REJECTED:
        request = await db.get(WageAccessRequest, data["request_id"])
        email = templates.request_rejected(
            language, company=company, explanation=templates.clean(request.rejection_reason, 300), url=history
        )
    elif row.kind == REQUEST_PAID:
        email = templates.request_paid(language, company=company, url=history)
    elif row.kind == EMPLOYMENT_ENDED:
        email = templates.employment_ended(language, company=company, last_day=data["last_day"], url=history)
    elif row.kind == PAY_TERMS_CHANGED:
        email = templates.pay_terms_changed(language, company=company, url=f"{site}/dashboard/get-money")
    else:
        email = templates.details_changed(language, company=company, fields=data["fields"], url=f"{site}/dashboard")
    return templates.render(email, to=row.recipient, language=language, site=site)


def _company(employer: Employer) -> str:
    return templates.clean(employer.display_name or employer.legal_name) or "—"
