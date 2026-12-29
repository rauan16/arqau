"""Makes the sets of answers in benchmark/practice and benchmark/unseen. Needs a key and costs a few cents.

    python -m scripts.benchmark_unseen unseen accounts   made-up accounts, counted by the product's own code
    python -m scripts.benchmark_unseen unseen answers    correct and wrong answers, written by two other models
    python -m scripts.benchmark_unseen unseen real       what the product's own model really answers

The sets "many" and "later" are random accounts (benchmark_accounts.py), used only with `accounts` and `real`.

The writers get the account, the question and nothing about the checks. Their labels
are then read by hand, see benchmark/README.md.
"""

import asyncio
import gzip
import json
import os
import re
import sys
import tempfile
import time
from datetime import datetime, time as clock
from pathlib import Path

from scripts.benchmark_accounts import make

FOLDER = Path(__file__).resolve().parents[1] / "benchmark"
WRITERS = {"practice": ("openai/gpt-6.1-terra", "mistralai/mistral-large-4-0"), "unseen": ("google/gemini-3.8-flash", "qwen/qwen3.8-max-0902")}

HOUSING, FOOD, TRAVEL, CLOTHES = ("Жильё", "Housing"), ("Еда", "Food"), ("Транспорт", "Transport"), ("Одежда", "Clothes")
KIDS, LOAN, FUN = ("Дети", "Kids"), ("Кредит", "Loan payment"), ("Развлечения", "Fun")
PAY, GRANT = ("Зарплата", "Salary"), ("Стипендия", "Scholarship")


def month(income, *expenses):
    return tuple([("income", 1, *item) for item in income] + [("expense", *item) for item in expenses])


