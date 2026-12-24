from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.database import get_db
from app.config import get_settings
from app.models import (
    EMPLOYMENT_ACTIVE,
    EMPLOYMENT_DECLINED,
    EMPLOYMENT_INVITED,
    Employee,
    Employer,
    Employment,
    SalaryProfile,
    User,
)
from app.schemas.employment import EmploymentCreate, EmploymentInvitationRead, EmploymentRead
from app.services.audit_service import (
    EMPLOYMENT_ACCEPTED,
    EMPLOYMENT_CREATED,
    EMPLOYMENT_DECLINED_EVENT,
    record_audit_event,
)
from app.services.employment_service import create_employment as create_employment_service
from app.api.v1.auth import get_current_user
from app.core.authorization import (
    assert_employer_write_access,
    assert_employment_access,
    is_super_admin,
    get_employer_scope,
    _user_has_scope,
)

router = APIRouter(prefix="/employments", tags=["employment"])


@router.post("/", response_model=EmploymentRead)
async def create_employment(
    data: EmploymentCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    # Only scoped employer admins or super admins may create employments.
    if not (is_super_admin(current_user) or await _user_has_scope(current_user, db)):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient permissions")
    scope = await get_employer_scope(current_user, db)
    if not is_super_admin(current_user) and data.employer_id not in scope:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Employer not found")
    await assert_employer_write_access(current_user, db, data.employer_id)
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
                # Unanswered or refused offers are not employment.
                Employment.status.not_in((EMPLOYMENT_INVITED, EMPLOYMENT_DECLINED)),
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
            and get_settings().require_employment_consent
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
    employment = await db.get(Employment, employment_id)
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