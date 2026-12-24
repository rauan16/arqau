"""Fill a LOCAL database with a sample company for demonstrations.

Run from backend/ after `alembic upgrade head`:  python -m scripts.seed_demo

Creates an employer and an employee through the public API, so every rule of the
product applies. Refuses any database that is not on this machine.
"""

import asyncio
import secrets
import sys
from datetime import datetime, timedelta

import httpx
from sqlalchemy.engine import make_url

from app.config import get_settings
from app.main import app

EMPLOYER = "demo.employer@example.com"
EMPLOYEE = "demo.employee@example.com"


def is_local(database_url: str, environment: str) -> bool:
    url = make_url(database_url)
    local = url.get_backend_name() == "sqlite" or url.host in {"localhost", "127.0.0.1", "::1"}
    # A query string can redirect the driver to another host.
    return local and "host" not in url.query and environment != "production"


async def seed() -> None:
    settings = get_settings()
    if not is_local(settings.database_url, settings.environment):
        sys.exit("Refused: the sample company may only be created in a local database.")
    password = secrets.token_urlsafe(12)
    now = datetime.utcnow()

    async with app.router.lifespan_context(app), httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://localhost"
    ) as client:

        async def call(method: str, path: str, token: str = "", **body):
            response = await client.request(
                method, path, json=body or None,
                headers={"Authorization": f"Bearer {token}"} if token else {},
            )
            if response.status_code >= 300:
                sys.exit(f"{method} {path} failed ({response.status_code}): {response.text}")
            return response.json()

        async def account(email: str, name: str) -> str:
            data = await call("POST", "/auth/register", email=email, password=password, name=name)
            token = data["access_token"]
            await call("PUT", "/auth/onboarding", token, pay_frequency="Monthly",
                       monthly_income_range="300,000-500,000 ₸", payday_range="1st-5th")
            return token

        boss = await account(EMPLOYER, "Марат")
        worker = await account(EMPLOYEE, "Айгерим")

        company = (await call("POST", "/employers/", boss, legal_name="ТОО «Пример»", display_name="Пример"))["id"]
        await call("PUT", f"/employers/{company}/ewa/policy", boss, enabled=True, max_access_percentage=50,
                   max_withdrawals_per_period=3, minimum_tenure_days=7, minimum_withdrawal_minor=100_000)
        invited = await call("POST", f"/employers/{company}/employees/onboard", boss, email=EMPLOYEE,
                             display_name="Айгерим", monthly_salary_amount_minor=42_000_000,
                             start_date=(now - timedelta(days=300)).isoformat())
        await call("POST", f"/employments/{invited['employment']['id']}/accept", worker)

        await call("POST", "/transactions", worker, type="income", amount_minor=42_000_000, category="Зарплата")
        for category, tenge in (("Жильё", 120_000), ("Еда", 46_500), ("Транспорт", 14_000), ("Подписки", 6_900)):
            await call("POST", "/transactions", worker, type="expense", amount_minor=tenge * 100, category=category)
        for category, tenge in (("Еда", 90_000), ("Транспорт", 25_000)):
            await call("POST", "/budgets", worker, category=category, limit_minor=tenge * 100)
        goal = await call("POST", "/goals", worker, title="Отпуск", target_minor=30_000_000)
        await call("PUT", f"/goals/{goal['id']}", worker, add_minor=7_500_000)

        available = (await call("GET", "/ewa/calculation", worker))["max_requestable_amount_minor"]
        amount = min(2_000_000, available)
        if amount >= 100_000:  # nothing is earned yet on the first days of a month
            await call("POST", "/ewa/request", worker, amount_minor=amount)

    print(f"Sample company created.\n  Employer: {EMPLOYER}\n  Employee: {EMPLOYEE}\n  Password for both: {password}")


if __name__ == "__main__":
    asyncio.run(seed())