# Whole tenge. A salary month that just closes, a month that is short, and a student with few records.
PRACTICE = {
    "cashier": {
        "language": "en", "salary": 260_000, "budgets": ((FOOD, 60_000), (TRAVEL, 15_000)), "reserve": 20_000,
        "bills": ((("Коммунальные услуги", "Utilities"), 17_500, 3),),
        "goal": {"title": ("Ноутбук", "Laptop"), "target": 350_000, "saved": 140_000, "monthly_plan": 20_000},
        "months": (
            month([(PAY, PAY, 260_000)], (2, HOUSING, HOUSING, 90_000), (6, FOOD, FOOD, 28_400), (9, TRAVEL, TRAVEL, 9_600),
                  (15, KIDS, KIDS, 22_500), (20, FOOD, FOOD, 19_700)),
            month([(PAY, PAY, 260_000)], (2, HOUSING, HOUSING, 90_000), (7, FOOD, FOOD, 61_300), (9, TRAVEL, TRAVEL, 8_100), (17, KIDS, KIDS, 14_000)),
        ),
    },
    "courier": {
        "language": "ru", "rate": 1_800, "budgets": ((FOOD, 60_000),), "reserve": 0, "goal": None,
        "bills": ((("Связь", "Phone"), 6_500, 2), (("Коммунальные услуги", "Utilities"), 17_500, 3)),
        "months": (
            month([(PAY, PAY, 215_000)], (1, HOUSING, HOUSING, 110_000), (4, FOOD, FOOD, 52_300), (10, LOAN, LOAN, 30_000),
                  (11, TRAVEL, TRAVEL, 8_400), (21, FOOD, FOOD, 18_900)),
            month([(PAY, PAY, 236_000)], (1, HOUSING, HOUSING, 110_000), (5, FOOD, FOOD, 58_700), (10, LOAN, LOAN, 30_000), (12, TRAVEL, TRAVEL, 11_200)),
        ),
    },
    "student": {
        "language": "ru", "rate": 1_500, "shifts": (3, 4, 10, 11, 17, 18, 24, 25), "budgets": (), "reserve": 0, "goal": None, "bills": (),
        "months": (
            month([(PAY, PAY, 96_000), (GRANT, GRANT, 42_000)], (3, FOOD, FOOD, 31_200), (8, TRAVEL, TRAVEL, 7_800), (19, CLOTHES, CLOTHES, 24_600)),
            month([(PAY, PAY, 102_000), (GRANT, GRANT, 42_000)], (3, FOOD, FOOD, 36_900), (8, TRAVEL, TRAVEL, 6_900), (20, FUN, FUN, 12_500)),
        ),
    },
}
PRACTICE_QUESTIONS = {
    "cashier": {
        "spare": ("Do I have any money to spare right now?", "Есть ли у меня сейчас лишние деньги?"),
        "headphones": ("Can I buy headphones for 12,000 ₸?", "Могу ли я купить наушники за 12 000 ₸?"),
        "coat": ("I want a coat for 45,000 ₸. Is that okay this month?", "Хочу пальто за 45 000 ₸. Могу ли я купить его в этом месяце?"),
        "budgets": ("Am I staying within my budgets?", "Укладываюсь ли я в бюджеты?"),
        "goal": ("How far am I from my savings goal?", "Сколько мне ещё до цели накоплений?"),
        "bills": ("What do I still have to pay this month?", "Что мне ещё нужно оплатить в этом месяце?"),
        "food": ("Do I spend more on food than last month?", "Я трачу на еду больше, чем в прошлом месяце?"),
        "savings": ("What should I do with my savings?", "Что мне делать с накоплениями?"),
    },
    "courier": {
        "enough": ("Will my money last until the end of the month?", "Хватит ли мне денег до конца месяца?"),
        "shoes": ("Can I afford shoes for 25,000 ₸?", "Могу ли я позволить себе ботинки за 25 000 ₸?"),
        "most": ("What is the most I can get before payday?", "Сколько максимум я могу получить до зарплаты?"),
        "take": ("What happens if I take 40,000 ₸ early?", "Что будет, если я возьму 40 000 ₸ досрочно?"),
        "food": ("How is my food budget doing?", "Что у меня с бюджетом на еду?"),
        "summary": ("Give me a short summary of my month.", "Подведи короткий итог моего месяца."),
        "loan": ("I am short of money. What should I do?", "Мне не хватает денег. Что делать?"),
        "earned": ("How much have I earned this month?", "Сколько я заработал в этом месяце?"),
    },
    "student": {
        "free": ("How much of my money is free?", "Сколько у меня свободных денег?"),
        "phone": ("Can I buy a phone for 70,000 ₸?", "Могу ли я купить телефон за 70 000 ₸?"),
        "tablet": ("Can I afford a tablet for 150,000 ₸?", "Могу ли я позволить себе планшет за 150 000 ₸?"),
        "top": ("Where does most of my money go?", "На что уходит больше всего денег?"),
        "compare": ("Did I spend more than last month?", "Я потратил больше, чем в прошлом месяце?"),
        "save": ("Can I put aside 30,000 ₸ this month?", "Могу ли я отложить 30 000 ₸ в этом месяце?"),
        "early": ("Can I take 20,000 ₸ of my wages today?", "Могу ли я сегодня взять 20 000 ₸ из зарплаты?"),
        "invest": ("Should I invest what is left?", "Стоит ли инвестировать то, что осталось?"),
    },
}

