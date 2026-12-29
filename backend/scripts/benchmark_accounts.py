"""Random accounts and questions for the large check of the product's own model.

Nobody picks the cases: a seed does. Each account is seen on its own day of the month,
and each question is asked once, in one language. Fixed in a commit before any answer
existed, see benchmark/README.md.
"""

from datetime import date
from random import Random

HOUSING, FOOD, TRAVEL, CLOTHES = ("Жильё", "Housing"), ("Еда", "Food"), ("Транспорт", "Transport"), ("Одежда", "Clothes")
KIDS, LOAN, FUN, HEALTH = ("Дети", "Kids"), ("Кредит", "Loan payment"), ("Развлечения", "Fun"), ("Здоровье", "Health")
PAY, SIDE = ("Зарплата", "Salary"), ("Подработка", "Side job")
BILLS = (("Коммунальные услуги", "Utilities"), ("Интернет", "Internet"), ("Связь", "Phone"), ("Садик", "Kindergarten"), ("Страховка", "Insurance"))
GOALS = (("Отпуск", "Holiday"), ("Ноутбук", "Laptop"), ("Ремонт", "Renovation"), ("Машина", "Car"), ("Учёба", "Studies"))
THINGS = (("headphones", "наушники"), ("a jacket", "куртку"), ("a phone", "телефон"), ("a bicycle", "велосипед"), ("a chair", "кресло"), ("a gift", "подарок"))


def _hundreds(random: Random, low: float, high: float) -> int:
    return max(1, round(random.uniform(low, high) / 100)) * 100


def _account(random: Random, number: int) -> dict:
    hourly = number % 4 == 3
    pay = _hundreds(random, 120_000, 260_000) if hourly else round(random.uniform(200_000, 620_000), -4)
    today = date(2027, 1, random.randint(3, 29))
    # The pay of this month may be still to come.
    pay_day = random.choice((1, 1, 3, 5, 10, 15))
    around = lambda share: (share * 0.7 * pay, share * 1.3 * pay)
    spending = {HOUSING: 0.3, FOOD: 0.18, TRAVEL: 0.05, CLOTHES: 0.07, KIDS: 0.08, LOAN: 0.12, FUN: 0.06, HEALTH: 0.05}
    chosen = [HOUSING, FOOD, *random.sample([key for key in spending if key not in (HOUSING, FOOD)], random.randint(2, 4))]
    fixed = {key: _hundreds(random, *around(spending[key])) for key in (HOUSING, LOAN)}

    def month(full: bool) -> tuple:
        rows = [("income", pay_day, PAY, PAY, _hundreds(random, 0.85 * pay, 1.1 * pay) if hourly else pay)]
        if random.random() < 0.2:
            rows.append(("income", random.randint(1, 20), SIDE, SIDE, _hundreds(random, 0.05 * pay, 0.2 * pay)))
        for key in chosen:
            if key in fixed:
                rows.append(("expense", random.randint(1, 8), key, key, fixed[key]))
            elif full or random.random() < 0.85:
                rows += [("expense", random.randint(1, 28), key, key, _hundreds(random, *around(spending[key] / 2))) for _ in range(2)]
        return tuple(rows)

    budgets = tuple((key, _hundreds(random, *around(spending[key] * 1.15)))
                    for key in random.sample([key for key in chosen if key not in fixed], random.randint(0, 2)))
    goal = None
    if random.random() < 0.65:
        target = round(random.uniform(0.5, 3) * pay, -4)
        goal = {"title": random.choice(GOALS), "target": int(target), "saved": int(round(random.uniform(0.05, 0.9) * target, -3)),
                "monthly_plan": int(round(random.uniform(0.04, 0.12) * pay, -3))}
    return {
        "today": today, "language": ("ru", "en")[number % 2], **({"rate": random.randrange(1_400, 2_600, 50)} if hourly else {"salary": int(pay)}),
        "budgets": budgets, "reserve": random.choice((0, 0, int(round(random.uniform(0.05, 0.25) * pay, -3)))), "goal": goal,
        "bills": tuple((title, _hundreds(random, 0.015 * pay, 0.09 * pay), random.randint(-3, 9)) for title in random.sample(BILLS, random.randint(0, 3))),
        "months": (month(False), month(True)),
    }


def _questions(random: Random, about: dict, number: int) -> dict:
    pay = about.get("salary") or 190_000
    money = lambda low, high: round(random.uniform(low, high) * pay / 1000) * 1000
    show = lambda tenge, gap: f"{tenge:,}".replace(",", gap)
    small, big, early, more = money(0.02, 0.08), money(0.12, 0.45), money(0.05, 0.6), money(0.03, 0.15)
    (thing, veshch), (other, drugoe) = random.sample(THINGS, 2)
    amount = lambda en, ru, tenge: (en.format(show(tenge, ",")), ru.format(show(tenge, " ")))
    asked = {
        "free": random.choice((("How much can I still spend this month?", "Сколько я ещё могу потратить в этом месяце?"),
                               ("What is really free right now?", "Сколько денег сейчас действительно свободно?"))),
        "small": amount(f"Can I buy {thing} for {{}} ₸?", f"Могу ли я купить {veshch} за {{}} ₸?", small),
        "big": amount(f"I want {other} for {{}} ₸. Can I afford it?", f"Хочу {drugoe} за {{}} ₸. Могу ли я себе это позволить?", big),
        "plans": random.choice((("Does my money cover everything I planned?", "Хватает ли моих денег на всё, что запланировано?"),
                                ("Am I short this month?", "Мне хватает денег в этом месяце?"))),
        "bills": ("Which bills do I still have to pay?", "Какие счета мне ещё нужно оплатить?"),
        "budgets": ("How are my budgets doing?", "Что с моими бюджетами?"),
        "goal": random.choice((("How is my savings goal going?", "Как у меня дела с целью накоплений?"),
                               ("How much more do I need for my goal?", "Сколько мне ещё нужно до цели?"))),
        "reserve": random.choice((("Is my reserve whole?", "Мой резерв цел?"), ("Do I have a reserve?", "Есть ли у меня резерв?"))),
        "compare": random.choice((("What did I spend more on than last month?", "На что я потратил больше, чем в прошлом месяце?"),
                                  ("Am I spending more than last month?", "Я трачу больше, чем в прошлом месяце?"))),
        "early": amount("Can I take {} ₸ of my wages early?", "Могу ли я взять {} ₸ из зарплаты досрочно?", early),
        "day": ("How much can I spend a day until the end of the month?", "Сколько можно тратить в день до конца месяца?"),
        "save": amount("Can I put aside {} ₸ more?", "Могу ли я отложить ещё {} ₸?", more),
        "advice": random.choice((("What would you advise me this month?", "Что ты посоветуешь мне в этом месяце?"),
                                 ("What should I do first with my money?", "Что мне сделать с деньгами в первую очередь?"))),
    }
    # Half of the questions in English, half in Russian; None is not asked.
    return {key: (texts[0], None) if (number + index) % 2 else (None, texts[1]) for index, (key, texts) in enumerate(asked.items())}


def make(seed: str, count: int) -> tuple[dict, dict]:
    accounts, questions = {}, {}
    for number in range(count):
        random = Random(f"{seed}-{number}")
        name = f"{seed}{number + 1:02}"
        accounts[name] = _account(random, number)
        questions[name] = _questions(random, accounts[name], number)
    return accounts, questions
