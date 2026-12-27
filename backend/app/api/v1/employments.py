from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import func, select

from app.database import get_db
from app.models import (
    Department,
    CLOSED_OFFERS,
    COMPANY_OWNER,
    EMPLOYMENT_ACTIVE,
    EMPLOYMENT_DECLINED,
    EMPLOYMENT_ENDED,
    EMPLOYMENT_INVITED,
    EMPLOYMENT_WITHDRAWN,
    NOT_EMPLOYED,
    Employee,
    Employer,
    EmployerAdmin,
    Employment,
    SalaryProfile,
    User,
    WageAccessRequest,
)
from app.schemas.company import EmploymentEdit, EmploymentEnd, EmploymentEndRead
from app.schemas.employment import EmploymentCreate, EmploymentInvitationRead, EmploymentRead
from app.services.audit_service import (
    EMPLOYMENT_ACCEPTED,
    EMPLOYMENT_CREATED,
    EMPLOYER_ADMIN_REMOVED,
    EMPLOYMENT_DECLINED_EVENT,
    EMPLOYMENT_ENDED_EVENT,
    EMPLOYMENT_UPDATED,
    INVITATION_WITHDRAWN,
    WITHDRAWAL_CANCELLED,
    record_audit_event,
)
from app.services import notification_service as notify
from app.services.company_service import get_department, is_last_owner
from app.services.employment_service import create_employment as create_employment_service
from app.api.v1.auth import get_current_user, get_real_user
from app.core.authorization import (
    EMPLOYEES_EDIT,
    EMPLOYEES_MANAGE,
    assert_any_company_permission,
    assert_company_permission,
    assert_employment_access,
    assert_employment_permission,
    forbidden,
    is_super_admin,
    lock_company,
)
from app.core.clock import local_today

router = APIRouter(prefix="/employments", tags=["employment"])


@router.post("/", response_model=EmploymentRead)
async def create_employment(
    data: EmploymentCreate,
    current_user: User = Depends(get_real_user),
    db: AsyncSession = Depends(get_db),
):
    if not is_super_admin(current_user):  # for them an unknown company is a 400 below
        await assert_any_company_permission(current_user, db, EMPLOYEES_MANAGE)
        await assert_company_permission(current_user, db, data.employer_id, EMPLOYEES_MANAGE)
    if not is_super_admin(current_user):
        # Lock the person so two employers cannot link them at the same moment.
        await db.execute(
            select(Employee.id).where(Employee.id == data.employee_id).with_for_update()
        )
        linked_elsewhere = await db.execute(
            select(Employment.id)
            .where(
                Employment.employee_id == data.employee_id,
                Employment.employer_id != data.employer_id,
                # Unanswered or refused offers and past jobs are not employment.
                Employment.status.not_in(NOT_EMPLOYED),
            )
            .limit(1)
        )
        if linked_elsewhere.scalar_one_or_none():
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This person is already linked to another employer",
            )
        employee = await db.get(Employee, data.employee_id)
        if (
            employee
            and employee.user_id != current_user.id
            and data.status == EMPLOYMENT_ACTIVE
        ):
            data = data.model_copy(update={"status": EMPLOYMENT_INVITED})
    try:
        employment = await create_employment_service(db, data)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    await record_audit_event(
        db,
        actor_user_id=current_user.id,
        employer_id=employment.employer_id,
        action=EMPLOYMENT_CREATED,
        entity_type="employment",
        entity_id=employment.id,
        metadata={"employee_id": employment.employee_id},
    )
    await db.commit()
    await db.refresh(employment)
    return employment