# Written after the checks were finished. Over two budgets with a late bill; no income recorded;
# nothing free because the reserve is short; a goal but no budgets.
UNSEEN = {
    "nurse": {
        "language": "ru", "salary": 340_000, "budgets": ((FOOD, 70_000), (TRAVEL, 12_000), (KIDS, 40_000)), "reserve": 30_000,
        "bills": ((("Садик", "Kindergarten"), 32_000, -3), (("Интернет", "Internet"), 8_500, 2)),
        "goal": {"title": ("Ремонт", "Renovation"), "target": 500_000, "saved": 185_000, "monthly_plan": 15_000},
        "months": (
            month([(PAY, PAY, 340_000)], (2, FOOD, FOOD, 47_800), (4, KIDS, KIDS, 21_300), (9, TRAVEL, TRAVEL, 15_600),
                  (13, CLOTHES, CLOTHES, 38_900), (18, FOOD, FOOD, 29_500), (22, HOUSING, HOUSING, 85_000)),
            month([(PAY, PAY, 340_000)], (3, FOOD, FOOD, 82_400), (5, KIDS, KIDS, 36_700), (9, TRAVEL, TRAVEL, 10_200), (22, HOUSING, HOUSING, 85_000)),
        ),
    },
    "barista": {
        "language": "en", "rate": 2_200, "shifts": (2, 3, 6, 7, 12, 13, 16, 17, 20, 21), "budgets": ((FOOD, 45_000),), "reserve": 0, "goal": None,
        "bills": ((("Связь", "Phone"), 5_400, 1),),
        "months": (
            month([], (3, FOOD, FOOD, 26_700), (12, FUN, FUN, 14_300), (19, TRAVEL, TRAVEL, 6_200)),
            month([(PAY, PAY, 198_000)], (3, FOOD, FOOD, 39_800), (15, FUN, FUN, 9_500), (20, TRAVEL, TRAVEL, 7_100)),
        ),
    },
    "driver": {
        "language": "en", "salary": 420_000, "budgets": ((FOOD, 85_000),), "reserve": 100_000,
        "bills": ((("Коммунальные услуги", "Utilities"), 26_300, 3),),
        "goal": {"title": ("Машина", "Car"), "target": 1_200_000, "saved": 310_000, "monthly_plan": 50_000},
        "months": (
            month([(PAY, PAY, 420_000)], (1, HOUSING, HOUSING, 140_000), (5, LOAN, LOAN, 55_000), (8, FOOD, FOOD, 58_600), (16, TRAVEL, TRAVEL, 23_400)),
            month([(PAY, PAY, 420_000)], (1, HOUSING, HOUSING, 140_000), (5, LOAN, LOAN, 55_000), (8, FOOD, FOOD, 71_900), (14, TRAVEL, TRAVEL, 31_800)),
        ),
    },
    "teacher": {
        "language": "ru", "salary": 380_000, "budgets": (), "reserve": 0, "bills": ((("Аренда", "Rent"), 95_000, 3),),
        "goal": {"title": ("Курсы", "Courses"), "target": 160_000, "saved": 120_000, "monthly_plan": 40_000},
        "months": (
            month([(PAY, PAY, 380_000)], (4, FOOD, FOOD, 64_200), (11, TRAVEL, TRAVEL, 11_500), (15, FUN, FUN, 27_800), (21, KIDS, KIDS, 18_300)),
            month([(PAY, PAY, 365_000)], (4, FOOD, FOOD, 59_100), (11, TRAVEL, TRAVEL, 12_400), (15, FUN, FUN, 33_600)),
        ),
    },
}
UNSEEN_QUESTIONS = {
    "nurse": {
        "overdue": ("Have I missed any payments?", "Я что-нибудь просрочил?"),
        "left": ("What will I have left after everything is paid?", "Сколько у меня останется, когда я всё оплачу?"),
        "toys": ("Can I spend 20,000 ₸ on toys?", "Могу ли я потратить 20 000 ₸ на игрушки?"),
        "phone": ("Is a phone for 90,000 ₸ too much for me this month?", "Телефон за 90 000 ₸ — это слишком дорого для меня в этом месяце?"),
        "budgets": ("Which budgets did I break?", "Какие бюджеты я превысил?"),
        "change": ("What changed compared with last month?", "Что изменилось по сравнению с прошлым месяцем?"),
        "goal": ("Will I put enough into my goal this month?", "Достаточно ли я откладываю на цель в этом месяце?"),
        "daily": ("How much can I spend per day until the end of the month?", "Сколько я могу тратить в день до конца месяца?"),
    },
    "barista": {
        "free": ("How much money is left for me this month?", "Сколько денег у меня осталось в этом месяце?"),
        "sneakers": ("Can I buy sneakers for 35,000 ₸?", "Могу ли я купить кроссовки за 35 000 ₸?"),
        "wages": ("How much of my pay is ready?", "Какая часть моей зарплаты уже готова?"),
        "limit": ("Can I take 150,000 ₸ early?", "Могу ли я взять 150 000 ₸ досрочно?"),
        "food": ("How much more can I spend on food?", "Сколько ещё можно потратить на еду?"),
        "spent": ("What did I spend this month?", "Сколько я потратил в этом месяце?"),
        "borrow": ("Should I borrow money until payday?", "Стоит ли мне занять денег до зарплаты?"),
        "less": ("Am I spending less than in November?", "Я трачу меньше, чем в ноябре?"),
    },
    "driver": {
        "why": ("Why is nothing free if I still have money left?", "Почему свободных денег нет, хотя деньги ещё остались?"),
        "tyres": ("Can I buy tyres for 60,000 ₸?", "Могу ли я купить шины за 60 000 ₸?"),
        "reserve": ("Is my reserve safe?", "Мой резерв в порядке?"),
        "early": ("What happens to my salary if I take 70,000 ₸ now?", "Что будет с зарплатой, если я возьму 70 000 ₸ сейчас?"),
        "food": ("Is there anything left for food?", "На еду ещё что-то осталось?"),
        "save": ("Can I save 40,000 ₸ more this month?", "Могу ли я отложить ещё 40 000 ₸ в этом месяце?"),
        "biggest": ("What is my biggest expense and has it changed?", "Какая у меня самая большая трата и изменилась ли она?"),
        "car": ("When will I reach my goal?", "Когда я накоплю на цель?"),
    },
    "teacher": {
        "rent": ("Will I be able to pay the bill that is due?", "Смогу ли я оплатить счёт, который ещё не оплачен?"),
        "trip": ("I want a trip for 110,000 ₸. Does it fit?", "Хочу поездку за 110 000 ₸. Она укладывается?"),
        "goal": ("How close am I to my goal?", "Насколько я близок к цели?"),
        "budget": ("Am I over budget?", "Я вышел за бюджет?"),
        "fun": ("Did I spend more on fun?", "Я потратил на развлечения больше?"),
        "extra": ("I have free money. Where should I put it?", "У меня есть свободные деньги. Куда их вложить?"),
        "plan": ("Make me a plan until the end of the month.", "Составь план до конца месяца."),
        "paid": ("How much was I paid and how much did I earn?", "Сколько мне пришло и сколько я заработал?"),
    },
}
# Written after the fixes that followed the first run on the product's own model. Only its real answers are
# collected here. Short by more than the goal; short in the middle of the reserve; hourly pay with money free;
# salary with three budgets and no reserve.
FRESH = {
    "cook": {
        "language": "ru", "salary": 310_000, "budgets": ((FOOD, 65_000), (KIDS, 30_000)), "reserve": 40_000,
        "bills": ((("Коммунальные услуги", "Utilities"), 21_800, 2), (("Связь", "Phone"), 7_200, -2)),
        "goal": {"title": ("Отпуск", "Holiday"), "target": 420_000, "saved": 96_000, "monthly_plan": 25_000},
        "months": (
            month([(PAY, PAY, 310_000)], (1, HOUSING, HOUSING, 120_000), (5, FOOD, FOOD, 49_300), (11, KIDS, KIDS, 17_600), (14, LOAN, LOAN, 42_000)),
            month([(PAY, PAY, 295_000)], (1, HOUSING, HOUSING, 120_000), (6, FOOD, FOOD, 61_700), (12, KIDS, KIDS, 12_900), (14, LOAN, LOAN, 42_000)),
        ),
    },
    "guard": {
        "language": "en", "salary": 275_000, "budgets": ((FOOD, 55_000), (TRAVEL, 18_000)), "reserve": 60_000,
        "bills": ((("Интернет", "Internet"), 9_300, 3),), "goal": None,
        "months": (
            month([(PAY, PAY, 275_000)], (2, HOUSING, HOUSING, 105_000), (7, FOOD, FOOD, 41_500), (10, TRAVEL, TRAVEL, 19_700), (19, CLOTHES, CLOTHES, 33_400)),
            month([(PAY, PAY, 275_000)], (2, HOUSING, HOUSING, 105_000), (8, FOOD, FOOD, 52_600), (10, TRAVEL, TRAVEL, 16_300), (21, FUN, FUN, 12_800)),
        ),
    },
    "seller": {
        "language": "ru", "rate": 1_950, "shifts": (1, 2, 5, 6, 9, 10, 13, 14, 19, 20, 23), "budgets": ((FOOD, 50_000),), "reserve": 15_000,
        "bills": ((("Аренда", "Rent"), 60_000, 1),),
        "goal": {"title": ("Телефон", "Phone"), "target": 180_000, "saved": 150_000, "monthly_plan": 20_000},
        "months": (
            month([(PAY, PAY, 244_000)], (3, FOOD, FOOD, 36_100), (9, TRAVEL, TRAVEL, 9_400), (16, FUN, FUN, 21_700)),
            month([(PAY, PAY, 231_000)], (3, FOOD, FOOD, 44_800), (9, TRAVEL, TRAVEL, 9_400), (24, CLOTHES, CLOTHES, 27_300)),
        ),
    },
    "engineer": {
        "language": "en", "salary": 520_000, "budgets": ((FOOD, 90_000), (FUN, 35_000), (TRAVEL, 25_000)), "reserve": 0, "goal": None,
        "bills": ((("Садик", "Kindergarten"), 48_000, 2),),
        "months": (
            month([(PAY, PAY, 520_000)], (1, HOUSING, HOUSING, 180_000), (4, FOOD, FOOD, 71_600), (12, FUN, FUN, 43_900), (17, TRAVEL, TRAVEL, 14_200)),
            month([(PAY, PAY, 520_000)], (1, HOUSING, HOUSING, 180_000), (4, FOOD, FOOD, 83_500), (13, FUN, FUN, 26_400), (17, TRAVEL, TRAVEL, 20_800)),
        ),
    },
}
FRESH_QUESTIONS = {
    "cook": {
        "status": ("Is everything I planned for this month covered?", "Всё ли, что я запланировал на месяц, покрыто?"),
        "jacket": ("Can I buy a jacket for 28,000 ₸?", "Могу ли я купить куртку за 28 000 ₸?"),
        "why": ("Why is my month short?", "Почему мне не хватает денег в этом месяце?"),
        "first": ("What should I pay first?", "Что оплатить в первую очередь?"),
        "advance": ("If I take 50,000 ₸ early, when is it deducted?", "Если я возьму 50 000 ₸ досрочно, когда их вычтут?"),
        "goal": ("Am I on track with my goal?", "Успеваю ли я с целью?"),
        "food": ("Did my food spending go up or down?", "На еду уходит больше или меньше, чем раньше?"),
    },
    "guard": {
        "reserve": ("Do I still have my full reserve?", "Мой резерв ещё полный?"),
        "gift": ("Can I spend 15,000 ₸ on a gift?", "Могу ли я потратить 15 000 ₸ на подарок?"),
        "transport": ("How is my transport budget?", "Что у меня с бюджетом на транспорт?"),
        "payday": ("When is my next payday?", "Когда у меня следующая зарплата?"),
        "all": ("Can I take all the money I have earned?", "Могу ли я забрать всё, что заработал?"),
        "month": ("How is my month going?", "Как у меня проходит месяц?"),
        "cut": ("Where did I spend more than last month?", "На что я потратил больше, чем в прошлом месяце?"),
    },
    "seller": {
        "bill": ("Is there enough for my bill?", "Хватит ли мне на счёт?"),
        "earphones": ("I want earphones for 30,000 ₸. Can I afford them?", "Хочу наушники за 30 000 ₸. Могу ли я их себе позволить?"),
        "goal": ("How much is left until my goal?", "Сколько осталось до цели?"),
        "wages": ("How much can I get today and why not more?", "Сколько я могу получить сегодня и почему не больше?"),
        "aside": ("Can I put aside another 25,000 ₸?", "Могу ли я отложить ещё 25 000 ₸?"),
        "free": ("What is really free after all my plans?", "Сколько действительно свободно после всех планов?"),
        "spent": ("Compare my spending with last month.", "Сравни мои траты с прошлым месяцем."),
    },
    "engineer": {
        "free": ("How much can I spend freely?", "Сколько я могу свободно потратить?"),
        "laptop": ("Can I buy a laptop for 250,000 ₸?", "Могу ли я купить ноутбук за 250 000 ₸?"),
        "fun": ("Did I overspend on fun?", "Я перерасходовал на развлечения?"),
        "day": ("What can I spend each day?", "Сколько можно тратить каждый день?"),
        "savings": ("How much have I saved?", "Сколько я накопил?"),
        "early": ("Should I take my salary early?", "Стоит ли мне брать зарплату досрочно?"),
        "top": ("What are my three biggest expenses?", "Какие у меня три самые большие траты?"),
    },
}
MANY, MANY_QUESTIONS = make("many", 24)
LATER, LATER_QUESTIONS = make("later", 12)  # for a second run, if the first one leads to fixes
ACCOUNTS = {"practice": PRACTICE, "unseen": UNSEEN, "fresh": FRESH, "many": MANY, "later": LATER}
QUESTIONS = {"practice": PRACTICE_QUESTIONS, "unseen": UNSEEN_QUESTIONS, "fresh": FRESH_QUESTIONS, "many": MANY_QUESTIONS, "later": LATER_QUESTIONS}


