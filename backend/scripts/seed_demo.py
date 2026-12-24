"""Fill a LOCAL database with a sample company for demonstrations.

`python -m scripts.demo --reset` runs this for you. All people and figures are
made up. Everything goes through the public API, so every rule of the product
applies. Refuses any database that is not on this machine.
"""

import asyncio
import os
import secrets
import sys
from datetime import date, datetime, timedelta

import httpx
from sqlalchemy.engine import make_url

from app.config import get_settings
from app.core.clock import local_today
from app.main import app
from app.services.invitation_service import invitation_token

EMPLOYER = "demo.employer@example.com"
EMPLOYEE = "demo.employee@example.com"
COLLEAGUE = "demo.colleague@example.com"
# Has an account but no employer: invited live during the demonstration.
NEWCOMER = "demo.newcomer@example.com"

RENT, FOOD, TRAVEL, SUBSCRIPTIONS, HEALTH = "Жильё", "Еда", "Транспорт", "Подписки", "Здоровье"
# (day, category, merchant, tenge). This month: 232,000 spent of 420,000.
THIS_MONTH = (
    (2, RENT, "Аренда квартиры", 120_000),
    (3, SUBSCRIPTIONS, "Кино и музыка", 6_900),
    (5, FOOD, "Супермаркет", 34_500),
    (8, TRAVEL, "Проездной и такси", 14_000),
    (12, FOOD, "Супермаркет", 27_000),
    (16, HEALTH, "Аптека", 12_600),
    (19, FOOD, "Кафе", 17_000),
)
EARLIER_MONTHS = (
    ((2, RENT, "Аренда квартиры", 120_000), (3, SUBSCRIPTIONS, "Кино и музыка", 6_900),
     (6, FOOD, "Супермаркет", 71_300), (9, TRAVEL, "Проездной и такси", 18_200), (21, "Одежда", "Зимняя куртка", 48_000)),
    ((2, RENT, "Аренда квартиры", 120_000), (3, SUBSCRIPTIONS, "Кино и музыка", 6_900),
     (7, FOOD, "Супермаркет", 82_600), (10, TRAVEL, "Проездной и такси", 15_400), (18, HEALTH, "Стоматолог", 35_000)),
)


def is_local(database_url: str, environment: str) -> bool:
    url = make_url(database_url)
    local = url.get_backend_name() == "sqlite" or url.host in {"localhost", "127.0.0.1", "::1"}
    # A query string can redirect the driver to another host.
    return local and "host" not in url.query and environment != "production"


def month_start(today: date, months_back: int) -> date:
    first = today.replace(day=1)
    for _ in range(months_back):
        first = (first - timedelta(days=1)).replace(day=1)
    return first


def transactions(today: date) -> list[dict]:
    """Three months of entries. Days that have not come yet are moved to today."""
    rows = []
    for back, spending in enumerate((THIS_MONTH, *EARLIER_MONTHS)):
        first = month_start(today, back)
        entries = [("income", 1, "Зарплата", "ТОО «Пример»", 420_000)]
        entries += [("expense", *entry) for entry in spending]
        for kind, day, category, merchant, tenge in entries:
            rows.append({
                "type": kind, "category": category, "merchant": merchant, "amount_minor": tenge * 100,
                "date": min(first.replace(day=day), today).isoformat(),
            })
    return rows


