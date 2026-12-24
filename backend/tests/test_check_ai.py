"""The live AI checker must flag wrong figures and must not flag right ones."""

import unittest

import httpx2
from openai import APIStatusError

from scripts.check_ai import provider_error, wrong_labels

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


class ProviderErrorTests(unittest.TestCase):
    def test_status_and_reason_are_shown_without_the_key(self):
        response = httpx2.Response(402, request=httpx2.Request("POST", "https://example.test"))
        body = {"message": "Not enough for sk-or-v1-abc123", "metadata": {"reason": "in_flight_budget_exhausted"}}
        text = provider_error(APIStatusError("x", response=response, body=body))
        self.assertIn("HTTP 402 in_flight_budget_exhausted: Not enough", text)
        self.assertNotIn("abc123", text)
        self.assertIn("ValueError", provider_error(ValueError("x")))