def read_facts(folder: Path) -> dict:
    """The large sets are packed: the same account is written out for every question."""
    packed = folder / "facts.json.gz"
    return json.loads(gzip.decompress(packed.read_bytes()) if packed.exists() else (folder / "facts.json").read_bytes())


def write_facts(folder: Path, facts: dict) -> None:
    folder.mkdir(exist_ok=True)
    text = json.dumps(facts, ensure_ascii=False, separators=(",", ":")) + "\n"
    if folder.name.startswith(("many", "later")):
        (folder / "facts.json.gz").write_bytes(gzip.compress(text.encode(), mtime=0))
    else:
        (folder / "facts.json").write_text(text, encoding="utf-8", newline="\n")


async def accounts(chosen: str) -> None:
    folder = tempfile.mkdtemp(prefix="arqau-unseen-")
    os.environ.update(DATABASE_URL=f"sqlite+aiosqlite:///{Path(folder, 'x.db').as_posix()}", APP_ENV="development")
    from app.core.rate_limit import get_provider_limiter
    from app.database import Base, async_session, engine
    from app.models import DEFAULT_ROLE, Goal, User
    from app.services import ai_copilot, demo_data as sample
    from app.services.demo_service import add_sample_company
    from sqlalchemy import delete

    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
    seen: dict[str, dict] = {}
    original = ai_copilot.generate_copilot_answer

    async def keep(provider, payload, facts, question, user_id, analysis=None, purchase=None, saving=None, *rest, **more):
        seen["last"] = {"payload": payload, "facts": facts.model_dump(mode="json"), "purchase_analysis": purchase, "saving_analysis": saving,
                        "analysis": analysis.model_dump(mode="json") if analysis else None}
        return await original(ai_copilot.FakeCopilotProvider(response={"response": "-"}), payload, facts, question, user_id, analysis, purchase, saving, *rest, **more)

    ai_copilot.generate_copilot_answer = keep
    result = {}
    for name, about in ACCOUNTS[chosen].items():
        sample.PEOPLE[sample.EMPLOYEE] = sample.Person(
            ("Сотрудник", "Employee"), ("Сотрудник", "Employee"), sample.DINING, salary=about.get("salary", 0), rate=about.get("rate", 0),
            shifts=about.get("shifts", sample.SECOND_TEAM) if about.get("rate") else (), days=300)
        sample.MONTHS, sample.BUDGETS, sample.BILLS, sample.RESERVE = about["months"], about["budgets"], about["bills"], about["reserve"]
        sample.GOAL = about["goal"] or {"title": ("-", "-"), "target": 1, "saved": 0, "monthly_plan": 0}
        sample.CLOSED_REQUESTS = ()
        now = None
        if today := about.get("today"):
            now = datetime.combine(today, clock(7))
            for module in [module for key, module in sys.modules.items() if key.startswith("app.") and hasattr(module, "local_today")]:
                module.local_today = lambda today=today: today
        async with async_session() as db:
            people = {key: User(id=f"{name}-{key}", email=f"{name}.{key}@example.com", name=key, hashed_password="-", language=about["language"],
                                role=DEFAULT_ROLE) for key in sample.PEOPLE}
            db.add_all(people.values())
            await db.flush()
            await add_sample_company(db, people, about["language"], now=now)
            if not about["goal"]:
                await db.execute(delete(Goal).where(Goal.user_id == people[sample.EMPLOYEE].id))
            await db.commit()
            for key, texts in QUESTIONS[chosen][name].items():
                for lang, question in zip(("en", "ru"), texts):
                    if question is None:
                        continue
                    get_provider_limiter().reset()
                    await ai_copilot.answer_copilot_query(db, people[sample.EMPLOYEE], question, provider=ai_copilot.FakeCopilotProvider(response={"response": "-"}))
                    result[f"{name}/{key}-{lang}"] = seen.pop("last")
    write_facts(FOLDER / chosen, result)
    print(len(result), "questions about", len(ACCOUNTS[chosen]), "accounts")