@router.get("/invitations", response_model=list[EmploymentInvitationRead])
async def list_my_invitations(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Offers waiting for the signed-in user's answer."""
    result = await db.execute(
        select(Employment, Employer, SalaryProfile)
        .join(Employee, Employee.id == Employment.employee_id)
        .join(Employer, Employer.id == Employment.employer_id)
        .outerjoin(SalaryProfile, SalaryProfile.employment_id == Employment.id)
        .where(Employee.user_id == current_user.id, Employment.status == EMPLOYMENT_INVITED)
        .order_by(Employment.created_at.desc())
    )
    return [
        EmploymentInvitationRead(
            employment_id=employment.id,
            employer_name=employer.display_name or employer.legal_name,
            monthly_salary_amount_minor=salary.monthly_salary_amount_minor if salary else None,
            pay_type=salary.pay_type if salary else None,
            hourly_rate_minor=salary.hourly_rate_minor if salary else None,
            currency=salary.currency if salary else None,
            start_date=employment.start_date,
        )
        for employment, employer, salary in result.all()
    ]


async def _answer_invitation(
    db: AsyncSession, user: User, employment_id: str, accept: bool
) -> Employment:
    # Lock the person, so accepting two offers at once cannot activate both.
    result = await db.execute(
        select(Employee).where(Employee.user_id == user.id).with_for_update()
    )
    employee = result.scalar_one_or_none()
    # Locked too: the company may be withdrawing the offer right now.
    employment = await db.get(Employment, employment_id, with_for_update=True, populate_existing=True)
    if not employee or not employment or employment.employee_id != employee.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invitation not found")
    if employment.status != EMPLOYMENT_INVITED:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="This invitation was already answered"
        )
    if accept:
        active = await db.execute(
            select(Employment.id)
            .where(Employment.employee_id == employee.id, Employment.status == EMPLOYMENT_ACTIVE)
            .limit(1)
        )
        if active.scalar_one_or_none():
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="You are already linked to another employer",
            )
    employment.status = EMPLOYMENT_ACTIVE if accept else EMPLOYMENT_DECLINED
    await record_audit_event(
        db,
        actor_user_id=user.id,
        employer_id=employment.employer_id,
        action=EMPLOYMENT_ACCEPTED if accept else EMPLOYMENT_DECLINED_EVENT,
        entity_type="employment",
        entity_id=employment.id,
    )
    if accept:
        await notify.invitation_accepted(db, employment, user)
    await db.commit()
    await db.refresh(employment)
    return employment


