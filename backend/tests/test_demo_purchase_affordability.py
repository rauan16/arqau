"""Regression tests for server-side demo purchase affordability."""

from __future__ import annotations

from dataclasses import asdict
from datetime import date, timedelta
import unittest

from app.api.v1.demo_ai import (
    _build_demo_authoritative_facts,
    _build_demo_fallback_answer,
    _is_available_funds_question,
    demo_chat_endpoint,
)
from app.core.rate_limit import get_provider_limiter
from app.schemas.ai import ChatRequest
from app.services.ai_copilot import (
    FALLBACK_NOT_CONFIGURED,
    FakeCopilotProvider,
    authoritative_numeric_values,
    extract_hypothetical_amount_minor,
    find_unsupported_amount,
    is_purchase_affordability_question,
    sanitize_provider_payload,
)
from app.services.demo_financial_context import (
    build_demo_financial_context,
    build_demo_sanitized_input,
    evaluate_demo_affordability,
    evaluate_demo_purchase_affordability,
)


class DemoSnapshotDateTests(unittest.TestCase):
    def test_demo_snapshot_dates_follow_the_current_pay_cycle(self) -> None:
        today = date.today()
        current_month_payday = today.replace(day=16)
        if today >= current_month_payday:
            expected_start = current_month_payday
        else:
            expected_start = (today.replace(day=1) - timedelta(days=1)).replace(day=16)
        next_payday = expected_start + timedelta(days=30)

        context = build_demo_financial_context()
        facts = _build_demo_authoritative_facts("en")

        self.assertEqual(context.payday_date, expected_start.isoformat())
        self.assertEqual(context.pay_period_end, (expected_start + timedelta(days=29)).isoformat())
        self.assertEqual(context.calculation_date, today.isoformat())
        self.assertEqual(context.days_to_payday, (next_payday - today).days)
        self.assertEqual(facts.calculation_date, context.calculation_date)
        self.assertEqual(facts.pay_period_end, context.pay_period_end)
        self.assertTrue(all(date.fromisoformat(bill["due_date"]) > today for bill in context.upcoming_bills))


    def test_snapshot_refreshes_when_the_process_crosses_a_payday(self) -> None:
        before_payday = build_demo_financial_context(date(2027, 1, 10))
        on_next_cycle = build_demo_financial_context(date(2027, 1, 16))

        self.assertEqual(before_payday.payday_date, "2026-12-16")
        self.assertEqual(before_payday.calculation_date, "2027-01-10")
        self.assertEqual(before_payday.days_to_payday, 5)
        self.assertEqual(on_next_cycle.payday_date, "2027-01-16")
        self.assertEqual(on_next_cycle.calculation_date, "2027-01-16")
        self.assertEqual(on_next_cycle.days_to_payday, 30)

    def test_public_demo_has_no_ewa_capacity_without_an_employer_policy(self) -> None:
        context = build_demo_financial_context()
        result = evaluate_demo_affordability(50_000)
        provider_input = build_demo_sanitized_input()

        self.assertEqual(context.available_amount, 0)
        self.assertEqual(context.salary_amount, 187_400)
        self.assertEqual(context.earned_amount, 187_400)
        self.assertEqual(context.income_amount, 187_400)
        self.assertEqual(context.expense_amount, 81_000)
        self.assertEqual(context.net_amount, 106_400)
        self.assertEqual(context.reserve_saved, 49_000)
        self.assertEqual(context.upcoming_bills_unpaid_total, 57_400)
        self.assertEqual(context.reserve_remaining, 11_000)
        self.assertAlmostEqual(context.reserve_progress, 49_000 / 60_000)
        self.assertFalse(result.requestable)
        self.assertEqual(result.remaining_available, 0)
        self.assertEqual(provider_input["available_amount_minor"], 0)
        self.assertEqual(provider_input["total_spending_minor"], 8_100_000)
        self.assertEqual(provider_input["transaction_count"], 3)
        self.assertFalse(provider_input["eligible"])
        self.assertIn("NO_EWA_POLICY", provider_input["eligibility_reasons"])
        self.assertEqual(provider_input["pay_period_end"], context.pay_period_end)
        self.assertEqual(provider_input["calculation_date"], context.calculation_date)
        self.assertEqual(provider_input["income_amount_minor"], 18_740_000)
        self.assertEqual(provider_input["net_amount_minor"], 10_640_000)
        self.assertEqual(provider_input["expense_amount_minor"], 8_100_000)
        self.assertEqual(provider_input["period_net_surplus_minor"], 10_640_000)
        self.assertEqual(provider_input["reserve_available_after_bills_minor"], 4_900_000)
        self.assertEqual(provider_input["reserve_shortfall_minor"], 1_100_000)
        self.assertIn("ewa_policy", provider_input["missing_data"])
        self.assertEqual(evaluate_demo_purchase_affordability().purchase_headroom_minor, 0)
        authoritative = _build_demo_authoritative_facts("en")
        self.assertEqual(authoritative.income_amount_minor, 18_740_000)
        self.assertEqual(authoritative.net_amount_minor, 10_640_000)
        self.assertEqual(authoritative.expense_amount_minor, 8_100_000)
        self.assertEqual(authoritative.period_net_surplus_minor, 10_640_000)
        self.assertEqual(authoritative.reserve_available_after_bills_minor, 4_900_000)
        self.assertEqual(authoritative.reserve_shortfall_minor, 1_100_000)
        self.assertIn("ewa_policy", authoritative.missing_data)