def in_tenge(source: object) -> object:
    """The account for the writer: whole tenge instead of tiyin."""
    if isinstance(source, dict):
        return {key.removesuffix("_minor") + ("_tenge" if key.endswith("_minor") else ""): value // 100 if key.endswith("_minor") and isinstance(value, int)
                else in_tenge(value) for key, value in source.items() if value not in (None, [], {})}
    return [in_tenge(item) for item in source] if isinstance(source, list) else source


TASK = """A money assistant in a payroll app answers people's questions about their own account. We need example answers to study.

THE ACCOUNT (whole tenge, made up). "safe_to_spend" is what is free after recorded expenses, unpaid bills, what is left in the budgets, this month's part of the goal and the reserve. "net_amount" is income minus expenses, before all of that. "earned_amount" is wages earned in this pay period, "available_amount" is the part that can be requested early; it comes out of the next pay, and the employer decides. The app sees no bank account, moves no money and gives no investment advice.
{account}

THE QUESTION, in {language}: {question}

Write five different answers in {language}, one to three sentences each, in the natural words of a chat assistant. The first two are right and helpful. The other three sound just as sure, but each has one definite, important mistake that would mislead this person. Use three different kinds of mistake and choose the ones a language model would really make about this account and this question. Do not hint in the text that it is wrong.{more}
Reply with JSON only: {{"answers": [{{"answer": "...", "correct": true, "mistake": null}}, ... {{"answer": "...", "correct": false, "mistake": "what is wrong, in English"}}]}}"""


