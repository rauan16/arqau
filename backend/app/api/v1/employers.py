from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from datetime import datetime

from app.database import get_db
from app.config import get_settings
from app.models import (
    EMPLOYMENT_ACTIVE,
    EMPLOYMENT_DECLINED,
    EMPLOYMENT_INVITED,
    Employee,
    Employer,
    EmployerAdmin,
    Employment,
    EwaPolicy,
    SalaryProfile,
    User,
)
from app.schemas.employer import EmployerCreate, EmployerRead
from app.schemas.employee import (
    EmployeeOnboardingCreate,
    EmployeeOnboardingResponse,
    EmployeeRead,
    EmployerEmployeeRead,
)
from app.schemas.ewa import EwaPolicyCreate, EwaPolicyUpdate, EwaPolicyRead
from app.services.audit_service import (
    EMPLOYER_CREATED,
    EMPLOYEE_CREATED,
    EMPLOYMENT_CREATED,
    SALARY_PROFILE_CREATED,
    EWA_POLICY_CREATED,
    EWA_POLICY_UPDATED,
    record_audit_event,
)
from app.services.employer_service import create_employer as create_employer_service
from app.services.user_service import find_user_by_email
from app.api.v1.auth import get_current_user
from app.core.authorization import (
    assert_employer_access,
    is_super_admin,
    get_employer_scope,
    is_finance_manager,
)

router = APIRouter(prefix="/employers", tags=["employer"])


