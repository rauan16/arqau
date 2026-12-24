from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.database import get_db
from app.models import CLOSED_OFFERS, Employee, Employment, User
from app.schemas.employee import EmployeeCreate, EmployeeRead
from app.services.audit_service import EMPLOYEE_CREATED, record_audit_event
from app.services.employee_service import create_employee as create_employee_service
from app.services.user_service import find_user_by_email
from app.api.v1.auth import get_current_user
from app.core.authorization import (
    EMPLOYEES_MANAGE,
    EMPLOYEES_VIEW,
    assert_any_company_permission,
    is_super_admin,
    list_company_access,
    not_found,
)
from app.services.company_service import employee_name

router = APIRouter(prefix="/employees", tags=["employee"])


@router.post("/", response_model=EmployeeRead)
async def create_employee(
    data: EmployeeCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    target_user_id = data.user_id
    target_user = None

    if data.email:
        # Adding another employee by email is restricted to the caller's employer scope.
        await assert_any_company_permission(current_user, db, EMPLOYEES_MANAGE)
        target_user = await find_user_by_email(db, str(data.email))
        if not target_user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No ARQAU account found for this email")
        target_user_id = target_user.id
    elif target_user_id:
        # Preserve the established API contract: unknown user IDs return a
        # controlled 400 before the authorization check.
        target_user = await db.get(User, target_user_id)
        if not target_user:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="User not found")

    if not target_user_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="user_id or email is required")

    is_self_service = target_user_id == current_user.id
    if not is_self_service:
        await assert_any_company_permission(current_user, db, EMPLOYEES_MANAGE)

    normalized_data = EmployeeCreate(
        user_id=target_user_id,
        external_employee_id=data.external_employee_id,
        display_name=data.display_name,
        status=data.status,
    )
    try:
        employee = await create_employee_service(db, normalized_data)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    await record_audit_event(
        db,
        actor_user_id=current_user.id,
        action=EMPLOYEE_CREATED,
        entity_type="employee",
        entity_id=employee.id,
        metadata={"user_id": employee.user_id, "self_service": is_self_service},
    )
    await db.commit()
    await db.refresh(employee)
    return employee


@router.get("/{employee_id}", response_model=EmployeeRead)
async def get_employee(
    employee_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    employee = await db.get(Employee, employee_id)
    if not employee:
        raise not_found("Employee")
    if employee.user_id == current_user.id or is_super_admin(current_user):
        return employee
    # A company sees its own name and number for the person, not another's.
    companies = [c for c in await list_company_access(current_user, db) if c.can(EMPLOYEES_VIEW)]
    result = await db.execute(
        select(Employment)
        .where(Employment.employee_id == employee_id, Employment.status.not_in(CLOSED_OFFERS))
        .order_by(Employment.created_at.desc())
    )
    for employment in result.scalars():
        if any(company.covers(employment) for company in companies):
            user = await db.get(User, employee.user_id)
            return EmployeeRead.model_validate(employee).model_copy(update={
                "display_name": employee_name(employment, user.name, user.email),
                "external_employee_id": employment.external_employee_id,
            })
    raise not_found("Employee")
