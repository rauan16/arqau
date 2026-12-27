"""Fill a LOCAL database with a sample company for demonstrations.

`python -m scripts.demo --reset` runs this for you. The figures are the same as in
the public demo (app/services/demo_data.py). Here the accounts have a password and
real sign-in, so inviting a person can be shown too. Refuses any database that is
not on this machine.
"""

import asyncio
import os
import secrets
import sys
from uuid import uuid4

from sqlalchemy.engine import make_url

from app.config import get_settings
from app.core.security import get_password_hash
from app.database import async_session
from app.models import DEFAULT_ROLE, Onboarding, User
from app.services import demo_data as sample
from app.services.demo_service import add_sample_company

EMPLOYER = "demo.employer@example.com"
EMPLOYEE = "demo.employee@example.com"
ADDRESSES = {sample.OWNER: EMPLOYER, sample.EMPLOYEE: EMPLOYEE, sample.MANAGER: "demo.colleague@example.com"}
# Has an account but no employer: invited live during the demonstration.
NEWCOMER = "demo.newcomer@example.com"


def is_local(database_url: str, environment: str) -> bool:
    url = make_url(database_url)
    local = url.get_backend_name() == "sqlite" or url.host in {"localhost", "127.0.0.1", "::1"}
    # A query string can redirect the driver to another host.
    return local and "host" not in url.query and environment != "production"


async def seed(password: str) -> None:
    settings = get_settings()
    if not is_local(settings.database_url, settings.environment):
        sys.exit("Refused: the sample company may only be created in a local database.")
    hashed = get_password_hash(password)

    async with async_session() as db:

        def account(email: str, name: str) -> User:
            user = User(id=str(uuid4()), email=email, name=name, hashed_password=hashed, language="ru", role=DEFAULT_ROLE)
            db.add(user)
            db.add(Onboarding(id=str(uuid4()), user_id=user.id, pay_frequency="Monthly",
                              monthly_income_range="300,000-500,000 ₸", payday_range="1st-5th"))
            return user

        people = {
            key: account(ADDRESSES.get(key, f"demo.{key}@example.com"), person.name[0])
            for key, person in sample.PEOPLE.items()
        }
        account(NEWCOMER, "Новый пользователь")
        await db.flush()
        await add_sample_company(db, people, "ru")
        await db.commit()

    print("Sample company created.")


if __name__ == "__main__":
    chosen = os.getenv("DEMO_PASSWORD") or secrets.token_urlsafe(12)
    asyncio.run(seed(chosen))
    if not os.getenv("DEMO_PASSWORD"):
        print(f"  Employer: {EMPLOYER}\n  Employee: {EMPLOYEE}\n  Password for all: {chosen}")