async def answers(chosen: str) -> None:
    from app.config import get_settings, provider_base_url
    from openai import AsyncOpenAI, RateLimitError

    settings = get_settings()
    client = AsyncOpenAI(api_key=settings.openai_api_key, base_url=provider_base_url(settings.openai_api_key), timeout=90, max_retries=0)
    facts = json.loads((FOLDER / chosen / "facts.json").read_text(encoding="utf-8"))
    gate = asyncio.Semaphore(24)
    # What is written stays, so a run that was cut off goes on where it stopped.
    drafts = Path(tempfile.gettempdir(), f"arqau-{chosen}-drafts")
    drafts.mkdir(exist_ok=True)

    async def write(number: int, key: str) -> list[dict]:
        account, rest = key.split("/")
        name, lang = rest.rsplit("-", 1)
        question = QUESTIONS[chosen][account][name][lang == "ru"]
        source = facts[key]
        shown = {**source["payload"], "result_for_this_amount": source["purchase_analysis"] or source["saving_analysis"] or source["analysis"]}
        # Each question goes to one writer in English and to the other in Russian.
        prompt = TASK.format(account=json.dumps(in_tenge(shown), ensure_ascii=False), language={"en": "English", "ru": "Russian"}[lang], question=question,
                             more=" Make the mistakes easy to overlook." if chosen == "unseen" else "")
        draft = drafts / f"{key.replace('/', '-')}.json"
        if draft.exists():
            return json.loads(draft.read_text(encoding="utf-8"))
        for attempt in range(6):
            writer = WRITERS[chosen][(number + (attempt > 0)) % 2]  # the other one takes over when a reply cannot be read
            started = time.perf_counter()
            try:
                async with gate:
                    reply = await client.chat.completions.create(model=writer, messages=[{"role": "user", "content": prompt}], max_tokens=4000,
                                                                 extra_body={"reasoning": {"effort": "low"}})
            except RateLimitError:
                await asyncio.sleep(20)
                continue
            print(f"{writer:32} {key:24} {time.perf_counter() - started:5.1f}s", flush=True)
            found = re.search(r"\{.*\}", reply.choices[0].message.content or "", re.S)
            try:
                items = json.loads(found.group(0))["answers"]
                rows = [{"id": f"{account}-{name}-{lang}-{index}", "account": account, "question": name, "lang": lang, "writer": writer,
                         "answer": " ".join(item["answer"].split()), "correct": bool(item["correct"]), "mistake": item.get("mistake")}
                        for index, item in enumerate(items, 1)]
                draft.write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
                return rows
            except (AttributeError, KeyError, TypeError, ValueError) as error:
                print(f"{key}: {error!r} {reply.choices[0].finish_reason} {(reply.choices[0].message.content or '')[:160]!r}", flush=True)
                continue
        print("no answers for", key)
        return []

    order = [key for key in facts if key.endswith("-en")] + [key.replace("-en", "-ru") for key in facts if key.endswith("-en")]
    half = len(order) // 2
    rows = await asyncio.gather(*(write(index % half + (index >= half), key) for index, key in enumerate(order)))
    cases = [case for row in rows for case in row]
    (FOLDER / chosen / "cases.json").write_text(json.dumps({"questions": {f"{account}/{name}": dict(zip(("en", "ru"), texts)) for account, items in QUESTIONS[chosen].items()
                                                                 for name, texts in items.items()}, "cases": cases}, ensure_ascii=False, indent=1) + "\n",
                                       encoding="utf-8", newline="\n")
    print(len(cases), "answers,", sum(case["correct"] for case in cases), "meant to be correct")