class DemoPurchaseAffordabilityCalculationTests(unittest.TestCase):
    def test_general_financial_questions_are_not_misclassified_as_purchases(self) -> None:
        self.assertFalse(
            is_purchase_affordability_question(
                "What do I spend the most money on?"
            )
        )
        self.assertFalse(
            is_purchase_affordability_question(
                "How much have I earned this month?"
            )
        )
        self.assertTrue(
            is_purchase_affordability_question(
                "How much can I spend right now?"
            )
        )

    def test_available_funds_question_is_classified_separately_from_ewa(self) -> None:
        self.assertTrue(
            _is_available_funds_question("How much money do I have available?")
        )
        self.assertTrue(
            _is_available_funds_question("What's my available balance?")
        )
        self.assertTrue(
            _is_available_funds_question("Сколько денег у меня доступно?")
        )
        self.assertFalse(
            _is_available_funds_question("Can I withdraw 20,000 KZT?")
        )
        self.assertFalse(
            _is_available_funds_question("What do I spend the most money on?")
        )

    def test_spend_amount_is_extracted_for_remaining_balance_scenario(self) -> None:
        self.assertEqual(
            extract_hypothetical_amount_minor(
                "How much will I have left if I spend 10,000 KZT?"
            ),
            1_000_000,
        )
        self.assertEqual(
            extract_hypothetical_amount_minor(
                "Сколько останется, если я потрачу 10 000 ₸?"
            ),
            1_000_000,
        )

    def test_macbook_price_uses_period_flow_bills_and_reserve(self) -> None:
        result = evaluate_demo_purchase_affordability(50_000_000)

        self.assertEqual(result.purchase_amount_minor, 50_000_000)
        self.assertEqual(result.period_surplus_minor, 10_640_000)
        self.assertEqual(result.upcoming_bills_unpaid_minor, 5_740_000)
        self.assertEqual(result.amount_after_bills_minor, 4_900_000)
        self.assertEqual(result.reserve_target_minor, 6_000_000)
        self.assertEqual(result.purchase_headroom_minor, 0)
        self.assertEqual(result.shortfall_minor, 50_000_000)
        self.assertEqual(
            result.remaining_after_purchase_and_bills_minor, -45_100_000
        )
        self.assertFalse(result.fits_period_buffer)
        self.assertFalse(result.bank_balance_confirmed)

    def test_positive_purchase_does_not_fit_when_headroom_is_zero(self) -> None:
        result = evaluate_demo_purchase_affordability(1)

        self.assertFalse(result.fits_period_buffer)
        self.assertEqual(result.shortfall_minor, 1)

    def test_purchase_fallback_reports_no_headroom(self) -> None:
        analysis = asdict(evaluate_demo_purchase_affordability(1_000_000))
        response = _build_demo_fallback_answer(
            _build_demo_authoritative_facts("en"),
            "en",
            FALLBACK_NOT_CONFIGURED,
            purchase_analysis=analysis,
        )

        self.assertIn("does not fit", response.response)
        self.assertIn("10,000 KZT", response.response)

    def test_purchase_headroom_is_available_without_a_price(self) -> None:
        result = evaluate_demo_purchase_affordability()

        self.assertIsNone(result.purchase_amount_minor)
        self.assertEqual(result.purchase_headroom_minor, 0)
        self.assertIsNone(result.fits_period_buffer)
        self.assertIsNone(result.shortfall_minor)

    def test_invalid_purchase_amount_is_rejected(self) -> None:
        for amount in (0, -100, True, 1.5):
            with self.subTest(amount=amount):
                with self.assertRaises(ValueError):
                    evaluate_demo_purchase_affordability(amount)  # type: ignore[arg-type]

    def test_purchase_values_are_allowlisted_for_provider_output(self) -> None:
        analysis = asdict(evaluate_demo_purchase_affordability(50_000_000))
        payload = sanitize_provider_payload(
            build_demo_sanitized_input(purchase_analysis=analysis)
        )
        self.assertEqual(payload["purchase_analysis"], analysis)

        allowed = authoritative_numeric_values(
            _build_demo_authoritative_facts("en"),
            additional_facts=analysis,
        )
        for amount in (
            "500,000 KZT",
            "106,400 KZT",
            "57,400 KZT",
            "49,000 KZT",
            "60,000 KZT",
            "11,000 KZT",
        ):
            with self.subTest(amount=amount):
                self.assertIsNone(find_unsupported_amount(amount, allowed))


class DemoPurchaseAffordabilityChatTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self) -> None:
        get_provider_limiter().reset()

    async def asyncTearDown(self) -> None:
        get_provider_limiter().reset()

    async def test_demo_chat_passes_server_purchase_analysis_to_ai(self) -> None:
        provider = FakeCopilotProvider(
            response={
                "response": (
                    "No, not from the demo period-flow buffer alone: a 500,000 KZT "
                    "purchase exceeds the 0 KZT headroom after unpaid bills and "
                    "the 60,000 KZT reserve by 500,000 KZT. The 106,400 KZT period "
                    "net result minus 57,400 KZT in bills leaves 49,000 KZT. Actual "
                    "bank savings are unknown."
                ),
                "key_facts": [],
                "data_limitations": [
                    "Actual bank balance and savings are not confirmed."
                ],
                "suggested_questions": [],
            }
        )

        response = await demo_chat_endpoint(
            ChatRequest(message="Can I afford to buy a MacBook for 500,000 KZT?"),
            provider,
            None,
        )

        self.assertTrue(response.ai_metadata.generated)
        self.assertFalse(response.ai_metadata.fallback_used)
        self.assertIn("purchase_analysis", provider.last_payload)
        self.assertEqual(
            provider.last_payload["purchase_analysis"]["purchase_amount_minor"],
            50_000_000,
        )
        self.assertEqual(
            provider.last_payload["purchase_analysis"]["purchase_headroom_minor"],
            0,
        )
        self.assertIn("500,000 KZT", response.response)

    async def test_available_funds_question_gets_focused_deterministic_answer(self) -> None:
        response = await demo_chat_endpoint(
            ChatRequest(message="How much money do I have available?"),
            FakeCopilotProvider(),
            None,
        )

        self.assertTrue(response.ai_metadata.fallback_used)
        self.assertFalse(response.ai_metadata.generated)
        self.assertIn("no planning headroom remains", response.response.lower())
        self.assertIn("57,400 KZT", response.response)
        self.assertIn("49,000 KZT", response.response)
        self.assertIn("Planning headroom after bills and reserve: 0 KZT", response.key_facts[0].text)
        self.assertIn("Available EWA is **0 KZT**", response.response)
        self.assertIn("actual bank balance", response.response.lower())
        self.assertNotIn("Major expense categories", response.response)
        self.assertEqual(
            response.key_facts[0].text,
            "Planning headroom after bills and reserve: 0 KZT.",
        )

    async def test_available_funds_question_supports_russian(self) -> None:
        response = await demo_chat_endpoint(
            ChatRequest(message="Сколько денег у меня доступно?"),
            FakeCopilotProvider(),
            None,
        )

        self.assertTrue(response.ai_metadata.fallback_used)
        self.assertIn("свободного запаса для дополнительных трат не остается", response.response)
        self.assertIn("49 000 ₸", response.response)
        self.assertIn("Свободный запас после счетов и целевого резерва: 0 ₸", response.key_facts[0].text)
        self.assertIn("Доступная сумма EWA — **0 ₸**", response.response)
        self.assertIn("банковский баланс", response.response.lower())

    def test_purchase_fallback_avoids_unrelated_ewa_information(self) -> None:
        analysis = asdict(evaluate_demo_purchase_affordability(50_000_000))
        response = _build_demo_fallback_answer(
            _build_demo_authoritative_facts("en"),
            "en",
            FALLBACK_NOT_CONFIGURED,
            purchase_analysis=analysis,
        )

        self.assertIn("500,000 KZT", response.response)
        self.assertIn("500,000 KZT", response.response)
        self.assertIn("49,000 KZT", response.response)
        self.assertIn(
            "bank balance and savings are unknown",
            response.data_limitations[0],
        )
        self.assertNotIn("EWA", response.response)


class DemoFinancialOverviewFallbackTests(unittest.TestCase):
    def test_reserve_summary_reports_shortfall_after_unpaid_bills(self) -> None:
        for locale in ("en", "ru"):
            with self.subTest(locale=locale):
                response = _build_demo_fallback_answer(
                    _build_demo_authoritative_facts(locale),
                    locale,
                    FALLBACK_NOT_CONFIGURED,
                )

                self.assertNotIn("100%", response.response)
                if locale == "en":
                    self.assertIn("the amount remaining after bills is 11000 KZT below the reserve target", response.response)
                    self.assertIn("the calculated remainder is 49000 KZT", response.response)
                    self.assertIn("which is 11000 KZT below the reserve target", response.response)
                else:
                    self.assertIn("остаток после счетов ниже целевого резерва на 11000 ₸", response.response)
                    self.assertIn("расчетный остаток составляет 49000 ₸", response.response)
                    self.assertIn("что на 11000 ₸ ниже целевого резерва", response.response)

                self.assertIn(
                    "Reserve progress is based on income after recorded expenses and unpaid bills, not confirmed savings.",
                    response.data_limitations,
                )


if __name__ == "__main__":
    unittest.main()
