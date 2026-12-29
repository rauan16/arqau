"""The need until the next pay: from records to the automatic reserve."""

import random
import unittest
from datetime import date, timedelta
from unittest.mock import patch

from app.models import PlannedBill
from app.services.money_overview import Entry, reserve_advice, summarize
from app.services.pay_outlook import (
    NO_REGULAR_PAY, READY, TOO_SHORT, Flow, PayOutlook, RegularPayment, describe, find_pay, month_start,
    next_pay_date, on_day, pay_outlook, still_due,
)
from app.services.reserve_model import load_model
from tests.test_p0_ewa_lifecycle import EwaLifecycleCase

TODAY = date(2026, 9, 18)


def history(months=8, pay_day=10, today=TODAY):
    """Pay of 400,000 tenge on the 10th, rent on the 5th, food three times a month."""
    flows = []
    for back in range(months):
        first = month_start(today, -back)
        for day, tenge in ((pay_day, 400_000), (5, -120_000), (12, -30_000 - back), (19, -25_000 - back), (26, -20_000 - back)):
            when = on_day(first, day)
            if when <= today:
                flows.append(Flow(when, tenge * 100))
    return flows


class PayOutlookTests(unittest.TestCase):
    def test_finds_pay_and_what_is_due_before_it(self):
        flows = history()
        self.assertEqual(find_pay(flows, TODAY), (10, 40_000_000))
        known = describe(flows, TODAY, 20_000_000)
        self.assertEqual(known["next_pay"], date(2026, 10, 10))
        self.assertAlmostEqual(known["bills_pay"], 0.3)  # the rent of 5 October
        self.assertEqual(known["cycles"], 6)
        self.assertGreaterEqual(known["dip_last"], 0.3)

    def test_need_covers_the_rent_after_the_end_of_the_month(self):
        outlook = pay_outlook(history(), TODAY, 20_000_000)
        self.assertEqual((outlook.status, outlook.next_pay), (READY, date(2026, 10, 10)))
        self.assertGreater(outlook.need_minor, 12_000_000)
        # At most a quarter more than the worst such stretch this person has had.
        worst = describe(history(), TODAY, 0)["dip_max"] * 40_000_000
        self.assertLessEqual(outlook.need_minor, round(worst * 1.25))

    def test_says_why_there_is_no_outlook(self):
        self.assertEqual(pay_outlook([], TODAY, 0).status, TOO_SHORT)
        self.assertEqual(pay_outlook(history(2), TODAY, 0).status, TOO_SHORT)
        # Three pays are known, but only two stretches before a pay.
        since_june = [flow for flow in history(4, pay_day=28) if flow.day >= date(2026, 6, 20)]
        short = pay_outlook(since_june, TODAY, 0)
        self.assertEqual((short.status, short.next_pay, short.need_minor), (TOO_SHORT, date(2026, 9, 28), None))
        self.assertEqual(pay_outlook(history(4), TODAY, 0).status, READY)
        uneven = [Flow(f.day, f.amount * (3 if f.day.month % 2 else 1)) if f.amount > 0 else f for f in history()]
        self.assertEqual(pay_outlook(uneven, TODAY, 0).status, NO_REGULAR_PAY)

    def test_a_small_or_unknown_balance_does_not_make_the_need_smaller(self):
        needs = {pay_outlook(history(), TODAY, balance).need_minor for balance in (0, 10_000_000, 80_000_000)}
        self.assertEqual(len(needs), 1)

    def test_records_after_today_do_not_matter(self):
        later = [Flow(TODAY + timedelta(days=3), -30_000_000)]
        self.assertEqual(pay_outlook(history() + later, TODAY, 5), pay_outlook(history(), TODAY, 5))

    def test_dates(self):
        self.assertEqual(next_pay_date(31, date(2026, 2, 27)), date(2026, 2, 28))
        self.assertEqual(next_pay_date(31, date(2026, 2, 28)), date(2026, 3, 31))
        self.assertEqual(next_pay_date(10, date(2026, 12, 10)), date(2027, 1, 10))
        late = [RegularPayment(500, 31, date(2026, 1, 31))]
        self.assertEqual([still_due(late, date(2026, *d)) for d in ((2, 27), (2, 28), (3, 31))], [0, 500, 1000])

    def test_reserve_is_the_part_that_bills_and_budgets_do_not_cover(self):
        bill = PlannedBill(id="p", title="Rent", amount_minor=12_000_000, due_date=date(2026, 9, 25), due_day=25, repeats_monthly=True)
        overview = summarize([Entry("income", 40_000_000, "Salary", TODAY)], [], TODAY, [bill])
        ready = PayOutlook(READY, date(2026, 10, 10), 40_000_000, 15_000_001)
        self.assertEqual(reserve_advice(ready, overview, [bill]).reserve_minor, 3_010_000)
        enough = PayOutlook(READY, date(2026, 10, 10), 40_000_000, 1)
        self.assertEqual(reserve_advice(enough, overview, [bill]).reserve_minor, 0)
        self.assertIsNone(reserve_advice(PayOutlook(TOO_SHORT), overview, [bill]).reserve_minor)

    def test_a_bill_the_records_do_not_show_is_still_counted(self):
        new = PlannedBill(id="n", title="Course", amount_minor=9_000_000, due_date=date(2026, 10, 3), due_day=3, repeats_monthly=False)
        overview = summarize([Entry("income", 40_000_000, "Salary", TODAY)], [], TODAY, [new])
        self.assertEqual(overview.bills_minor, 0)  # next month's, so the month does not see it
        ready = PayOutlook(READY, date(2026, 10, 10), 40_000_000, 1_000_000)
        self.assertEqual(reserve_advice(ready, overview, [new]).reserve_minor, 9_000_000)

    def test_same_numbers_as_the_benchmark(self):
        try:
            import numpy as np
            import pandas  # noqa: F401
        except ImportError:
            self.skipTest("requirements-research.txt is not installed")
        from scripts import benchmark_real as real

        rng = random.Random(5)
        flows = []
        for back in range(20):
            first = month_start(date(1998, 6, 1), -back)
            flows += [Flow(on_day(first, 11 + rng.randrange(3)), 9000.0 + rng.randrange(900)),
                      Flow(on_day(first, 31), -2500.0), Flow(on_day(first, 6), -700.0)]
            flows += [Flow(on_day(first, rng.randrange(1, 32)), -float(rng.randrange(50, 1500))) for _ in range(5)]
        flows.sort(key=lambda flow: flow.day)
        rows = real.replay((3, np.array([f.day for f in flows], dtype="datetime64[D]"),
                            np.array([f.amount for f in flows]), np.zeros(len(flows), dtype=bool)))
        self.assertGreater(len(rows), 5)
        for row in rows:
            known = describe(flows, row["day"].astype(object), row["balance"], smallest=100)
            if row["dips"] < 3:
                continue
            self.assertEqual(known["ahead"], row["ahead"])
            for name in load_model()["features"][1:]:
                self.assertAlmostEqual(known[name], row[name] / row["pay"], places=6, msg=name)