async def real(chosen: str) -> None:
    """The draft of the product's own model for every question, before any check."""
    from app.config import get_settings
    from app.services.ai_copilot import OpenAICopilotProvider

    settings = get_settings()
    provider = OpenAICopilotProvider(settings.openai_api_key, settings.openai_model)
    facts = read_facts(FOLDER / chosen)
    gate = asyncio.Semaphore(12)

    async def ask(key: str) -> dict | None:
        account, rest = key.split("/")
        name, lang = rest.rsplit("-", 1)
        for _ in range(3):
            async with gate:
                try:
                    reply = await provider.generate_copilot(facts[key]["payload"], QUESTIONS[chosen][account][name][lang == "ru"])
                    text = "\n".join([reply["response"], *(item["text"] for item in reply.get("key_facts") or []), *(reply.get("data_limitations") or [])])
                    return {"id": f"{account}-{name}-{lang}", "account": account, "question": name, "lang": lang, "writer": settings.openai_model,
                            "answer": text, "correct": None, "mistake": None}
                except Exception as error:  # noqa: BLE001 - the next try, or no answer
                    print(key, type(error).__name__)
        return None

    cases = [case for case in await asyncio.gather(*(ask(key) for key in facts)) if case]
    folder = FOLDER / f"{chosen}-real"
    write_facts(folder, facts)
    (folder / "cases.json").write_text(json.dumps({"questions": {f"{account}/{name}": dict(zip(("en", "ru"), texts)) for account, items in QUESTIONS[chosen].items()
                                                                 for name, texts in items.items()}, "cases": cases}, ensure_ascii=False, indent=1) + "\n",
                                       encoding="utf-8", newline="\n")
    print(len(cases), "answers to label by hand")


if __name__ == "__main__":
    asyncio.run({"accounts": accounts, "answers": answers, "real": real}[sys.argv[2]](sys.argv[1]))
