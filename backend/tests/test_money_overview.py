"""Budgets, monthly figures and purchase scenarios (findings S5, F1, F8)."""

import unittest
from datetime import date, datetime, timedelta

from app.models import Budget
from app.services.money_overview import (
    Entry,
    analyze_purchase,
    budget_window,
    summarize,
)
from tests.test_p0_ewa_lifecycle import EwaLifecycleCase

DAY = date(2026, 2, 15)  # Sunday


def budget(category="Food", limit=50_000, period="monthly", id="b1"):
    return Budget(id=id, user_id="u", category=category, limit_minor=limit, period=period)


class MoneyOverviewUnitTests(unittest.TestCase):
    def test_month_and_week_boundaries(self):
        entries = [
            Entry("expense", 1, "Food", date(2026, 1, 31)),
            Entry("expense", 10, "food ", date(2026, 2, 1)),
            Entry("expense", 100, "FOOD", date(2026, 2, 9)),  # Monday
            Entry("expense", 1000, "Food", date(2026, 2, 15)),
            Entry("expense", 10_000, "Food", date(2026, 2, 28)),
            Entry("expense", 100_000, "Food", date(2026, 3, 1)),
        ]
        monthly = summarize(entries, [budget()], DAY)
        weekly = summarize(entries, [budget(period="weekly")], DAY)
        self.assertEqual(monthly.budgets[0].spent_minor, 11_110)
        self.assertEqual(monthly.expense_minor, 11_110)
        self.assertEqual(len(monthly.categories), 1)
        self.assertEqual(weekly.budgets[0].spent_minor, 1_100)
        self.assertEqual(budget_window("weekly", DAY), (date(2026, 2, 9), date(2026, 2, 16)))

    def test_december_rolls_into_next_year(self):
        overview = summarize([], [], date(2026, 12, 31))
        self.assertEqual(overview.period_end, date(2026, 12, 31))
        self.assertEqual(overview.days_left, 1)

    def test_safe_to_spend_keeps_unspent_budgets_aside(self):
        overview = summarize(
            [Entry("income", 300_000, "Salary", DAY), Entry("expense", 20_000, "Food", DAY)],
            [budget()],
            DAY,
        )
        self.assertEqual(overview.set_aside_minor, 30_000)
        self.assertEqual(overview.safe_to_spend_minor, 250_000)
        self.assertEqual(overview.days_left, 14)
        self.assertEqual(overview.safe_to_spend_per_day_minor, 250_000 // 14)

    def test_safe_to_spend_is_unknown_without_income(self):
        overview = summarize([Entry("expense", 20_000, "Food", DAY)], [budget()], DAY)
        self.assertIsNone(overview.safe_to_spend_minor)
        self.assertEqual(analyze_purchase(overview, 1)["outcome"], "no_income_recorded")

    def test_purchase_outcomes(self):
        overview = summarize([Entry("income", 100_000, "Salary", DAY)], [budget()], DAY)
        self.assertEqual(analyze_purchase(overview, 50_000)["outcome"], "fits")
        uses = analyze_purchase(overview, 60_000)
        self.assertEqual((uses["outcome"], uses["shortfall_minor"]), ("uses_budgets", 10_000))
        self.assertEqual(analyze_purchase(overview, 100_001)["outcome"], "exceeds_income")
        # A budgeted category uses the money already set aside for it.
        food = analyze_purchase(overview, 60_000, "food")
        self.assertEqual(food["outcome"], "fits")
        self.assertEqual(food["safe_to_spend_after_minor"], 40_000)
        self.assertEqual(food["category_budget_remaining_after_minor"], -10_000)
        self.assertIsNone(food["unbudgeted_category"])
        cars = analyze_purchase(overview, 10_000, " Cars ")
        self.assertEqual((cars["category"], cars["unbudgeted_category"]), (None, "Cars"))


class FinanceApiTests(EwaLifecycleCase):
    async def asyncSetUp(self) -> None:
        await super().asyncSetUp()
        self.user = await self.register("money@example.com")
        self.h = self.user["h"]

    async def post(self, path, body, expected=200):
        response = await self.client.post(path, json=body, headers=self.h)
        self.assertEqual(response.status_code, expected, response.text)
        return response.json()

    async def put(self, path, body, expected=200):
        response = await self.client.put(path, json=body, headers=self.h)
        self.assertEqual(response.status_code, expected, response.text)
        return response.json()

    async def get(self, path):
        response = await self.client.get(path, headers=self.h)
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    async def test_updates_cannot_touch_ownership_or_computed_fields(self):
        tx = await self.post("/transactions", {"type": "expense", "amount_minor": 100, "category": "Food"})
        item = await self.post("/budgets", {"category": "Food", "limit_minor": 1000})
        goal = await self.post("/goals", {"title": "Trip", "target_minor": 1000})
        for path in (f"/transactions/{tx['id']}", f"/budgets/{item['id']}", f"/goals/{goal['id']}"):
            for field, value in (("user_id", "victim"), ("id", "x"), ("spent_minor", 0), ("progress_pct", 100)):
                with self.subTest(path=path, field=field):
                    await self.put(path, {field: value}, 422)
        self.assertEqual((await self.get("/budgets"))[0]["user_id"], self.user["id"])

    async def test_invalid_amounts_and_types_are_rejected(self):
        for amount in (0, -1, True, 1.5, "100", 2**31, None):
            with self.subTest(amount=amount):
                await self.post("/transactions", {"type": "expense", "amount_minor": amount}, 422)
                await self.post("/budgets", {"category": "Food", "limit_minor": amount}, 422)
                await self.post("/goals", {"title": "Trip", "target_minor": amount}, 422)
        await self.post("/transactions", {"type": "gift", "amount_minor": 1}, 422)
        await self.post("/budgets", {"category": "  ", "limit_minor": 1}, 422)
        tx = await self.post("/transactions", {"type": "expense", "amount_minor": 100})
        await self.put(f"/transactions/{tx['id']}", {"amount_minor": None}, 422)
        await self.put(f"/transactions/{tx['id']}", {"amount_minor": -5}, 422)

    async def test_transaction_dates(self):
        now = datetime.utcnow().date()
        await self.post("/transactions", {"type": "expense", "amount_minor": 1, "date": "soon"}, 422)
        await self.post(
            "/transactions",
            {"type": "expense", "amount_minor": 1, "date": (now + timedelta(days=5)).isoformat()},
            422,
        )
        old = (now.replace(day=1) - timedelta(days=1)).isoformat()
        await self.post("/transactions", {"type": "expense", "amount_minor": 700, "category": "Food", "date": old})
        await self.post("/budgets", {"category": "Food", "limit_minor": 1000})
        self.assertEqual((await self.get("/budgets"))[0]["spent_minor"], 0)
        summary = await self.get("/finance/summary")
        self.assertEqual((summary["total_expense_minor"], summary["month_expense_minor"]), (700, 0))

    async def test_duplicate_category_budget_conflicts(self):
        await self.post("/budgets", {"category": "Food", "limit_minor": 1000})
        await self.post("/budgets", {"category": " food ", "limit_minor": 1000}, 409)
        other = await self.post("/budgets", {"category": "Rent", "limit_minor": 1000})
        await self.put(f"/budgets/{other['id']}", {"category": "FOOD"}, 409)
        self.assertEqual((await self.put(f"/budgets/{other['id']}", {"limit_minor": 5}))["limit_minor"], 5)
        self.assertEqual(sorted(b["category"] for b in await self.get("/budgets")), ["Food", "Rent"])

    async def test_goal_contributions_add_up(self):
        goal = await self.post("/goals", {"title": "Trip", "target_minor": 1000, "current_minor": 100})
        await self.put(f"/goals/{goal['id']}", {"add_minor": 200})
        updated = await self.put(f"/goals/{goal['id']}", {"add_minor": 200})
        self.assertEqual((updated["current_minor"], updated["progress_pct"]), (500, 50))
        await self.put(f"/goals/{goal['id']}", {"add_minor": 1, "current_minor": 1}, 422)
        await self.put(f"/goals/{goal['id']}", {"add_minor": 2**31 - 1}, 400)

    async def test_every_surface_reports_the_same_budget_spend(self):
        await self.post("/transactions", {"type": "income", "amount_minor": 300_000})
        tx = await self.post("/transactions", {"type": "expense", "amount_minor": 20_000, "category": "food"})
        await self.post("/budgets", {"category": "Food", "limit_minor": 50_000})
        await self.put(f"/transactions/{tx['id']}", {"amount_minor": 30_000})

        listed = (await self.get("/budgets"))[0]
        context = await self.get("/financial/context")
        summary = await self.get("/finance/summary")
        self.assertEqual((listed["spent_minor"], listed["remaining_minor"]), (30_000, 20_000))
        self.assertEqual(context["budget"]["spent_minor"], 30_000)
        self.assertEqual(context["budget"]["items"][0]["remaining_minor"], 20_000)
        self.assertEqual(context["spending"]["total_spending_minor"], summary["month_expense_minor"])
        self.assertEqual(context["spending"]["safe_to_spend_minor"], 250_000)
        self.assertEqual(summary["safe_to_spend_minor"], 250_000)

        before = await self.get("/finance/summary")
        purchase = await self.post("/financial/purchase-analysis", {"amount_minor": 260_000})
        self.assertEqual((purchase["outcome"], purchase["shortfall_minor"]), ("uses_budgets", 10_000))
        self.assertEqual(await self.get("/finance/summary"), before)
        await self.post("/financial/purchase-analysis", {"amount_minor": 0}, 422)

    async def test_out_of_range_queries_are_rejected_not_500(self):
        for path in (
            "/financial/context?calculation_date=9999-12-31",
            "/transactions?limit=-1",
            "/transactions?limit=100000",
        ):
            response = await self.client.get(path, headers=self.h)
            self.assertEqual(response.status_code, 422, path)
