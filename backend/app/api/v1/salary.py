from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import CLOSED_OFFERS, EMPLOYMENT_ENDED, Employment, User
from app.schemas.salary import SalaryProfileCreate, SalaryProfileRead, SalaryProfileUpdate
from app.services.salary_service import (
    create_salary_profile as create_salary_profile_service,
    get_active_salary_profile_by_employment,
    get_salary_profile_by_id,
)
from app.api.v1.auth import get_current_user
from app.core.authorization import (
    SALARY_EDIT,
    assert_any_company_permission,
    assert_employment_permission,
    assert_salary_profile_access,
    forbidden,
    not_found,
)
from app.services.audit_service import (
    SALARY_PROFILE_CREATED,
    SALARY_PROFILE_UPDATED,
    record_audit_event,
)

router = APIRouter(prefix="/salary-profiles", tags=["salary"])


def _assert_not_closed(employment: Employment) -> None:
    """The salary of a former employee is a record, not a setting."""
    if employment.status == EMPLOYMENT_ENDED or employment.status in CLOSED_OFFERS:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This employment has ended")


@router.post("/", response_model=SalaryProfileRead)
async def create_salary_profile(
    data: SalaryProfileCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await assert_any_company_permission(current_user, db, SALARY_EDIT)
    employment, _ = await assert_employment_permission(
        current_user, db, data.employment_id, SALARY_EDIT, lock=True
    )
    _assert_not_closed(employment)
    try:
        profile = await create_salary_profile_service(db, data)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    await record_audit_event(
        db,
        actor_user_id=current_user.id,
        employer_id=employment.employer_id,
        action=SALARY_PROFILE_CREATED,
        entity_type="salary_profile",
        entity_id=profile.id,
        metadata={"employment_id": profile.employment_id, "monthly_salary_amount_minor": profile.monthly_salary_amount_minor},
    )
    await db.commit()
    await db.refresh(profile)
    return profile


@router.get("/{salary_profile_id}", response_model=SalaryProfileRead)
async def get_salary_profile(
    salary_profile_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await assert_salary_profile_access(current_user, db, salary_profile_id)


@router.put("/{salary_profile_id}", response_model=SalaryProfileRead)
async def update_salary_profile(
    salary_profile_id: str,
    data: SalaryProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    profile = await get_salary_profile_by_id(db, salary_profile_id)
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Salary profile not found")
    try:
        employment, _ = await assert_employment_permission(
            current_user, db, profile.employment_id, SALARY_EDIT, lock=True
        )
    except HTTPException as exc:
        # Hidden from outsiders (404), but the employee who can read it is told
        # that it is not theirs to change.
        if exc.status_code == status.HTTP_404_NOT_FOUND:
            await assert_salary_profile_access(current_user, db, salary_profile_id)
            raise forbidden("Only the employer can change a salary") from exc
        raise
    _assert_not_closed(employment)
    await db.refresh(profile)
    before = {
        "monthly_salary_amount_minor": profile.monthly_salary_amount_minor,
        "currency": profile.currency,
        "pay_schedule": profile.pay_schedule,
        "status": profile.status,
    }
    for field in data.model_fields:
        value = getattr(data, field)
        if value is not None:
            setattr(profile, field, value)
    after = {
        "monthly_salary_amount_minor": profile.monthly_salary_amount_minor,
        "currency": profile.currency,
        "pay_schedule": profile.pay_schedule,
        "status": profile.status,
    }
    await record_audit_event(
        db,
        actor_user_id=current_user.id,
        employer_id=employment.employer_id,
        action=SALARY_PROFILE_UPDATED,
        entity_type="salary_profile",
        entity_id=profile.id,
        metadata={"before": before, "after": after, "employment_id": profile.employment_id},
    )
    await db.commit()
    await db.refresh(profile)
    return profile


@router.get("/employment/{employment_id}", response_model=SalaryProfileRead)
async def get_active_salary_profile(
    employment_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    profile = await get_active_salary_profile_by_employment(db, employment_id)
    if not profile:
        raise not_found("Active salary profile")
    # Reuse the same authorization check on the resolved profile.
    await assert_salary_profile_access(current_user, db, profile.id)
    return profile
