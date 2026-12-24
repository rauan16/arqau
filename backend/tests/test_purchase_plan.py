"""Bills, reserve, goals and the safer amount (What-if, Phase 1)."""

import random
import unittest
from datetime import date, datetime, timedelta
from unittest.mock import patch

from app.core import clock
from app.models import Budget, FinancialSettings, Goal, PlannedBill
from app.schemas.types import MAX_AMOUNT_MINOR
from app.services.ai_copilot import FakeCopilotProvider, get_copilot_provider
from app.main import app
from app.services.demo_financial_context import evaluate_demo_purchase_affordability
from app.services.money_overview import Entry, analyze_purchase, next_month_due, summarize
from tests.test_p0_ewa_lifecycle import EwaLifecycleCase

DAY = date(2026, 12, 15)  # Tuesday


def bill(amount, due=DAY, title="Internet", category=None, monthly=False, paid_on=None):
    return PlannedBill(
        id=title, user_id="u", title=title, amount_minor=amount, category=category, due_date=due,
        due_day=due.day, repeats_monthly=monthly, paid_on=paid_on,
    )


def budget(limit, category="Food", period="monthly"):
    return Budget(id=category, user_id="u", category=category, limit_minor=limit, period=period)


def goal(plan=None, saved=0, month="2026-12", status="active", target=1_000_000, current=0):
    return Goal(
        id="g", user_id="u", title="Trip", target_minor=target, current_minor=current, status=status,
        monthly_plan_minor=plan, month_saved_minor=saved, saved_month=month,
    )


def settings(reserve=None, carried=None, month="2026-12"):
    return FinancialSettings(
        user_id="u", reserve_minor=reserve, carried_over_minor=carried, carried_over_month=month
    )


def month(income=100_000, spent=0, day=DAY, budgets=(), bills=(), goals=(), own=None, category="Food"):
    entries = [Entry("income", income, "Salary", day)] if income else []
    if spent:
        entries.append(Entry("expense", spent, category, day))
    return summarize(entries, budgets, day, bills, goals, own)


def short(result):
    return {item["kind"]: item["short_minor"] for item in result["protections"] if item["short_minor"]}