class AutomaticReserveApiTests(EwaLifecycleCase):
    async def asyncSetUp(self) -> None:
        await super().asyncSetUp()
        self.user = await self.register("reserve@example.com")
        for place in ("app.api.v1.finance", "app.api.v1.financial_context", "app.services.financial_context_service"):
            clock = patch(f"{place}.local_today", return_value=TODAY)
            clock.start()
            self.addCleanup(clock.stop)

    async def call(self, method, path, body=None):
        response = await self.client.request(method, path, json=body, headers=self.user["h"])
        self.assertLess(response.status_code, 300, response.text)
        return response.json()

    async def record(self, flows):
        for flow in flows:
            await self.call("POST", "/transactions", {
                "type": "income" if flow.amount > 0 else "expense", "amount_minor": abs(flow.amount), "date": flow.day.isoformat(),
            })

    async def test_automatic_reserve_reaches_every_surface(self):
        await self.record(history(4))
        before = await self.call("GET", "/finance/summary")
        advice = await self.call("GET", "/finance/reserve-advice")
        self.assertEqual((advice["status"], advice["next_pay"]), ("ready", "2026-10-10"))
        self.assertGreater(advice["reserve_minor"], 0)
        self.assertIsNone(before["reserve_minor"])

        settings = await self.call("PUT", "/financial/settings", {"reserve_auto": True})
        self.assertTrue(settings["reserve_auto"])
        after = await self.call("GET", "/finance/summary")
        self.assertEqual(after["reserve_minor"], advice["reserve_minor"])
        self.assertEqual(after["safe_to_spend_minor"], advice["safe_to_spend_minor"])
        self.assertEqual(after["safe_to_spend_minor"], before["safe_to_spend_minor"] - advice["reserve_minor"])
        context = await self.call("GET", "/financial/context")
        self.assertEqual(context["spending"]["reserve_minor"], advice["reserve_minor"])
        purchase = await self.call("POST", "/financial/purchase-analysis", {"amount_minor": after["safe_to_spend_minor"] + 100})
        self.assertEqual(purchase["verdict"], "uses_reserve")

        # The advice does not feed on itself, and a typed reserve ends the automatic one.
        self.assertEqual(await self.call("GET", "/finance/reserve-advice"), advice)
        typed = await self.call("PUT", "/financial/settings", {"reserve_minor": 500})
        self.assertEqual((typed["reserve_auto"], typed["reserve_minor"]), (False, 500))
        self.assertEqual((await self.call("GET", "/finance/summary"))["reserve_minor"], 500)

    async def test_without_history_the_typed_reserve_stays(self):
        await self.call("PUT", "/financial/settings", {"reserve_minor": 700, "reserve_auto": True})
        self.assertEqual((await self.call("GET", "/finance/reserve-advice"))["status"], "too_short")
        self.assertEqual((await self.call("GET", "/finance/summary"))["reserve_minor"], 700)
