"""Company management: overview, departments, access and the activity log."""

from datetime import date, datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.auth import get_current_user
from app.core.authorization import (
    ACTIVITY_VIEW,
    COMPANY_EDIT,
    COMPANY_VIEW,
    DEPARTMENTS_EDIT,
    MEMBERS_MANAGE,
    assert_company_permission,
    list_company_access,
    lock_company,
    not_found,
)
from app.core.clock import local_today
from app.database import get_db
from app.models import (
    COMPANY_OWNER,
    EMPLOYMENT_ACTIVE,
    EMPLOYMENT_INVITED,
    INVITATION_PENDING,
    Department,
    Employee,
    EmployerAdmin,
    Employment,
    Invitation,
    User,
)
from app.schemas.company import (
    ActivityPage,
    CompanyMembershipRead,
    CompanyOverview,
    DepartmentRead,
    DepartmentWrite,
    MemberCreate,
    MemberRead,
    MemberUpdate,
)
from app.schemas.employer import EmployerProfileUpdate, EmployerRead
from app.services import audit_service as audit
from app.services.company_service import (
    build_overview,
    employee_name,
    get_department,
    is_last_owner,
    list_activity,
    name_key,
)

router = APIRouter(prefix="/employers", tags=["company"])

LAST_OWNER = "A company needs at least one owner"


def conflict(detail: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_409_CONFLICT, detail=detail)


