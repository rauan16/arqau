"""User lookups shared by authentication and employee onboarding."""

from typing import Optional

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import User


async def find_user_by_email(db: AsyncSession, email: str) -> Optional[User]:
    """Find an account by email, ignoring letter case.

    Older accounts were stored as typed, so an exact match wins if two accounts
    differ only by case.
    """
    result = await db.execute(select(User).where(func.lower(User.email) == email.lower()))
    users = result.scalars().all()
    for user in users:
        if user.email == email:
            return user
    return users[0] if users else None
