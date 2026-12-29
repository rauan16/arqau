"""A bank statement in CSV: how it is read, what is added and what is refused."""

import unittest
from collections import Counter
from datetime import date

from app.services.pay_outlook import READY, Flow, pay_outlook
from app.services.statement import (
    MAX_ROWS, NO_COLUMNS, NO_DIRECTION, NO_ROWS, TOO_MANY_ROWS, Row, StatementError, find_bills, parse_amount,
    read_statement, sample_statement, without_known,
)
from tests.test_demo import DemoCase, day

TODAY = date(2027, 1, 13)


def read(*lines):
    return read_statement("\n".join(lines), TODAY)


class ReadingTests(unittest.TestCase):
    def test_amounts(self):
        for text, minor in {
            "1 234,56": 123_456, "1\u00a0234.5": 123_450, "-1,234.56": -123_456, "1.234,56": 123_456, "12,000": 1_200_000,
            "\u22125 000 ₸": -500_000, "+385000": 38_500_000, "(250.00)": -25_000, "4 500,00 KZT": 450_000, "0.07": 7,
            "": None, "n/a": None, "12 apples": None, "1e5": None,
        }.items():
            with self.subTest(text=text):
                self.assertEqual(parse_amount(text), minor)

    def test_russian_file_with_a_heading_and_a_balance(self):
        found = read(
            "Выписка по счёту;;;", "Период: январь;;;", "Дата операции;Сумма, KZT;Детали;Остаток",
            '12.01.2027;-4 500,00;"Кофе; центр";95 500,00', "10.01.2027;+100 000,00;Зарплата;100 000,00", ";;;", "итого;1;;",
        )
        self.assertEqual(found.rows, [Row(date(2027, 1, 12), -450_000, "Кофе; центр"), Row(date(2027, 1, 10), 10_000_000, "Зарплата")])
        self.assertEqual((found.skipped, found.balance_minor), (1, 9_550_000))  # the newest one is on top

    def test_separate_columns_for_money_in_and_out(self):
        found = read("Date,Description,Debit,Credit", "2027-01-10,Pay,,3000.00", "2027-01-11,Shop,25.50,", "2027-01-11,Zero,0,0")
        self.assertEqual([row.amount_minor for row in found.rows], [300_000, -2_550])
        self.assertEqual(found.skipped, 1)

    def test_the_type_column_gives_the_sign(self):
        found = read("Date\tType\tAmount", "2027-01-10\tIncome\t300", "2027-01-11\tPurchase\t20")
        self.assertEqual([row.amount_minor for row in found.rows], [30_000, -2_000])

    def test_day_and_month_order_is_taken_from_the_whole_file(self):
        american = read("Date,Amount", "01/02/2027,-5", "12/25/2026,-6")
        self.assertEqual([row.day for row in american.rows], [date(2027, 1, 2), date(2026, 12, 25)])
        self.assertEqual(read("Date,Amount", "02/01/2027,-5").rows[0].day, date(2027, 1, 2))

    def test_what_is_not_certain_is_refused(self):
        for reason, lines in {
            NO_COLUMNS: ("hello", "world"),
            NO_DIRECTION: ("Date,Amount", "2027-01-10,300", "2027-01-11,20"),
            NO_ROWS: ("Date,Amount", "2027-01-14,-300", "2027-02-30,-5", "2027-01-11,-99999999999"),
            TOO_MANY_ROWS: ("Date,Amount", *["2027-01-10,-3"] * (MAX_ROWS + 1)),
        }.items():
            with self.subTest(reason=reason), self.assertRaisesRegex(StatementError, reason.split(".")[0]):
                read(*lines)

    def test_known_records_are_left_out_one_for_one(self):
        coffee, other = Row(TODAY, -900), Row(TODAY, -901)
        self.assertEqual(without_known([coffee, coffee, other], Counter({(TODAY, -900): 1})), [coffee, other])

    def test_an_old_balance_is_not_used(self):
        self.assertIsNone(read("Date,Amount,Balance", "2026-12-30,-5,700").balance_now(TODAY))
        self.assertEqual(read("Date,Amount,Balance", "2026-12-31,-5,700").balance_now(TODAY), 70_000)
        self.assertIsNone(read("Date,Amount,Balance", "2027-01-02,-5,-700").balance_now(TODAY))