@router.get("/memberships", response_model=list[CompanyMembershipRead])
async def list_my_companies(
    current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    """Companies the signed-in person helps to run, with their rights in each."""
    companies = await list_company_access(current_user, db)
    ids = [c.department_id for c in companies if c.department_id]
    names = dict((await db.execute(
        select(Department.id, Department.name).where(Department.id.in_(ids))
    )).tuples().all()) if ids else {}
    return [
        CompanyMembershipRead(
            employer=EmployerRead.model_validate(c.employer),
            role=c.role,
            department_id=c.department_id,
            department_name=names.get(c.department_id),
            permissions=sorted(c.permissions),
        )
        for c in companies
    ]


@router.patch("/{employer_id}", response_model=EmployerRead)
async def update_company(
    employer_id: str,
    data: EmployerProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    employer = (await assert_company_permission(current_user, db, employer_id, COMPANY_EDIT)).employer
    changes = {
        field: value for field, value in data.model_dump(exclude_unset=True).items()
        if getattr(employer, field) != value
    }
    if changes:
        before = {field: getattr(employer, field) for field in changes}
        for field, value in changes.items():
            setattr(employer, field, value)
        await audit.record_audit_event(
            db, actor_user_id=current_user.id, employer_id=employer_id, action=audit.EMPLOYER_UPDATED,
            entity_type="employer", entity_id=employer_id, metadata={"fields": sorted(changes)},
            before_data=before, after_data=changes,
        )
        await db.commit()
        await db.refresh(employer)
    return employer


@router.get("/{employer_id}/overview", response_model=CompanyOverview)
async def get_overview(
    employer_id: str,
    month: Optional[str] = Query(None, pattern=r"^20\d{2}-(0[1-9]|1[0-2])$"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Totals for the caller's part of the company. Payroll only with the right to see salaries."""
    access = await assert_company_permission(current_user, db, employer_id, COMPANY_VIEW)
    return await build_overview(db, access, date.fromisoformat(f"{month}-01") if month else local_today())


# -- departments --------------------------------------------------------------------


@router.get("/{employer_id}/departments", response_model=list[DepartmentRead])
async def list_departments(
    employer_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    access = await assert_company_permission(current_user, db, employer_id, COMPANY_VIEW)
    query = (
        select(Department.id, Department.name, func.count(Employment.id))
        .outerjoin(
            Employment,
            (Employment.department_id == Department.id) & (Employment.status == EMPLOYMENT_ACTIVE),
        )
        .where(Department.employer_id == employer_id, Department.archived_at.is_(None))
        .group_by(Department.id, Department.name, Department.name_key)
        .order_by(Department.name_key)
    )
    if access.department_id:
        query = query.where(Department.id == access.department_id)
    return [
        DepartmentRead(id=key, name=name, active_employees=count)
        for key, name, count in (await db.execute(query)).all()
    ]


async def _save_department(db: AsyncSession) -> None:
    try:
        await db.flush()
    except IntegrityError as exc:
        await db.rollback()
        raise conflict("A department with this name already exists") from exc


@router.post("/{employer_id}/departments", response_model=DepartmentRead, status_code=status.HTTP_201_CREATED)
async def create_department(
    employer_id: str,
    data: DepartmentWrite,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await assert_company_permission(current_user, db, employer_id, DEPARTMENTS_EDIT)
    actor = current_user.id
    department = Department(employer_id=employer_id, name=data.name, name_key=name_key(data.name))
    db.add(department)
    await _save_department(db)
    await audit.record_audit_event(
        db, actor_user_id=actor, employer_id=employer_id, action=audit.DEPARTMENT_CREATED,
        entity_type="department", entity_id=department.id, metadata={"name": data.name},
    )
    result = DepartmentRead(id=department.id, name=department.name)
    await db.commit()
    return result


@router.patch("/{employer_id}/departments/{department_id}", response_model=DepartmentRead)
async def rename_department(
    employer_id: str,
    department_id: str,
    data: DepartmentWrite,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await assert_company_permission(current_user, db, employer_id, DEPARTMENTS_EDIT)
    actor = current_user.id
    department = await get_department(db, employer_id, department_id, lock=True)
    previous = department.name
    department.name, department.name_key = data.name, name_key(data.name)
    await _save_department(db)
    if previous != data.name:
        await audit.record_audit_event(
            db, actor_user_id=actor, employer_id=employer_id, action=audit.DEPARTMENT_RENAMED,
            entity_type="department", entity_id=department_id,
            metadata={"name": data.name, "previous_name": previous},
        )
    active = (await db.execute(select(func.count()).where(
        Employment.department_id == department_id, Employment.status == EMPLOYMENT_ACTIVE
    ))).scalar_one()
    await db.commit()
    return DepartmentRead(id=department_id, name=data.name, active_employees=active)


@router.delete("/{employer_id}/departments/{department_id}", status_code=status.HTTP_204_NO_CONTENT)
async def archive_department(
    employer_id: str,
    department_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Hide an empty department. Former employees keep it in their records."""
    await assert_company_permission(current_user, db, employer_id, DEPARTMENTS_EDIT)
    department = await get_department(db, employer_id, department_id, lock=True)
    people = await db.execute(select(Employment.id).where(
        Employment.department_id == department_id,
        Employment.status.in_((EMPLOYMENT_ACTIVE, EMPLOYMENT_INVITED)),
    ).limit(1))
    invited = await db.execute(select(Invitation.id).where(
        Invitation.department_id == department_id, Invitation.status == INVITATION_PENDING,
        Invitation.expires_at > datetime.utcnow(),
    ).limit(1))
    # Without its department a manager would see the whole company.
    managers = await db.execute(
        select(EmployerAdmin.id).where(EmployerAdmin.department_id == department_id).limit(1)
    )
    if any(found.scalar_one_or_none() for found in (people, managers, invited)):
        raise conflict("Move the employees and managers of this department first, and withdraw its invitations")
    department.archived_at = datetime.utcnow()
    department.name_key = department.id
    await audit.record_audit_event(
        db, actor_user_id=current_user.id, employer_id=employer_id, action=audit.DEPARTMENT_ARCHIVED,
        entity_type="department", entity_id=department_id, metadata={"name": department.name},
    )
    await db.commit()


# -- access ---------------------------------------------------------------------------


async def _scope(db: AsyncSession, employer_id: str, data: MemberCreate | MemberUpdate) -> Optional[Department]:
    if data.department_id is None:
        return None
    if data.role == COMPANY_OWNER:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="An owner always has the whole company"
        )
    return await get_department(db, employer_id, data.department_id, lock=True)


async def _member_names(db: AsyncSession, employer_id: str) -> dict[str, str]:
    rows = await db.execute(
        select(Employment, User)
        .join(Employee, Employee.id == Employment.employee_id)
        .join(User, User.id == Employee.user_id)
        .where(Employment.employer_id == employer_id, Employment.status == EMPLOYMENT_ACTIVE)
    )
    return {user.id: employee_name(employment, user.name, user.email) for employment, user in rows.all()}


@router.get("/{employer_id}/members", response_model=list[MemberRead])
async def list_members(
    employer_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await assert_company_permission(current_user, db, employer_id, MEMBERS_MANAGE)
    names = await _member_names(db, employer_id)
    rows = await db.execute(
        select(EmployerAdmin, User, Department.name)
        .join(User, User.id == EmployerAdmin.user_id)
        .outerjoin(Department, Department.id == EmployerAdmin.department_id)
        .where(EmployerAdmin.employer_id == employer_id)
        .order_by(EmployerAdmin.role.desc(), EmployerAdmin.created_at)
    )
    return [
        MemberRead(
            id=member.id, name=names.get(user.id) or user.name or user.email, role=member.role,
            department_id=member.department_id, department_name=department,
            is_you=user.id == current_user.id, created_at=member.created_at,
        )
        for member, user, department in rows.all()
    ]


@router.post("/{employer_id}/members", response_model=MemberRead, status_code=status.HTTP_201_CREATED)
async def add_member(
    employer_id: str,
    data: MemberCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Give an active employee of this company access to run it."""
    await lock_company(db, employer_id)
    await assert_company_permission(current_user, db, employer_id, MEMBERS_MANAGE)
    department = await _scope(db, employer_id, data)
    employment = await db.get(Employment, data.employment_id, with_for_update=True, populate_existing=True)
    if not employment or employment.employer_id != employer_id:
        raise not_found("Employee")
    if employment.status != EMPLOYMENT_ACTIVE:
        raise conflict("Only an active employee can get access")
    employee = await db.get(Employee, employment.employee_id)
    user = await db.get(User, employee.user_id)
    existing = await db.execute(select(EmployerAdmin.id).where(
        EmployerAdmin.user_id == user.id, EmployerAdmin.employer_id == employer_id
    ))
    if existing.scalar_one_or_none():
        raise conflict("This person already has access")
    member = EmployerAdmin(
        user_id=user.id, employer_id=employer_id, role=data.role, department_id=data.department_id
    )
    db.add(member)
    await db.flush()
    await audit.record_audit_event(
        db, actor_user_id=current_user.id, employer_id=employer_id, action=audit.EMPLOYER_ADMIN_ASSIGNED,
        entity_type="employer_admin", entity_id=member.id,
        metadata={"user_id": user.id, "role": data.role, "department": department.name if department else None},
    )
    result = MemberRead(
        id=member.id, name=employee_name(employment, user.name, user.email), role=member.role,
        department_id=member.department_id, department_name=department.name if department else None,
        is_you=user.id == current_user.id, created_at=member.created_at,
    )
    await db.commit()
    return result


async def _load_member(db: AsyncSession, employer_id: str, member_id: str) -> EmployerAdmin:
    member = await db.get(EmployerAdmin, member_id, populate_existing=True)
    if not member or member.employer_id != employer_id:
        raise not_found("Member")
    return member


@router.patch("/{employer_id}/members/{member_id}", response_model=MemberRead)
async def update_member(
    employer_id: str,
    member_id: str,
    data: MemberUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await lock_company(db, employer_id)
    await assert_company_permission(current_user, db, employer_id, MEMBERS_MANAGE)
    member = await _load_member(db, employer_id, member_id)
    department = await _scope(db, employer_id, data)
    if data.role != COMPANY_OWNER and await is_last_owner(db, member):
        raise conflict(LAST_OWNER)
    previous = (member.role, member.department_id)
    member.role, member.department_id = data.role, data.department_id
    user = await db.get(User, member.user_id)
    if previous != (data.role, data.department_id):
        await audit.record_audit_event(
            db, actor_user_id=current_user.id, employer_id=employer_id, action=audit.EMPLOYER_ADMIN_CHANGED,
            entity_type="employer_admin", entity_id=member.id,
            metadata={
                "user_id": user.id, "role": data.role, "previous_role": previous[0],
                "department": department.name if department else None,
            },
        )
    names = await _member_names(db, employer_id)
    result = MemberRead(
        id=member.id, name=names.get(user.id) or user.name or user.email, role=member.role,
        department_id=member.department_id, department_name=department.name if department else None,
        is_you=user.id == current_user.id, created_at=member.created_at,
    )
    await db.commit()
    return result


@router.delete("/{employer_id}/members/{member_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_member(
    employer_id: str,
    member_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Take company access away. The person's employment is not affected."""
    await lock_company(db, employer_id)
    await assert_company_permission(current_user, db, employer_id, MEMBERS_MANAGE)
    member = await _load_member(db, employer_id, member_id)
    if await is_last_owner(db, member):
        raise conflict(LAST_OWNER)
    department = await db.get(Department, member.department_id) if member.department_id else None
    await audit.record_audit_event(
        db, actor_user_id=current_user.id, employer_id=employer_id, action=audit.EMPLOYER_ADMIN_REMOVED,
        entity_type="employer_admin", entity_id=member.id,
        metadata={
            "user_id": member.user_id, "role": member.role,
            "department": department.name if department else None,
        },
    )
    await db.delete(member)
    await db.commit()


@router.get("/{employer_id}/activity", response_model=ActivityPage)
async def get_activity(
    employer_id: str,
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await assert_company_permission(current_user, db, employer_id, ACTIVITY_VIEW)
    items = await list_activity(db, employer_id, limit + 1, offset)
    return {"items": items[:limit], "next_offset": offset + limit if len(items) > limit else None}
