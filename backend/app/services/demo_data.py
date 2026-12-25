"""The sample company: every figure of the demo, in one place.

Used by the public demo (demo_service) and by the local one (scripts/seed_demo).
All people and companies are made up. Texts are (Russian, English) pairs and
amounts are whole tenge. Totals are never listed here: the server counts them.
"""

from dataclasses import dataclass
from typing import Optional

Text = tuple[str, str]

COMPANY: Text = ("Пример", "Sample Company")
LEGAL_NAME: Text = ("ТОО «Пример»", "Sample Company LLP")
SALES, WAREHOUSE = "sales", "warehouse"
DEPARTMENTS: dict[str, Text] = {SALES: ("Продажи", "Sales"), WAREHOUSE: ("Склад", "Warehouse")}


@dataclass(frozen=True)
class Person:
    name: Text  # how the person introduces themselves
    full_name: Optional[Text] = None  # as the company typed it
    department: Optional[str] = None
    salary: int = 0
    days: int = 0  # since the first working day


OWNER, EMPLOYEE, MANAGER = "owner", "employee", "manager"
PEOPLE: dict[str, Person] = {
    OWNER: Person(("Марат", "Marat")),
    EMPLOYEE: Person(("Айгерим", "Aigerim"), ("Айгерим Садыкова", "Aigerim Sadykova"), SALES, 420_000, 300),
    MANAGER: Person(("Данияр", "Daniyar"), ("Данияр Ким", "Daniyar Kim"), SALES, 480_000, 540),
    "dana": Person(("Дана", "Dana"), ("Дана Оспанова", "Dana Ospanova"), SALES, 360_000, 210),
    "timur": Person(("Тимур", "Timur"), ("Тимур Ахметов", "Timur Akhmetov"), WAREHOUSE, 320_000, 400),
    "saule": Person(("Сауле", "Saule"), ("Сауле Нурланова", "Saule Nurlanova"), WAREHOUSE, 300_000, 95),
}

# Early pay: half of what is earned so far, from 1,000 tenge, up to 5 times a month.
POLICY = {"max_access_percentage": 50, "max_withdrawals_per_period": 5, "minimum_tenure_days": 7,
          "minimum_withdrawal_minor": 100_000}

RENT: Text = ("Жильё", "Housing")
FOOD: Text = ("Еда", "Food")
TRAVEL: Text = ("Транспорт", "Transport")
SUBSCRIPTIONS: Text = ("Подписки", "Subscriptions")
HEALTH: Text = ("Здоровье", "Health")
CLOTHES: Text = ("Одежда", "Clothes")
SALARY: Text = ("Зарплата", "Salary")
EARLY_PAY: Text = ("Досрочная выплата", "Early pay")

FLAT: Text = ("Аренда квартиры", "Flat rent")
FILMS: Text = ("Кино и музыка", "Films and music")
SHOP: Text = ("Супермаркет", "Supermarket")
TICKETS: Text = ("Проездной и такси", "Travel card and taxi")

# (kind, day, category, merchant, tenge), this month first, then the two before.
# Last month 15,000 was paid early, so this month's pay is 15,000 less.
MONTHS: tuple[tuple[tuple[str, int, Text, Text, int], ...], ...] = (
    (
        ("income", 1, SALARY, LEGAL_NAME, 405_000),
        ("expense", 1, RENT, FLAT, 120_000),
        ("expense", 1, SUBSCRIPTIONS, FILMS, 6_900),
        ("expense", 5, FOOD, SHOP, 34_500),
        ("expense", 8, TRAVEL, TICKETS, 14_000),
        ("expense", 12, FOOD, SHOP, 27_000),
        ("expense", 16, HEALTH, ("Аптека", "Pharmacy"), 3_600),
        ("expense", 19, FOOD, ("Кафе", "Café"), 17_000),
    ),
    (
        ("income", 1, SALARY, LEGAL_NAME, 420_000),
        ("expense", 1, RENT, FLAT, 120_000),
        ("expense", 1, SUBSCRIPTIONS, FILMS, 6_900),
        ("expense", 6, FOOD, SHOP, 71_300),
        ("expense", 9, TRAVEL, TICKETS, 18_200),
        ("income", 18, EARLY_PAY, LEGAL_NAME, 15_000),
        ("expense", 21, CLOTHES, ("Зимняя куртка", "Winter jacket"), 48_000),
    ),
    (
        ("income", 1, SALARY, LEGAL_NAME, 420_000),
        ("expense", 1, RENT, FLAT, 120_000),
        ("expense", 1, SUBSCRIPTIONS, FILMS, 6_900),
        ("expense", 7, FOOD, SHOP, 82_600),
        ("expense", 10, TRAVEL, TICKETS, 15_400),
        ("expense", 18, HEALTH, ("Стоматолог", "Dentist"), 35_000),
    ),
)
BUDGETS = ((FOOD, 90_000), (TRAVEL, 25_000))
# (title, tenge, days from today)
BILLS = ((("Коммунальные услуги", "Utilities"), 28_000, 4), (("Интернет", "Internet"), 12_000, 6))
GOAL = {"title": ("Отпуск", "Holiday"), "target": 300_000, "saved": 75_000, "monthly_plan": 25_000}
RESERVE = 60_000

# Closed requests of last month: (person, tenge, day, outcome, reason)
CLOSED_REQUESTS = (
    (EMPLOYEE, 15_000, 17, "paid", None),
    ("saule", 20_000, 20, "paid", None),
    (EMPLOYEE, 25_000, 26, "rejected", ("Зарплатная ведомость уже закрыта", "Payroll is already closed")),
)
# Open ones: (person, wanted tenge, state)
OPEN_REQUESTS = (("dana", 30_000, "approved"), ("timur", 20_000, "pending"))
