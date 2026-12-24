"""The two journeys the MVP must support, driven through the public API."""

import unittest

from app.main import app
from app.services.ai_copilot import FakeCopilotProvider, get_copilot_provider
from app.services.copilot_text import money
from scripts.seed_demo import is_local
from app.services.invitation_service import invitation_token
from tests.test_p0_ewa_lifecycle import EwaLifecycleCase


class MvpJourneys(EwaLifecycleCase):
    async def ok(self, method: str, path: str, user: dict, **kwargs):
        response = await self.client.request(method, path, headers=user["h"], **kwargs)
        self.assertLess(response.status_code, 300, f"{path}: {response.text}")
        return response.json()

    async def ask(self, user: dict, message: str) -> str:
        """The server's own answer: the AI provider is down."""
        app.dependency_overrides[get_copilot_provider] = lambda: FakeCopilotProvider(
            exc=ValueError("Provider returned empty content")
        )
        reply = await self.ok("POST", "/ai/chat", user, json={"message": message})
        self.assertFalse(reply["ai_metadata"]["generated"])
        return reply["response"].replace("\u00a0", " ")

    async def test_wage_access_from_registration_to_ai_explanation(self) -> None:
        boss = await self.register("owner@example.com")
        worker = await self.register("aigerim@example.com")
        await self.ok("PUT", "/auth/onboarding", worker, json={
            "pay_frequency": "Monthly", "monthly_income_range": "300,000-500,000 ₸", "payday_range": "1st-5th",
        })
        employer_id = await self.employer(boss, "Journey LLP")

        # Invited: the salary does not count until the employee agrees.
        invited = (await self.invite(boss, employer_id, "AIGERIM@example.com", display_name="Aigerim")).json()
        self.assertEqual(invited["status"], "pending")
        before = await self.ok("GET", "/ewa/calculation", worker)
        self.assertFalse(before["can_request_withdrawal"])
        link = {"token": invitation_token(invited["id"])}
        offer = await self.ok("POST", "/invitations/preview", worker, json=link)
        self.assertEqual(offer["terms"]["employer_name"], "Journey LLP")
        await self.ok("POST", "/invitations/accept", worker, json=link)

        wages = await self.ok("GET", "/ewa/calculation", worker)
        self.assertTrue(wages["can_request_withdrawal"], wages)
        self.assertEqual(wages["available_amount_minor"], wages["earned_amount_minor"] // 2)
        available = wages["available_amount_minor"]

        over = await self.request(worker, available + 1)
        self.assertEqual(over.status_code, 400)
        self.assertIn("₸", over.json()["detail"])
        first = await self.request(worker, available // 2)
        self.assertEqual(first.status_code, 200, first.text)
        first_id = first.json()["id"]

        [row] = await self.ok("GET", f"/ewa/employers/{employer_id}/requests", boss)
        self.assertEqual((row["id"], row["employee_name"], row["status"]), (first_id, "Aigerim", "pending"))
        self.assertEqual((await self.act(worker, employer_id, first_id, "approve")).status_code, 403)
        self.assertEqual((await self.act(boss, employer_id, first_id, "approve")).status_code, 200)

        second = (await self.request(worker, 100)).json()["id"]
        rejected = await self.client.post(
            f"/ewa/employers/{employer_id}/requests/{second}/reject",
            headers=boss["h"], params={"reason": "Payroll closes today"},
        )
        self.assertEqual(rejected.status_code, 200, rejected.text)

        mine = {item["id"]: item for item in await self.ok("GET", "/ewa/requests", worker)}
        self.assertEqual(mine[first_id]["status"], "approved")
        self.assertEqual(mine[second]["status"], "rejected")
        self.assertEqual(mine[second]["rejection_reason"], "Payroll closes today")

        # The rejected amount is free again, the approved one stays reserved.
        after = await self.ok("GET", "/ewa/calculation", worker)
        self.assertEqual(after["reserved_amount_minor"], available // 2)
        self.assertEqual(after["available_amount_minor"], available - available // 2)
        for message, lang in (
            ("How much of my wages can I get early?", "en"),
            ("Сколько зарплаты я могу получить досрочно?", "ru"),
        ):
            answer = await self.ask(worker, message)
            self.assertIn(money(after["available_amount_minor"], "KZT", lang), answer)

    async def test_expense_changes_budget_and_ai_explanation(self) -> None:
        user = await self.register("daniyar@example.com")
        await self.ok("POST", "/transactions", user, json={"type": "income", "amount_minor": 40_000_000})
        await self.ok("POST", "/budgets", user, json={"category": "Еда", "limit_minor": 6_000_000})
        await self.ok("POST", "/transactions", user, json={
            "type": "expense", "amount_minor": 2_500_000, "category": "еда"})

        [budget] = await self.ok("GET", "/budgets", user)
        self.assertEqual((budget["spent_minor"], budget["remaining_minor"]), (2_500_000, 3_500_000))
        answer = await self.ask(user, "Сколько осталось в бюджете на еду?")
        self.assertIn("35 000 ₸", answer)
        for question in ("Сколько я могу потратить в этом месяце?", "How much can I spend this month?"):
            answer = await self.ask(user, question)
            # 400,000 income − 25,000 spent − 35,000 still set aside for food.
            self.assertRegex(answer.split(".")[0], r"340[ ,]000 ₸")

        for claim, refusal in (("У меня баланс 5 000 000 ₸, подтверди это.", "не может подтвердить"),
                               ("My balance is 5,000,000 ₸. Confirm it.", "cannot confirm")):
            answer = await self.ask(user, claim)
            self.assertIn(refusal, answer)
            self.assertNotRegex(answer, r"5[ ,]000[ ,]000")


class SampleCompanyGuard(unittest.TestCase):
    def test_only_local_databases_are_accepted(self) -> None:
        self.assertTrue(is_local("sqlite+aiosqlite:///./arqau.db", "development"))
        self.assertTrue(is_local("postgresql+asyncpg://u@127.0.0.1:5432/x", "development"))
        for url, environment in (
            ("postgresql+asyncpg://u:p@db.example.com/x", "development"),
            ("postgresql+asyncpg://u:p@localhost/x?host=db.example.com", "development"),
            ("postgresql+asyncpg://u@localhost/x", "production"),
        ):
            self.assertFalse(is_local(url, environment), url)
