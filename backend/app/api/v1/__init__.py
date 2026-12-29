from fastapi import APIRouter
from app.api.v1 import auth, company, finance, ewa, ai, demo, employers, employees, employments, invitations, salary, rbac, financial_context, shifts, statement, waitlist
from app.config import get_settings

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(finance.router)
api_router.include_router(statement.router)
api_router.include_router(ewa.router)
api_router.include_router(ai.router)
api_router.include_router(demo.router)
api_router.include_router(waitlist.router)
# Before employers: /employers/memberships must not be read as a company id.
api_router.include_router(company.router)
api_router.include_router(employers.router)
api_router.include_router(invitations.company_router)
api_router.include_router(invitations.router)
api_router.include_router(employees.router)
api_router.include_router(employments.router)
api_router.include_router(salary.router)
api_router.include_router(shifts.router)
api_router.include_router(rbac.router)
api_router.include_router(financial_context.router)
if get_settings().email_preview:
    from app.api.v1 import dev_emails
    api_router.include_router(dev_emails.router)
