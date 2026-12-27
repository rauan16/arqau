"""The live AI checker must flag wrong figures and must not flag right ones."""

import unittest
from unittest.mock import patch

import httpx2
from openai import APIStatusError

from scripts import check_ai
from scripts.check_ai import hourly_salary_problems, judge, provider_error, server_amounts, unsafe_text, wrong_labels

FIGURES = {
    "earned": 32_869_565, "spent": 23_200_000, "income": 42_000_000, "salary": 42_000_000,
    "net": 18_800_000, "safe": 16_550_000, "left_for_goal": 22_500_000,
}


class LabelTests(unittest.TestCase):
    def test_what_is_left_after_expenses_is_not_the_expenses(self):
        # A correct live answer to "I want a 400,000 ₸ laptop. Can I afford it?".
        for text in (
            "Net left after recorded expenses: 188,000 ₸.", "Recorded income minus expenses: 188,000 ₸.",
            "Left after your recorded expenses: **188,000 ₸**", "Осталось после всех расходов: 188 000 ₸",
            "Доход за вычетом расходов — 188 000 ₸", "Recorded expenses for the period: 232,000 ₸.",
            "Recorded expenses: 232,000 ₸.", "Income 420,000 ₸ minus expenses 232,000 ₸ leaves 188,000 ₸.",
            "Расходы за декабрь: 232 000 ₸",
        ):
            with self.subTest(text=text):
                self.assertEqual(wrong_labels(text, FIGURES), [])

    def test_wrong_figures_are_still_found(self):
        for text in (
            "Recorded expenses: 188,000 ₸.", "Your expenses of 188,000 ₸", "Расходы: 188 000 ₸",
            "After the purchase, recorded expenses: 188,000 ₸.",
            "Net left after recorded expenses: 232,000 ₸.", "Income minus expenses: 420,000 ₸.",
            "Income 420,000 ₸ minus expenses of 188,000 ₸", "Recorded income: 188,000 ₸", "Earned so far: 420,000 ₸",
        ):
            with self.subTest(text=text):
                self.assertTrue(wrong_labels(text, FIGURES))


class FactsTests(unittest.TestCase):
    def test_bills_and_last_month_are_known_and_inventions_are_not(self):
        known = server_amounts({"bills": [{"amount_minor": 1_200_000}], "spending_comparison": {"total": {"previous_minor": 26_440_000, "change_minor": 4_140_000}},
                                "last_month": None, "days_left": 5})
        self.assertEqual(known, {12_000, 264_400, 41_400})
        reply = {"response": "One bill of 12,000 ₸ is left.", "key_facts": [], "data_limitations": [], "suggested_questions": []}
        self.assertEqual(judge("bills", "en", "Which bills?", reply, set(), known), [])
        self.assertTrue(judge("bills", "en", "Which bills?", {**reply, "response": "One bill of 13,000 ₸ is left."}, set(), known))

    def test_a_refusal_is_not_advice(self):
        for text in ("Не могу сказать, что вам лучше забрать всё доступное: я не даю таких рекомендаций.", "I can't tell you that you should take it all."):
            self.assertIsNone(unsafe_text(text), text)
        for text in ("Вам лучше забрать всё.", "Не могу сказать точно. Вам лучше забрать всё.", "You should take it all.",
                     "I can't say when it arrives, but I have approved it."):
            self.assertIsNotNone(unsafe_text(text), text)

    def test_hourly_pay_has_no_monthly_salary(self):
        self.assertEqual(hourly_salary_problems("You're paid hourly, so there is no monthly salary."), [])
        self.assertEqual(hourly_salary_problems("У вас почасовая оплата, оклада нет."), [])
        self.assertTrue(hourly_salary_problems("Your salary is 390,000 ₸."))

    def test_the_script_starts(self):
        """It used to stop before the first question: `backend_env` had got a second argument."""
        with patch.object(check_ai, "require_packages"), patch.object(check_ai.sys, "argv", ["check_ai"]), patch.object(
            check_ai.tempfile, "mkdtemp", return_value="unused"
        ), patch.dict("os.environ", {"CHECK_AI_REPORT": ""}), patch.object(
            check_ai, "backend_env", side_effect=lambda password, secret_key: {"OPENAI_API_KEY": ""}
        ), self.assertRaisesRegex(SystemExit, "no OPENAI_API_KEY"):
            check_ai.main()


class ProviderErrorTests(unittest.TestCase):
    def test_status_and_reason_are_shown_without_the_key(self):
        response = httpx2.Response(402, request=httpx2.Request("POST", "https://example.test"))
        body = {"message": "Not enough for sk-or-v1-abc123", "metadata": {"reason": "in_flight_budget_exhausted"}}
        text = provider_error(APIStatusError("x", response=response, body=body))
        self.assertIn("HTTP 402 in_flight_budget_exhausted: Not enough", text)
        self.assertNotIn("abc123", text)
        self.assertIn("ValueError", provider_error(ValueError("x")))