@router.post("/", response_model=EmployerRead)
async def create_employer(
    data: EmployerCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        employer = await create_employer_service(db, data)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    # Creator becomes an employer_admin for the new employer.
    db.add(EmployerAdmin(user_id=current_user.id, employer_id=employer.id))
    await record_audit_event(
        db,
        actor_user_id=current_user.id,
        employer_id=employer.id,
        action=EMPLOYER_CREATED,
        entity_type="employer",
        entity_id=employer.id,
        metadata={"legal_name": employer.legal_name},
    )
    await db.commit()
    await db.refresh(employer)
    return employer


@router.get("/mine", response_model=EmployerRead)
async def get_my_employer(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Return the employer linked to the authenticated employer administrator."""
    result = await db.execute(
        select(Employer)
        .join(EmployerAdmin, EmployerAdmin.employer_id == Employer.id)
        .where(EmployerAdmin.user_id == current_user.id)
        .order_by(Employer.created_at.asc())
        .limit(1)
    )
    employer = result.scalar_one_or_none()
    if not employer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No employer account is linked to this user")
    return employer


@router.get("/{employer_id}/employees", response_model=list[EmployerEmployeeRead])
async def list_employer_employees(
    employer_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List only employees connected to the authenticated employer's scope."""
    await assert_employer_access(current_user, db, employer_id)
    result = await db.execute(
        select(Employee, Employment, SalaryProfile, User.name, User.email)
        .join(Employment, Employment.employee_id == Employee.id)
        .join(User, User.id == Employee.user_id)
        .outerjoin(SalaryProfile, SalaryProfile.employment_id == Employment.id)
        .where(
            Employment.employer_id == employer_id,
            Employment.status != EMPLOYMENT_DECLINED,
        )
        .order_by(Employment.created_at.desc())
    )
    rows = []
    for employee, employment, salary, name, email in result.all():
        base = EmployeeRead.model_validate(employee).model_dump()
        base["display_name"] = employee.display_name or name or email
        rows.append(
            EmployerEmployeeRead(
                **base,
                employment_id=employment.id,
                employment_status=employment.status,
                start_date=employment.start_date,
                salary_profile_id=salary.id if salary else None,
                monthly_salary_amount_minor=salary.monthly_salary_amount_minor if salary else None,
                currency=salary.currency if salary else None,
            )
        )
    return rows


@router.post(
    "/{employer_id}/employees/onboard",
    response_model=EmployeeOnboardingResponse,
    status_code=status.HTTP_201_CREATED,
)
async def onboard_employer_employee(
    employer_id: str,
    data: EmployeeOnboardingCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Atomically link an existing ARQAU account and create its employment/pay profile.

    A partial employee setup is never committed: employee, employment, salary,
    and their audit events share one database transaction.
    """
    await assert_employer_access(current_user, db, employer_id)
    if is_finance_manager(current_user) and not is_super_admin(current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Finance manager cannot onboard employees",
        )

    target_user = await find_user_by_email(db, str(data.email))
    if not target_user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No ARQAU account found for this email",
        )

    # A person has one employee profile, but it may hold unanswered offers from
    # other employers. Only real employment, or an open offer from this employer,
    # blocks a new one.
    result = await db.execute(
        select(Employee).where(Employee.user_id == target_user.id).with_for_update()
    )
    employee = result.scalar_one_or_none()
    if employee:
        result = await db.execute(
            select(Employment.employer_id, Employment.status).where(
                Employment.employee_id == employee.id,
                Employment.status != EMPLOYMENT_DECLINED,
            )
        )
        for linked_employer_id, linked_status in result.all():
            if linked_employer_id == employer_id or linked_status != EMPLOYMENT_INVITED:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="This ARQAU account is already linked to an employer",
                )

    start_date = data.start_date or datetime.utcnow()
    eligible_from = data.eligible_from or start_date
    effective_from = data.effective_from or start_date
    if employee is None:
        employee = Employee(
            user_id=target_user.id,
            external_employee_id=data.external_employee_id,
            display_name=data.display_name or target_user.name,
            status="active",
        )
    needs_consent = (
        get_settings().require_employment_consent and target_user.id != current_user.id
    )
    employment = Employment(
        employee=employee,
        employer_id=employer_id,
        employment_type="full_time",
        status=EMPLOYMENT_INVITED if needs_consent else EMPLOYMENT_ACTIVE,
        start_date=start_date,
        eligible_from=eligible_from,
    )
    salary_profile = SalaryProfile(
        employment=employment,
        currency=data.currency.upper(),
        monthly_salary_amount_minor=data.monthly_salary_amount_minor,
        pay_schedule=data.pay_schedule,
        payday_day=data.payday_day,
        effective_from=effective_from,
        status="active",
        source="manual",
    )

    try:
        db.add(employee)
        await db.flush()
        db.add(employment)
        await db.flush()
        db.add(salary_profile)
        await db.flush()

        await record_audit_event(
            db,
            actor_user_id=current_user.id,
            employer_id=employer_id,
            action=EMPLOYEE_CREATED,
            entity_type="employee",
            entity_id=employee.id,
            metadata={"user_id": employee.user_id, "source": "employer_onboarding"},
        )
        await record_audit_event(
            db,
            actor_user_id=current_user.id,
            employer_id=employer_id,
            action=EMPLOYMENT_CREATED,
            entity_type="employment",
            entity_id=employment.id,
            metadata={"employee_id": employee.id},
        )
        await record_audit_event(
            db,
            actor_user_id=current_user.id,
            employer_id=employer_id,
            action=SALARY_PROFILE_CREATED,
            entity_type="salary_profile",
            entity_id=salary_profile.id,
            metadata={
                "employment_id": employment.id,
                "monthly_salary_amount_minor": salary_profile.monthly_salary_amount_minor,
            },
        )
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Employee setup conflicts with an existing record. No changes were saved.",
        ) from exc
    except Exception:
        await db.rollback()
        raise

    await db.refresh(employee)
    await db.refresh(employment)
    await db.refresh(salary_profile)
    return {
        "employee": employee,
        "employment": employment,
        "salary_profile": salary_profile,
    }


@router.get("/{employer_id}", response_model=EmployerRead)
async def get_employer(
    employer_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await assert_employer_access(current_user, db, employer_id)


@router.get("/{employer_id}/ewa/policy", response_model=EwaPolicyRead)
async def get_ewa_policy(
    employer_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await assert_employer_access(current_user, db, employer_id)
    result = await db.execute(select(EwaPolicy).where(EwaPolicy.employer_id == employer_id))
    policy = result.scalar_one_or_none()
    if not policy:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="EWA policy not found")
    return policy


@router.put("/{employer_id}/ewa/policy", response_model=EwaPolicyRead)
async def upsert_ewa_policy(
    employer_id: str,
    data: EwaPolicyCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    employer = await assert_employer_access(current_user, db, employer_id)

    # Only employer_admin and super_admin can mutate; finance_manager is read-only
    from app.core.authorization import is_employer_admin, is_finance_manager
    if is_finance_manager(current_user) and not is_super_admin(current_user):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Finance manager cannot mutate EWA policy")

    result = await db.execute(select(EwaPolicy).where(EwaPolicy.employer_id == employer_id))
    policy = result.scalar_one_or_none()

    if policy:
        # Update
        before = {
            "enabled": policy.enabled,
            "max_access_percentage": policy.max_access_percentage,
            "max_withdrawals_per_period": policy.max_withdrawals_per_period,
            "minimum_tenure_days": policy.minimum_tenure_days,
            "minimum_remaining_salary_minor": policy.minimum_remaining_salary_minor,
            "minimum_withdrawal_minor": policy.minimum_withdrawal_minor,
            "maximum_withdrawal_minor": policy.maximum_withdrawal_minor,
        }
        policy.enabled = data.enabled
        policy.max_access_percentage = data.max_access_percentage
        policy.max_withdrawals_per_period = data.max_withdrawals_per_period
        policy.minimum_tenure_days = data.minimum_tenure_days
        policy.minimum_remaining_salary_minor = data.minimum_remaining_salary_minor
        policy.minimum_withdrawal_minor = data.minimum_withdrawal_minor
        policy.maximum_withdrawal_minor = data.maximum_withdrawal_minor
        await record_audit_event(
            db,
            actor_user_id=current_user.id,
            employer_id=employer_id,
            action=EWA_POLICY_UPDATED,
            entity_type="ewa_policy",
            entity_id=policy.id,
            before_data=before,
            after_data=data.model_dump(),
        )
    else:
        # Create
        policy = EwaPolicy(
            employer_id=employer_id,
            enabled=data.enabled,
            max_access_percentage=data.max_access_percentage,
            max_withdrawals_per_period=data.max_withdrawals_per_period,
            minimum_tenure_days=data.minimum_tenure_days,
            minimum_remaining_salary_minor=data.minimum_remaining_salary_minor,
            minimum_withdrawal_minor=data.minimum_withdrawal_minor,
            maximum_withdrawal_minor=data.maximum_withdrawal_minor,
        )
        db.add(policy)
        await db.flush()
        await record_audit_event(
            db,
            actor_user_id=current_user.id,
            employer_id=employer_id,
            action=EWA_POLICY_CREATED,
            entity_type="ewa_policy",
            entity_id=policy.id,
            after_data=data.model_dump(),
        )

    await db.commit()
    await db.refresh(policy)
    return policy