class PurchaseRuleTests(unittest.TestCase):
    def test_plan_example(self):
        overview = month(
            18_800_000, budgets=[budget(2_250_000)], bills=[bill(4_000_000)],
            goals=[goal(2_500_000, target=30_000_000)], own=settings(6_000_000),
        )
        result = analyze_purchase(overview, 5_000_000)
        self.assertEqual(result["safer_amount_minor"], 4_050_000)
        self.assertEqual(result["verdict"], "uses_goals")
        self.assertEqual(short(result), {"goals": 950_000})
        self.assertEqual((result["net_before_minor"], result["net_after_minor"]), (18_800_000, 13_800_000))
        self.assertEqual(result["missing_data"], [])

    def test_boundary_at_the_safer_amount(self):
        overview = month(100_000, bills=[bill(30_000)], own=settings(20_000))
        safer = analyze_purchase(overview, 1)["safer_amount_minor"]
        self.assertEqual(safer, 50_000)
        self.assertEqual(analyze_purchase(overview, safer)["verdict"], "covered")
        self.assertEqual(analyze_purchase(overview, safer)["safe_to_spend_after_minor"], 0)
        above = analyze_purchase(overview, safer + 1)
        self.assertEqual((above["verdict"], short(above)), ("uses_reserve", {"reserve": 1}))

    def test_shortfall_order_and_everything_left(self):
        overview = month(
            100, budgets=[budget(20)], bills=[bill(20)], goals=[goal(20)], own=settings(20)
        )
        for amount, verdict, expected in (
            (20, "covered", {}),
            (40, "uses_goals", {"goals": 20}),
            (60, "uses_goals", {"goals": 20, "reserve": 20}),
            (80, "uses_goals", {"goals": 20, "reserve": 20, "budgets": 20}),
            (100, "uses_goals", {"goals": 20, "reserve": 20, "budgets": 20, "bills": 20}),
            (101, "exceeds_money_left", {"goals": 20, "reserve": 20, "budgets": 20, "bills": 20}),
        ):
            with self.subTest(amount=amount):
                result = analyze_purchase(overview, amount)
                self.assertEqual((result["verdict"], short(result)), (verdict, expected))

    def test_no_income_and_negative_month(self):
        empty = analyze_purchase(month(0, bills=[bill(10)]), 5)
        self.assertEqual((empty["verdict"], empty["safer_amount_minor"], empty["protections"]), ("unknown", None, []))
        self.assertIn("income", empty["missing_data"])
        negative = analyze_purchase(month(100, spent=150), 1)
        self.assertEqual((negative["verdict"], negative["safer_amount_minor"]), ("exceeds_money_left", 0))
        zero = analyze_purchase(month(100, spent=100), 1)
        self.assertEqual((zero["verdict"], zero["safer_amount_minor"]), ("exceeds_money_left", 0))

    def test_already_short_is_not_blamed_on_a_budgeted_purchase(self):
        overview = month(100, budgets=[budget(40)], bills=[bill(80)])
        self.assertEqual(overview.free_minor, -20)
        planned = analyze_purchase(overview, 10, "food")
        self.assertEqual((planned["verdict"], planned["shortfall_minor"]), ("already_short", 20))
        self.assertEqual(planned["safer_amount_minor"], 0)
        other = analyze_purchase(overview, 10)
        self.assertEqual(other["verdict"], "uses_budgets")
        self.assertIn("already_short", other["reasons"])

    def test_which_bills_count(self):
        end = date(2026, 12, 31)
        for name, item, expected in (
            ("today", bill(10), 10),
            ("overdue", bill(10, DAY - timedelta(days=40)), 10),
            ("last day", bill(10, end), 10),
            ("next month", bill(10, end + timedelta(days=1)), 0),
            ("paid", bill(10, paid_on=DAY), 0),
            ("monthly, next one in January", bill(10, date(2027, 1, 5), monthly=True, paid_on=DAY), 0),
            ("monthly, two missed", bill(10, date(2026, 11, 5), monthly=True), 20),
            ("monthly, across a year", bill(10, date(2025, 12, 5), monthly=True), 130),
        ):
            with self.subTest(name):
                self.assertEqual(month(bills=[item]).bills_minor, expected)

    def test_bill_inside_a_budget_reserves_the_larger_amount_once(self):
        inside = month(100, budgets=[budget(50, "Home")], bills=[bill(30, category=" home ")])
        self.assertEqual((inside.bills_minor, inside.set_aside_minor, inside.free_minor), (30, 20, 50))
        larger = month(100, budgets=[budget(50, "Home")], bills=[bill(70, title="Home")])
        self.assertEqual((larger.bills_minor, larger.set_aside_minor, larger.free_minor), (70, 0, 30))
        # Only the part of the budget that is not for the bill can pay for a purchase.
        result = analyze_purchase(inside, 80, "Home")
        self.assertEqual((result["safer_amount_minor"], result["verdict"]), (70, "uses_bills"))

    def test_overspent_budget_reserves_nothing(self):
        overview = month(100, spent=60, budgets=[budget(50)])
        self.assertEqual((overview.set_aside_minor, overview.free_minor), (0, 40))
        result = analyze_purchase(overview, 10, "Food")
        self.assertEqual((result["verdict"], result["category_budget_remaining_after_minor"]), ("over_budget", -20))

    def test_weekly_budget_reserves_every_week_that_starts_this_month(self):
        weekly = [budget(20, period="weekly")]
        for day, weeks in (
            (date(2026, 12, 1), 5),  # this week and 7, 14, 21, 28 December
            (date(2026, 12, 27), 2),
            (date(2026, 12, 28), 1),
            (date(2026, 12, 31), 1),
            (date(2027, 1, 1), 5),
        ):
            with self.subTest(day):
                self.assertEqual(month(1000, day=day, budgets=weekly).set_aside_minor, 20 * weeks)
        # An overspent week does not take money from the coming ones.
        late = month(1000, spent=50, day=date(2026, 12, 27), budgets=weekly)
        self.assertEqual(late.set_aside_minor, 20)

    def test_goal_money(self):
        for name, item, expected in (
            ("plan", goal(30), 30),
            ("partly saved", goal(30, saved=10), 30),
            ("more than planned", goal(30, saved=50), 50),
            ("saved last month", goal(30, saved=50, month="2026-11"), 30),
            ("no plan", goal(), 0),
            ("nearly reached", goal(30, target=100, current=95), 5),
            ("reached", goal(30, target=100, current=100), 0),
            ("paused", goal(30, saved=10, status="paused"), 10),
            ("completed", goal(30, status="completed"), 0),
        ):
            with self.subTest(name):
                self.assertEqual(month(goals=[item]).goals_minor, expected)

    def test_money_from_last_month(self):
        entries = [Entry("income", 300, "Salary", date(2026, 11, 30))]
        self.assertEqual(analyze_purchase(summarize(entries, [], DAY), 1)["verdict"], "unknown")
        carried = summarize(entries, [], DAY, settings=settings(carried=200))
        self.assertEqual((carried.safe_to_spend_minor, carried.net_minor), (200, 0))
        stale = summarize(entries, [], date(2027, 1, 1), settings=settings(carried=200))
        self.assertIsNone(stale.safe_to_spend_minor)

    def test_missing_data_is_named(self):
        nothing = analyze_purchase(month(goals=[goal()]), 1, "Cars")
        self.assertEqual(nothing["missing_data"], ["bills", "reserve", "goal_plan", "category_budget"])
        # A reserve of zero is an answer, and a paid bill is still a listed bill.
        known = analyze_purchase(month(bills=[bill(1, paid_on=DAY)], own=settings(0)), 1)
        self.assertEqual(known["missing_data"], [])

    def test_next_month_due_keeps_the_day(self):
        february = next_month_due(date(2027, 1, 31), 31)
        self.assertEqual(february, date(2027, 2, 28))
        self.assertEqual(next_month_due(february, 31), date(2027, 3, 31))
        self.assertEqual(next_month_due(date(2026, 12, 5), 5), date(2027, 1, 5))

    def test_rules_hold_for_random_months(self):
        rng = random.Random(20261224)
        names = ["Food", "Home", "Taxi"]
        for case in range(4000):
            day = date(2026, 1, 1) + timedelta(days=rng.randrange(730))
            big = rng.choice([50, 5_000, MAX_AMOUNT_MINOR])
            pick = lambda: rng.randrange(1, big + 1)
            entries = [Entry("income", pick(), "Salary", day) for _ in range(rng.randrange(3))]
            entries += [
                Entry("expense", pick() // 3 + 1, rng.choice(names), day - timedelta(days=rng.randrange(9)))
                for _ in range(rng.randrange(4))
            ]
            overview = summarize(
                entries,
                [budget(pick() // 3 + 1, name, rng.choice(["weekly", "monthly"])) for name in names if rng.random() < 0.6],
                day,
                [
                    bill(pick() // 4 + 1, day + timedelta(days=rng.randrange(-40, 40)), rng.choice(names), monthly=rng.random() < 0.5)
                    for _ in range(rng.randrange(3))
                ],
                [goal(rng.choice([None, 0, pick() // 5]), target=pick())] if rng.random() < 0.5 else [],
                settings(rng.choice([None, 0, pick() // 5]), rng.choice([None, pick() // 2]), f"{day:%Y-%m}"),
            )
            category = rng.choice([None, *names])
            amount = pick()
            with self.subTest(case=case):
                self.assertTrue(all(value >= 0 for value in overview.needs_minor.values()))
                result = analyze_purchase(overview, amount, category)
                if not overview.money_known:
                    self.assertEqual(result["verdict"], "unknown")
                    continue
                safer = result["safer_amount_minor"]
                covered = result["verdict"] in ("covered", "over_budget")
                self.assertGreaterEqual(safer, 0)
                self.assertEqual(covered, overview.free_minor >= 0 and amount <= safer)
                self.assertEqual(result["outcome"] == "fits", covered)
                self.assertEqual(covered, not short(result) and result["net_after_minor"] >= 0)
                self.assertEqual(result["net_after_minor"], result["net_before_minor"] - amount)
                needed = sum(item["needed_minor"] for item in result["protections"])
                self.assertEqual(
                    sum(short(result).values()), min(needed, max(0, needed - result["net_after_minor"]))
                )
                for item in result["protections"]:
                    self.assertEqual(item["needed_minor"], item["covered_minor"] + item["short_minor"])
                    self.assertGreaterEqual(item["covered_minor"], 0)
                if safer:
                    self.assertIn(analyze_purchase(overview, safer, category)["verdict"], ("covered", "over_budget"))
                    self.assertGreater(analyze_purchase(overview, safer + 1, category)["shortfall_minor"], 0)


class PublicDemoTests(unittest.TestCase):
    def test_public_demo_follows_the_same_rule(self):
        demo = evaluate_demo_purchase_affordability()
        overview = month(
            demo.period_surplus_minor, bills=[bill(demo.upcoming_bills_unpaid_minor)],
            own=settings(demo.reserve_target_minor),
        )
        safer = analyze_purchase(overview, 1)["safer_amount_minor"]
        self.assertEqual(demo.purchase_headroom_minor, safer)
        for amount in (max(1, safer), safer + 1, safer + 2_000_000):
            result = analyze_purchase(overview, amount)
            checked = evaluate_demo_purchase_affordability(amount)
            self.assertEqual(checked.fits_period_buffer, result["outcome"] == "fits")
            # The demo reports only the purchase's own part of a shortage.
            earlier = max(0, -overview.free_minor)
            self.assertEqual(checked.shortfall_minor, result["shortfall_minor"] - earlier)


class LocalDayTests(unittest.TestCase):
    def test_the_day_changes_at_midnight_in_kazakhstan(self):
        for utc, expected in (
            (datetime(2026, 12, 31, 18, 59), date(2026, 12, 31)),
            (datetime(2026, 12, 31, 19, 0), date(2027, 1, 1)),
        ):
            self.assertEqual(clock.local_date(utc), expected)


class PlannedMoneyApiTests(EwaLifecycleCase):
    async def asyncSetUp(self) -> None:
        await super().asyncSetUp()
        self.user = await self.register("plan@example.com")
        self.other = await self.register("neighbour@example.com")
        self.today = clock.local_today()

    async def call(self, method, path, body=None, expected=200, user=None):
        response = await self.client.request(method, path, json=body, headers=(user or self.user)["h"])
        self.assertEqual(response.status_code, expected, response.text)
        return response.json()

    async def add_bill(self, **changes):
        body = {"title": "Internet", "amount_minor": 40_000, "due_date": self.today.isoformat(), **changes}
        return await self.call("POST", "/planned-bills", body, 201)

    async def test_every_surface_shows_the_same_figures_and_nothing_is_saved(self):
        await self.call("POST", "/transactions", {"type": "income", "amount_minor": 1_000_000})
        await self.call("POST", "/budgets", {"category": "Food", "limit_minor": 100_000})
        await self.add_bill()
        await self.call("PUT", "/financial/settings", {"reserve_minor": 60_000, "carried_over_minor": 50_000})
        trip = await self.call("POST", "/goals", {"title": "Trip", "target_minor": 900_000, "monthly_plan_minor": 30_000})
        saved = await self.call("PUT", f"/goals/{trip['id']}", {"add_minor": 45_000})
        self.assertEqual(saved["saved_this_month_minor"], 45_000)

        free = 1_000_000 + 50_000 - 100_000 - 40_000 - 60_000 - 45_000
        before = await self.call("GET", "/finance/summary")
        context = (await self.call("GET", "/financial/context"))["spending"]
        purchase = await self.call("POST", "/financial/purchase-analysis", {"amount_minor": 900_000})
        self.assertEqual(before["safe_to_spend_minor"], free)
        self.assertEqual(context["safe_to_spend_minor"], free)
        self.assertEqual(purchase["safer_amount_minor"], free)
        self.assertEqual(purchase["verdict"], "uses_goals")
        self.assertEqual(
            before["month_net_minor"] + before["carried_over_minor"] - before["bills_unpaid_minor"]
            - before["budgets_set_aside_minor"] - before["goals_set_aside_minor"] - before["reserve_minor"],
            free,
        )

        provider = FakeCopilotProvider(exc=ValueError("offline"))
        app.dependency_overrides[get_copilot_provider] = lambda: provider
        try:
            for question, words in (
                ("Can I buy a phone for 9,000 KZT?", ("8,050 ₸", "450 ₸ (goals) and 500 ₸ (your reserve)")),
                ("Могу ли я купить телефон за 9 000 ₸?", ("8 050 ₸", "450 ₸ (цели) и 500 ₸ (резерв)")),
            ):
                answer = await self.call("POST", "/ai/chat", {"message": question})
                self.assertEqual(answer["purchase_analysis"], purchase)
                for word in words:
                    self.assertIn(word, answer["response"])
            sent = provider.last_payload
            self.assertEqual(
                (sent["safe_to_spend_minor"], sent["upcoming_bills_unpaid_minor"], sent["reserve_target_minor"]),
                (free, 40_000, 60_000),
            )
            self.assertNotIn("Internet", str(sent))
        finally:
            app.dependency_overrides.pop(get_copilot_provider, None)
        self.assertEqual(await self.call("GET", "/finance/summary"), before)
        self.assertEqual(len(await self.call("GET", "/transactions")), 1)

    async def test_paying_a_bill_records_one_expense(self):
        await self.call("POST", "/transactions", {"type": "income", "amount_minor": 100_000})
        rent = await self.add_bill(title="Rent", category="Home", repeats_monthly=True)
        pay = {"due_date": rent["due_date"]}
        free = (await self.call("GET", "/finance/summary"))["safe_to_spend_minor"]
        paid = await self.call("POST", f"/planned-bills/{rent['id']}/pay", pay)
        self.assertEqual(paid["due_date"], next_month_due(self.today, self.today.day).isoformat())
        self.assertEqual((paid["status"], paid["paid_on"]), ("due", self.today.isoformat()))
        # A second click must not pay next month's bill.
        await self.call("POST", f"/planned-bills/{rent['id']}/pay", pay, 409)
        summary = await self.call("GET", "/finance/summary")
        self.assertEqual((summary["month_expense_minor"], summary["safe_to_spend_minor"]), (40_000, free))

        once = await self.add_bill(title="Repair")
        pay = {"due_date": once["due_date"], "record_expense": False}
        self.assertEqual((await self.call("POST", f"/planned-bills/{once['id']}/pay", pay))["status"], "paid")
        await self.call("POST", f"/planned-bills/{once['id']}/pay", pay, 409)
        self.assertEqual((await self.call("GET", "/finance/summary"))["month_expense_minor"], 40_000)

    async def test_bills_can_be_changed_and_deleted(self):
        item = await self.add_bill()
        later = (self.today + timedelta(days=40)).isoformat()
        changed = await self.call("PUT", f"/planned-bills/{item['id']}", {"due_date": later, "amount_minor": 5})
        self.assertEqual((changed["due_date"], changed["amount_minor"], changed["title"]), (later, 5, "Internet"))
        await self.call("DELETE", f"/planned-bills/{item['id']}")
        self.assertEqual(await self.call("GET", "/planned-bills"), [])

    async def test_invalid_input_is_rejected(self):
        good = {"title": "Internet", "amount_minor": 1, "due_date": self.today.isoformat()}
        for change in (
            {"amount_minor": 0}, {"amount_minor": 2**31}, {"amount_minor": 1.5}, {"title": " "},
            {"due_date": "soon"}, {"due_date": "1999-01-01"}, {"due_date": "2999-01-01"}, {"user_id": "x"},
        ):
            with self.subTest(change):
                await self.call("POST", "/planned-bills", {**good, **change}, 422)
        for change in ({"reserve_minor": -1}, {"reserve_minor": 2**31}, {"user_id": "x"}):
            await self.call("PUT", "/financial/settings", change, 422)
        await self.call("POST", "/financial/purchase-analysis", {"amount_minor": 2**31}, 422)
        await self.call("POST", "/financial/purchase-analysis", {"amount_minor": MAX_AMOUNT_MINOR})

    async def test_settings_change_one_field_at_a_time(self):
        self.assertEqual((await self.call("GET", "/financial/settings"))["reserve_minor"], None)
        await self.call("PUT", "/financial/settings", {"reserve_minor": 0})
        both = await self.call("PUT", "/financial/settings", {"carried_over_minor": 7})
        self.assertEqual((both["reserve_minor"], both["carried_over_minor"]), (0, 7))
        cleared = await self.call("PUT", "/financial/settings", {"reserve_minor": None})
        self.assertEqual((cleared["reserve_minor"], cleared["carried_over_minor"]), (None, 7))
        next_month = next_month_due(self.today, 1)
        with patch("app.api.v1.financial_context.local_today", return_value=next_month):
            self.assertIsNone((await self.call("GET", "/financial/settings"))["carried_over_minor"])

    async def test_people_never_see_or_change_each_others_plans(self):
        item = await self.add_bill()
        await self.call("PUT", "/financial/settings", {"reserve_minor": 500})
        self.assertEqual(await self.call("GET", "/planned-bills", user=self.other), [])
        self.assertIsNone((await self.call("GET", "/financial/settings", user=self.other))["reserve_minor"])
        self.assertEqual((await self.call("GET", "/finance/summary", user=self.other))["bills_unpaid_minor"], 0)
        for method, path, body in (
            ("PUT", "", {"amount_minor": 1}), ("DELETE", "", None),
            ("POST", "/pay", {"due_date": item["due_date"]}),
        ):
            await self.call(method, f"/planned-bills/{item['id']}{path}", body, 404, self.other)
        self.assertEqual(await self.call("GET", "/planned-bills"), [item])

    async def test_old_history_is_not_loaded_but_still_known(self):
        old = (self.today.replace(day=1) - timedelta(days=60)).isoformat()
        await self.call("POST", "/transactions", {"type": "income", "amount_minor": 5, "date": old})
        context = await self.call("GET", "/financial/context")
        self.assertTrue(context["data_quality"]["has_transactions"])
        self.assertEqual(context["spending"]["income_minor"], 0)


if __name__ == "__main__":
    unittest.main()