async def seed(password: str) -> None:
    settings = get_settings()
    if not is_local(settings.database_url, settings.environment):
        sys.exit("Refused: the sample company may only be created in a local database.")
    now, today = datetime.utcnow(), local_today()

    async with app.router.lifespan_context(app), httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://localhost"
    ) as client:

        async def call(method: str, path: str, bearer: str = "", /, **body):
            response = await client.request(
                method, path, json=body or None,
                headers={"Authorization": f"Bearer {bearer}"} if bearer else {},
            )
            if response.status_code >= 300:
                sys.exit(f"{method} {path} failed ({response.status_code}): {response.text}")
            return response.json() if response.content else None

        async def account(email: str, name: str) -> str:
            data = await call("POST", "/auth/register", email=email, password=password, name=name)
            token = data["access_token"]
            await call("PUT", "/auth/onboarding", token, pay_frequency="Monthly",
                       monthly_income_range="300,000-500,000 ₸", payday_range="1st-5th")
            return token

        boss = await account(EMPLOYER, "Марат")
        worker = await account(EMPLOYEE, "Айгерим")
        colleague = await account(COLLEAGUE, "Данияр")
        await account(NEWCOMER, "Алия")

        company = (await call("POST", "/employers/", boss, legal_name="ТОО «Пример»", display_name="Пример"))["id"]
        await call("PUT", f"/employers/{company}/ewa/policy", boss, enabled=True, max_access_percentage=50,
                   max_withdrawals_per_period=5, minimum_tenure_days=7, minimum_withdrawal_minor=100_000)

        sales, _ = [
            (await call("POST", f"/employers/{company}/departments", boss, name=name))["id"]
            for name in ("Продажи", "Склад")
        ]
        for email, token, name, tenge, days in (
            (EMPLOYEE, worker, "Айгерим Садыкова", 420_000, 300),
            (COLLEAGUE, colleague, "Данияр Ким", 310_000, 120),
        ):
            invited = await call("POST", f"/employers/{company}/invitations", boss, email=email,
                                 display_name=name, department_id=sales, monthly_salary_amount_minor=tenge * 100,
                                 start_date=(now - timedelta(days=days)).isoformat())
            # The link from the invitation email.
            joined = await call("POST", "/invitations/accept", token, token=invitation_token(invited["id"]))
        # Handles the requests of one department. Does not see salaries.
        await call("POST", f"/employers/{company}/members", boss, employment_id=joined["employment"]["id"],
                   role="manager", department_id=sales)

        for row in transactions(today):
            await call("POST", "/transactions", worker, **row)
        for category, tenge in ((FOOD, 90_000), (TRAVEL, 25_000)):
            await call("POST", "/budgets", worker, category=category, limit_minor=tenge * 100)
        # Free to spend: 420,000 - 232,000 - 22,500 budgets - 40,000 bills - 25,000 goal - 60,000 reserve.
        await call("POST", "/goals", worker, title="Отпуск", target_minor=30_000_000,
                   current_minor=7_500_000, monthly_plan_minor=2_500_000)
        month_end = month_start(today, 0) + timedelta(days=31)
        month_end -= timedelta(days=month_end.day)
        for title, tenge, days in (("Коммунальные услуги", 28_000, 4), ("Интернет", 12_000, 6)):
            await call("POST", "/planned-bills", worker, title=title, amount_minor=tenge * 100,
                       due_date=min(today + timedelta(days=days), month_end).isoformat(), repeats_monthly=True)
        await call("PUT", "/financial/settings", worker, reserve_minor=6_000_000)

        # History: one rejected, one paid. The new request is made live.
        requests = f"/ewa/employers/{company}/requests"
        for tenge, steps in ((25_000, ("reject?reason=Зарплатная ведомость уже закрыта",)), (15_000, ("approve", "pay"))):
            free = (await call("GET", "/ewa/calculation", worker))["max_requestable_amount_minor"]
            if free < tenge * 100:  # little is earned on the first days of a month
                continue
            made = await call("POST", "/ewa/request", worker, amount_minor=tenge * 100)
            for step in steps:
                await call("POST", f"{requests}/{made['id']}/{step}", boss)

    print("Sample company created.")


if __name__ == "__main__":
    chosen = os.getenv("DEMO_PASSWORD") or secrets.token_urlsafe(12)
    asyncio.run(seed(chosen))
    if not os.getenv("DEMO_PASSWORD"):
        print(f"  Employer: {EMPLOYER}\n  Employee: {EMPLOYEE}\n  Password for all: {chosen}")
