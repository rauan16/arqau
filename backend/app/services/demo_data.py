"""The sample company: every figure of the demo, in one place.

Used by the public demo (demo_service) and by the local one (scripts/seed_demo).
All companies are made up, and people carry their role instead of a name. Texts are (Russian, English) pairs and
amounts are whole tenge. Totals are never listed here: the server counts them.
"""

from dataclasses import dataclass
from typing import Optional

Text = tuple[str, str]

COMPANY: Text = ("Пример", "Sample Company")
LEGAL_NAME: Text = ("ТОО «Пример»", "Sample Company LLP")
DINING, KITCHEN = "dining", "kitchen"
DEPARTMENTS: dict[str, Text] = {DINING: ("Зал", "Dining room"), KITCHEN: ("Кухня", "Kitchen")}

# Days of the month with a shift: two on, two off, weekends included. 14 shifts of 12 paid
# hours are 168 hours a month. The hours and rates are made up, not advice on working time.
SHIFT_HOURS = 12
FIRST_TEAM = (1, 2, 5, 6, 9, 10, 13, 14, 17, 18, 21, 22, 25, 26)
SECOND_TEAM = (3, 4, 7, 8, 11, 12, 15, 16, 19, 20, 23, 24, 27, 28)


@dataclass(frozen=True)
class Person:
    name: Text  # how the person introduces themselves
    full_name: Optional[Text] = None  # as the company typed it
    department: Optional[str] = None
    salary: int = 0  # a month, or
    rate: int = 0  # an hour, with the days of the shifts
    shifts: tuple[int, ...] = ()
    days: int = 0  # since the first working day


OWNER, EMPLOYEE, MANAGER = "owner", "employee", "manager"
PEOPLE: dict[str, Person] = {
    OWNER: Person(("Владелец компании", "Company owner")),
    EMPLOYEE: Person(("Сотрудник", "Employee"), ("Сотрудник", "Employee"), DINING, rate=2_500, shifts=FIRST_TEAM, days=300),
    MANAGER: Person(("Менеджер", "Manager"), ("Менеджер", "Manager"), DINING, salary=480_000, days=540),
    "second": Person(("Сотрудник 2", "Employee 2"), ("Сотрудник 2", "Employee 2"), DINING, rate=2_100, shifts=SECOND_TEAM, days=210),
    "third": Person(("Сотрудник 3", "Employee 3"), ("Сотрудник 3", "Employee 3"), KITCHEN, rate=2_300, shifts=FIRST_TEAM, days=400),
    "fourth": Person(("Сотрудник 4", "Employee 4"), ("Сотрудник 4", "Employee 4"), KITCHEN, rate=1_900, shifts=SECOND_TEAM, days=95),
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

# (kind, day, category, merchant, tenge), this month first, then the three before.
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
    # Three full months are the least that show a regular pay.
    (
        ("income", 1, SALARY, LEGAL_NAME, 420_000),
        ("expense", 1, RENT, FLAT, 120_000),
        ("expense", 1, SUBSCRIPTIONS, FILMS, 6_900),
        ("expense", 6, FOOD, SHOP, 77_400),
        ("expense", 11, TRAVEL, TICKETS, 16_800),
        ("expense", 20, CLOTHES, ("Обувь", "Shoes"), 27_500),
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
    ("fourth", 20_000, 20, "paid", None),
    (EMPLOYEE, 25_000, 26, "rejected", ("Зарплатная ведомость уже закрыта", "Payroll is already closed")),
)
# Open ones: (person, wanted tenge, state)
OPEN_REQUESTS = (("second", 30_000, "approved"), ("third", 20_000, "pending"))
