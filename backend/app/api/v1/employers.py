from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import and_, or_, select
from sqlalchemy.exc import IntegrityError
from datetime import datetime

from app.database import get_db
from app.config import get_settings
from app.models import (
    CLOSED_OFFERS,
    COMPANY_OWNER,
    EMPLOYMENT_ACTIVE,
    EMPLOYMENT_INVITED,
    NOT_EMPLOYED,
    Department,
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
from app.schemas.ewa import EwaPolicyCreate, EwaPolicyRead
from app.services.audit_service import (
    EMPLOYER_CREATED,
    EMPLOYEE_CREATED,
    EMPLOYMENT_CREATED,
    SALARY_PROFILE_CREATED,
    EWA_POLICY_CREATED,
    EWA_POLICY_UPDATED,
    record_audit_event,
)
from app.services.company_service import assert_not_own_salary, employee_name, get_department
from app.services.employer_service import create_employer as create_employer_service
from app.services.user_service import find_user_by_email
from app.api.v1.auth import get_current_user
from app.core.authorization import (
    COMPANY_EDIT,
    COMPANY_VIEW,
    EMPLOYEES_MANAGE,
    EMPLOYEES_VIEW,
    MEMBERS_MANAGE,
    SALARY_VIEW,
    assert_company_permission,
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
    # The only way to become an owner without being made one by an owner.
    db.add(EmployerAdmin(user_id=current_user.id, employer_id=employer.id, role=COMPANY_OWNER))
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


def _as_seen_by_company(employee: Employee, employment: Employment, name, email) -> EmployeeRead:
    """The person with this company's own name and number for them."""
    return EmployeeRead.model_validate(employee).model_copy(update={
        "display_name": employee_name(employment, name, email),
        "external_employee_id": employment.external_employee_id,
    })


@router.get("/{employer_id}/employees", response_model=list[EmployerEmployeeRead])
async def list_employer_employees(
    employer_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """People in the caller's part of the company. Salaries only with that right."""
    access = await assert_company_permission(current_user, db, employer_id, EMPLOYEES_VIEW)
    query = (
        select(Employee, Employment, SalaryProfile, User.name, User.email, Department.name, EmployerAdmin.role)
        .join(Employment, Employment.employee_id == Employee.id)
        .join(User, User.id == Employee.user_id)
        .outerjoin(SalaryProfile, SalaryProfile.employment_id == Employment.id)
        .outerjoin(Department, Department.id == Employment.department_id)
        .outerjoin(
            EmployerAdmin,
            (EmployerAdmin.user_id == User.id) & (EmployerAdmin.employer_id == employer_id),
        )
        .where(
            Employment.employer_id == employer_id,
            Employment.status.not_in(CLOSED_OFFERS),
        )
        .order_by(Employment.created_at.desc())
    )
    if access.department_id:
        query = query.where(Employment.department_id == access.department_id)
    rows = []
    for employee, employment, salary, name, email, department, role in (await db.execute(query)).all():
        if not access.can(SALARY_VIEW):
            salary = None
        base = _as_seen_by_company(employee, employment, name, email).model_dump()
        rows.append(
            EmployerEmployeeRead(
                **base,
                employment_id=employment.id,
                employment_status=employment.status,
                start_date=employment.start_date,
                end_date=employment.end_date,
                department_id=employment.department_id,
                department_name=department,
                company_role=role if access.can(MEMBERS_MANAGE) else None,
                is_you=employee.user_id == current_user.id,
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
    await assert_company_permission(current_user, db, employer_id, EMPLOYEES_MANAGE)
    if data.department_id:
        await get_department(db, employer_id, data.department_id, lock=True)

    target_user = await find_user_by_email(db, str(data.email))
    if not target_user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No ARQAU account found for this email",
        )

    await assert_not_own_salary(db, current_user, employer_id, target_user.id, first=True)

    # A person has one employee profile, but it may hold unanswered offers from
    # other employers. Only real employment, or an open offer from this employer,
    # blocks a new one.
    result = await db.execute(
        select(Employee).where(Employee.user_id == target_user.id).with_for_update()
    )
    employee = result.scalar_one_or_none()
    if employee:
        result = await db.execute(
            select(Employment.id).where(
                Employment.employee_id == employee.id,
                or_(
                    Employment.status.not_in(NOT_EMPLOYED),
                    and_(Employment.employer_id == employer_id, Employment.status == EMPLOYMENT_INVITED),
                ),
            )
        )
        if result.first():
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
        department_id=data.department_id,
        display_name=" ".join((data.display_name or "").split()) or None,
        external_employee_id=(data.external_employee_id or "").strip() or None,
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
    await db.refresh(target_user)
    return {
        "employee": _as_seen_by_company(employee, employment, target_user.name, target_user.email),
        "employment": employment,
        "salary_profile": salary_profile,
    }


@router.get("/{employer_id}", response_model=EmployerRead)
async def get_employer(
    employer_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return (await assert_company_permission(current_user, db, employer_id, COMPANY_VIEW)).employer


@router.get("/{employer_id}/ewa/policy", response_model=EwaPolicyRead)
async def get_ewa_policy(
    employer_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await assert_company_permission(current_user, db, employer_id, COMPANY_VIEW)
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
    await assert_company_permission(current_user, db, employer_id, COMPANY_EDIT)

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