class ExampleTests(unittest.TestCase):
    def test_the_example_works_on_every_day_of_the_year(self):
        for number in range(0, 366):
            today = date.fromordinal(date(2026, 12, 20).toordinal() + number)
            for language in ("en", "ru"):
                content = sample_statement(today, language)
                found = read_statement(content, today)
                total = 0
                for line, row in zip(content.splitlines()[1:], found.rows):
                    total = int(line.rsplit(";", 1)[1])
                    self.assertGreaterEqual(total, 0, today)
                self.assertEqual((found.skipped, found.balance_minor), (0, total * 100))
                self.assertLess(len(content.encode()), 20_000)
            outlook = pay_outlook([Flow(row.day, row.amount_minor) for row in found.rows], today, found.balance_minor)
            self.assertEqual((outlook.status, outlook.next_pay.day), (READY, 10), today)
            titles = {bill.title for bill in find_bills(found.rows, today)}
            self.assertLessEqual({"Аренда квартиры", "Платёж по рассрочке", "Интернет", "Мобильная связь"}, titles, today)


class ImportApiTests(DemoCase):
    async def test_own_records_stay_and_nothing_is_added_twice(self):
        user = (await self.register("statement@example.com"))["h"]
        other = (await self.register("other@example.com"))["h"]
        with day(TODAY):
            content = (await self.get(user, "/finance/statement/example"))["content"]
            rent = await self.post(user, "/transactions", type="expense", amount_minor=14_000_000, date="2027-01-05", category="My rent")
            seen = await self.post(user, "/finance/statement/preview", content=content)
            self.assertEqual((seen["duplicates"], seen["new"]), (1, seen["found"] - 1))
            self.assertEqual((seen["replaces"], seen["pay_status"], seen["next_pay"]), (False, "ready", "2027-02-10"))
            self.assertEqual(len(await self.get(user, "/transactions?limit=500")), 1)  # looking adds nothing

            chosen = [bill["amount_minor"] for bill in seen["bills"] if bill["title"] == "Internet"]
            added = await self.post(user, "/finance/statement/import", content=content, bills=chosen, use_balance=True)
            self.assertEqual(added, {"added": seen["new"], "duplicates": 1, "bills": 1})
            records = await self.get(user, "/transactions?limit=500")
            self.assertEqual(len(records), seen["found"])
            self.assertIn((rent["id"], "My rent"), [(item["id"], item["category"]) for item in records])
            summary = await self.get(user, "/finance/summary")
            self.assertEqual(summary["month_net_minor"] + summary["carried_over_minor"], seen["balance_minor"])
            [bill] = await self.get(user, "/planned-bills")
            self.assertEqual((bill["title"], bill["due_date"]), ("Internet", "2027-01-20"))

            again = await self.post(user, "/finance/statement/import", content=content, bills=chosen, use_balance=True)
            self.assertEqual((again["added"], again["bills"]), (0, 0))
            self.assertEqual(await self.get(user, "/finance/summary"), summary)
            self.assertEqual((await self.get(user, "/finance/reserve-advice"))["status"], "ready")
            self.assertEqual(await self.get(other, "/transactions"), [])

    async def test_the_demo_swaps_its_records_and_only_its_own(self):
        real = (await self.register("real@example.com"))["h"]
        with day(TODAY):
            await self.post(real, "/transactions", type="expense", amount_minor=500, date="2027-01-05")
            demo, second = await self.enter(language="ru"), await self.enter()
            untouched = await self.get(second, "/finance/summary")
            content = (await self.get(demo, "/finance/statement/example?language=ru"))["content"]
            seen = await self.post(demo, "/finance/statement/preview", content=content)
            self.assertEqual((seen["replaces"], seen["duplicates"]), (True, 0))
            for _ in range(2):
                await self.post(demo, "/finance/statement/import", content=content, use_balance=True,
                                bills=[bill["amount_minor"] for bill in seen["bills"]])
                self.assertEqual(len(await self.get(demo, "/transactions?limit=500")), seen["found"])
                self.assertEqual(len(await self.get(demo, "/planned-bills")), len(seen["bills"]))
            self.assertEqual(len(await self.get(demo, "/goals")), 1)
            await self.client.put("/financial/settings", headers=demo, json={"reserve_auto": True})
            summary, advice = await self.get(demo, "/finance/summary"), await self.get(demo, "/finance/reserve-advice")
            self.assertGreater(summary["safe_to_spend_minor"], 0)
            self.assertEqual(summary["reserve_minor"], advice["reserve_minor"])
            self.assertEqual(await self.get(second, "/finance/summary"), untouched)
            self.assertEqual(len(await self.get(real, "/transactions")), 1)

    async def test_refusals(self):
        user = (await self.register("refused@example.com"))["h"]
        answer = await self.post(user, "/finance/statement/preview", status=422, content="hello")
        self.assertEqual(answer["detail"], NO_COLUMNS)
        await self.post(user, "/finance/statement/import", status=422, content="hello")
        big = await self.client.post("/finance/statement/preview", headers=user, json={"content": "x" * 70_000})
        self.assertEqual(big.status_code, 413)
        self.assertEqual((await self.client.post("/finance/statement/preview", json={"content": "x"})).status_code, 401)