@router.post("/{employment_id}/accept", response_model=EmploymentRead)
async def accept_invitation(
    employment_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await _answer_invitation(db, current_user, employment_id, accept=True)


@router.post("/{employment_id}/decline", response_model=EmploymentRead)
async def decline_invitation(
    employment_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await _answer_invitation(db, current_user, employment_id, accept=False)


@router.get("/{employment_id}", response_model=EmploymentRead)
async def get_employment(
    employment_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await assert_employment_access(current_user, db, employment_id)


@router.patch("/{employment_id}", response_model=EmploymentRead)
async def edit_employment(
    employment_id: str,
    data: EmploymentEdit,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Correct the company's name and number for someone, or move them to a department."""
    employment, access = await assert_employment_permission(current_user, db, employment_id, EMPLOYEES_EDIT)
    changes = data.model_dump(exclude_unset=True)
    department = None
    if "department_id" in changes:
        # Moving people changes who can see them.
        if not access.can(EMPLOYEES_MANAGE):
            raise forbidden()
        if changes["department_id"]:
            department = await get_department(db, employment.employer_id, changes["department_id"], lock=True)
    employment, access = await assert_employment_permission(
        current_user, db, employment_id, EMPLOYEES_EDIT, lock=True
    )
    if employment.status == EMPLOYMENT_ENDED or employment.status in CLOSED_OFFERS:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This employment has ended")
    changes = {field: value for field, value in changes.items() if getattr(employment, field) != value}
    if changes:
        before = {field: getattr(employment, field) for field in changes}
        for field, value in changes.items():
            setattr(employment, field, value)
        entry = await record_audit_event(
            db, actor_user_id=current_user.id, employer_id=employment.employer_id, action=EMPLOYMENT_UPDATED,
            entity_type="employment", entity_id=employment.id,
            metadata={"fields": sorted(changes), "department": department.name if department else None},
            before_data=before, after_data=changes,
        )
        await notify.employment_changed(
            db, employment, kind=notify.DETAILS_CHANGED, change_id=entry.id, actor=current_user, fields=sorted(changes)
        )
        await db.commit()
        await db.refresh(employment)
    return employment


@router.post("/{employment_id}/withdraw", response_model=EmploymentRead)
async def withdraw_invitation(
    employment_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Take back an invitation nobody has answered yet."""
    employment, _ = await assert_employment_permission(
        current_user, db, employment_id, EMPLOYEES_MANAGE, lock=True
    )
    if employment.status != EMPLOYMENT_INVITED:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This invitation was already answered")
    employment.status = EMPLOYMENT_WITHDRAWN
    await record_audit_event(
        db, actor_user_id=current_user.id, employer_id=employment.employer_id, action=INVITATION_WITHDRAWN,
        entity_type="employment", entity_id=employment.id,
    )
    await db.commit()
    await db.refresh(employment)
    return employment


@router.post("/{employment_id}/end", response_model=EmploymentEndRead)
async def end_employment(
    employment_id: str,
    data: EmploymentEnd,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """End someone's employment now. Nothing is deleted.

    Their company access goes with it and open requests are cancelled. Approved
    requests stay: the company still owes that money and can mark it as paid.
    """
    employment, _ = await assert_employment_permission(current_user, db, employment_id, EMPLOYEES_MANAGE)
    employer_id = employment.employer_id
    await lock_company(db, employer_id)
    employment, _ = await assert_employment_permission(
        current_user, db, employment_id, EMPLOYEES_MANAGE, lock=True
    )
    if employment.status == EMPLOYMENT_INVITED:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Withdraw the invitation instead")
    if employment.status in NOT_EMPLOYED:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This employment has ended")
    today = local_today()
    last_day = data.last_day or today
    if last_day > today:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="The last working day cannot be in the future"
        )
    if employment.start_date and last_day < employment.start_date.date():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="The last working day cannot be before the first"
        )

    employee = await db.get(Employee, employment.employee_id)
    membership = (await db.execute(select(EmployerAdmin).where(
        EmployerAdmin.user_id == employee.user_id, EmployerAdmin.employer_id == employer_id
    ))).scalar_one_or_none()
    access_removed = membership is not None and not (
        membership.role == COMPANY_OWNER and data.keep_owner_access
    )
    if access_removed:
        if await is_last_owner(db, membership):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT, detail="A company needs at least one owner"
            )
        department = await db.get(Department, membership.department_id) if membership.department_id else None
        await record_audit_event(
            db, actor_user_id=current_user.id, employer_id=employer_id, action=EMPLOYER_ADMIN_REMOVED,
            entity_type="employer_admin", entity_id=membership.id,
            metadata={
                "user_id": employee.user_id, "role": membership.role, "reason": "employment_ended",
                "department": department.name if department else None,
            },
        )
        await db.delete(membership)

    open_requests = (await db.execute(
        select(WageAccessRequest)
        .where(WageAccessRequest.employment_id == employment.id, WageAccessRequest.status == "pending")
        .with_for_update()
        .execution_options(populate_existing=True)
    )).scalars().all()
    now = datetime.utcnow()
    for request in open_requests:
        request.status = "cancelled"
        request.cancelled_at = now
        request.cancelled_by_user_id = current_user.id
        await record_audit_event(
            db, actor_user_id=current_user.id, employer_id=employer_id, action=WITHDRAWAL_CANCELLED,
            entity_type="wage_access_request", entity_id=request.id,
            before_data={"status": "pending"}, after_data={"status": "cancelled"},
            metadata={"amount_minor": request.amount_minor, "reason": "employment_ended"},
        )
    unpaid, owed = (await db.execute(
        select(func.count(), func.coalesce(func.sum(WageAccessRequest.amount_minor), 0)).where(
            WageAccessRequest.employment_id == employment.id, WageAccessRequest.status == "approved"
        )
    )).one()

    employment.status = EMPLOYMENT_ENDED
    midnight = datetime(last_day.year, last_day.month, last_day.day)
    employment.end_date = max(midnight, employment.start_date) if employment.start_date else midnight
    entry = await record_audit_event(
        db, actor_user_id=current_user.id, employer_id=employer_id, action=EMPLOYMENT_ENDED_EVENT,
        entity_type="employment", entity_id=employment.id,
        metadata={
            "employee_id": employee.id, "last_day": last_day.isoformat(),
            "cancelled_requests": len(open_requests), "access_removed": access_removed,
        },
    )
    await notify.employment_changed(
        db, employment, kind=notify.EMPLOYMENT_ENDED, change_id=entry.id, actor=current_user,
        last_day=last_day.isoformat(),
    )
    await db.commit()
    return EmploymentEndRead(
        employment_id=employment_id, status=EMPLOYMENT_ENDED, last_day=last_day,
        cancelled_requests=len(open_requests), unpaid_requests=unpaid, unpaid_amount_minor=owed,
        access_removed=access_removed,
    )
