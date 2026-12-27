"""Hourly pay: approved shifts are the only earned money, whatever the day of the week."""

from datetime import date
from unittest.mock import patch

from app.main import app
from app.services.ai_copilot import FakeCopilotProvider, get_copilot_provider
from tests.test_demo import DemoCase, day

RATE = 250_000  # 2,500 tenge
FRIDAY, SATURDAY, SUNDAY = date(2027, 1, 8), date(2027, 1, 9), date(2027, 1, 10)
TODAY = date(2027, 1, 20)


class ShiftCase(DemoCase):
    async def asyncSetUp(self) -> None:
        await super().asyncSetUp()
        patcher = day(TODAY)
        patcher.__enter__()
        self.addCleanup(patcher.__exit__, None, None, None)
        self.owner = await self.register("owner@example.com")
        self.company_id = await self.employer(self.owner, "Cafe")
        await self.put(self.owner["h"], f"/employers/{self.company_id}/ewa/policy", max_access_percentage=50,
                       minimum_withdrawal_minor=100_000)
        self.hall = (await self.post(self.owner["h"], f"/employers/{self.company_id}/departments", 201, name="Hall"))["id"]
        self.worker, self.job = await self.hire("worker@example.com", RATE, self.hall)

    async def put(self, h, path, status=200, **body):
        response = await self.client.put(path, headers=h, json=body)
        self.assertEqual(response.status_code, status, response.text)
        return response.json()

    async def hire(self, email, rate, department=None, **terms):
        person = await self.register(email)
        terms = terms or {"pay_type": "hourly", "hourly_rate_minor": rate}
        made = await self.client.post(f"/employers/{self.company_id}/invitations", headers=self.owner["h"], json={
            "email": email, "department_id": department, "start_date": "2026-06-01T00:00:00", **terms})
        self.assertEqual(made.status_code, 201, made.text)
        answer = await self.accept(person, made.json()["id"])
        self.assertEqual(answer.status_code, 200, answer.text)
        return person, answer.json()["employment"]["id"]

    async def make_manager(self, email, department):
        manager, job = await self.hire(email, RATE, department)
        response = await self.client.post(f"/employers/{self.company_id}/members", headers=self.owner["h"], json={
            "employment_id": job, "role": "manager", "department_id": department})
        self.assertIn(response.status_code, (200, 201), response.text)
        return manager, job

    async def add(self, when, minutes, status=201, h=None):
        return await self.post(h or self.worker["h"], "/shifts/mine", status, work_date=when.isoformat(), minutes=minutes)

    async def approve(self, shift, h=None, status=200):
        return await self.post(h or self.owner["h"], f"/shifts/{shift['id']}/approve", status)

    async def calc(self, h=None):
        return await self.get(h or self.worker["h"], "/ewa/calculation")


class EarnedTests(ShiftCase):
    async def test_no_shifts_no_pay(self):
        calc = await self.calc()
        self.assertEqual((calc["earned_amount_minor"], calc["available_amount_minor"], calc["can_request_withdrawal"]), (0, 0, False))
        self.assertTrue(calc["eligible"])
        self.assertEqual(calc["pay_type"], "hourly")
        await self.post(self.worker["h"], "/ewa/request", 400, amount_minor=100_000)

    async def test_weekends_and_irregular_shifts_count_once_approved(self):
        shifts = [await self.add(FRIDAY, 450), await self.add(SATURDAY, 720), await self.add(SUNDAY, 610), await self.add(SUNDAY, 65)]
        waiting = await self.calc()
        self.assertEqual((waiting["earned_amount_minor"], waiting["waiting_shifts"]), (0, 4))
        for shift in shifts[:3]:
            await self.approve(shift)
        await self.post(self.owner["h"], f"/shifts/{shifts[3]['id']}/reject")
        calc = await self.calc()
        expected = sum(minutes * RATE // 60 for minutes in (450, 720, 610))
        self.assertEqual(calc["earned_amount_minor"], expected)
        self.assertEqual(calc["available_amount_minor"], expected // 2)
        self.assertEqual((calc["approved_minutes"], calc["waiting_shifts"]), (1780, 0))
        mine = await self.get(self.worker["h"], "/shifts/mine")
        self.assertEqual(sum(s["amount_minor"] for s in mine if s["status"] == "approved"), expected)

    async def test_a_new_rate_is_for_new_shifts(self):
        await self.approve(await self.add(SATURDAY, 600))
        [row] = [p for p in await self.get(self.owner["h"], f"/employers/{self.company_id}/employees")]
        await self.put(self.owner["h"], f"/salary-profiles/{row['salary_profile_id']}", hourly_rate_minor=300_000)
        await self.approve(await self.add(SUNDAY, 600))
        self.assertEqual((await self.calc())["earned_amount_minor"], 10 * RATE + 10 * 300_000)

    async def test_two_people_two_rates(self):
        other, _ = await self.hire("other@example.com", 190_050)
        await self.approve(await self.add(SATURDAY, 100))
        await self.approve(await self.add(SATURDAY, 100, h=other["h"]))
        self.assertEqual((await self.calc())["earned_amount_minor"], 416_666)
        self.assertEqual((await self.calc(other["h"]))["earned_amount_minor"], 316_750)

    async def test_a_new_month_starts_from_zero(self):
        await self.approve(await self.add(TODAY, 600))
        self.assertGreater((await self.calc())["earned_amount_minor"], 0)
        with day(date(2027, 2, 1)):
            self.assertEqual((await self.calc())["earned_amount_minor"], 0)
            await self.add(TODAY, 60, 400)  # last month is closed
            await self.approve(await self.add(date(2027, 2, 1), 60))
            self.assertEqual((await self.calc())["earned_amount_minor"], RATE)

    async def test_limits_requests_and_a_corrected_approval(self):
        shift = await self.approve(await self.add(SATURDAY, 720))  # 30,000 earned, half may be asked for
        await self.post(self.worker["h"], "/ewa/request", 400, amount_minor=1_500_100)
        await self.post(self.worker["h"], "/ewa/request", amount_minor=1_000_000)
        self.assertEqual((await self.calc())["available_amount_minor"], 500_000)
        await self.post(self.owner["h"], f"/shifts/{shift['id']}/reject")
        calc = await self.calc()
        self.assertEqual((calc["earned_amount_minor"], calc["available_amount_minor"], calc["reserved_amount_minor"]), (0, 0, 1_000_000))
        await self.post(self.worker["h"], "/ewa/request", 400, amount_minor=100_000)
        await self.approve(shift, status=409)

    async def test_one_figure_in_every_place(self):
        await self.approve(await self.add(SATURDAY, 725))
        await self.add(SUNDAY, 60)
        calc = await self.calc()
        what_if = await self.post(self.worker["h"], "/financial/withdrawal-analysis", amount_minor=100_000)
        self.assertEqual(what_if["current_state"]["available_amount_minor"], calc["available_amount_minor"])
        app.dependency_overrides[get_copilot_provider] = lambda: FakeCopilotProvider(exc=RuntimeError("down"))
        answer = await self.post(self.worker["h"], "/ai/chat", message="How much have I already earned?")
        facts = answer["authoritative_facts"]
        self.assertEqual(facts["earned_amount_minor"], calc["earned_amount_minor"])
        self.assertIsNone(facts["salary_amount_minor"])
        self.assertIn("12.08 h", answer["response"])
        self.assertIn("not counted yet: 1", answer["response"])
        overview = await self.get(self.owner["h"], f"/employers/{self.company_id}/overview")
        self.assertEqual(overview["payroll"], {
            "amount_minor": 0, "employees": 0, "not_counted": 0, "hourly_employees": 1,
            "shifts_amount_minor": calc["earned_amount_minor"]})

    async def test_the_assistant_tells_the_two_kinds_of_pay_apart(self):
        await self.approve(await self.add(SATURDAY, 720))
        await self.add(SUNDAY, 600)
        monthly, _ = await self.hire("monthly@example.com", 0, monthly_salary_amount_minor=21_000_000)

        async def ask(person, response, message="How much have I earned?"):
            fake = FakeCopilotProvider(response={"response": response} if response else None)
            app.dependency_overrides[get_copilot_provider] = lambda: fake
            return await self.post(person["h"], "/ai/chat", message=message), fake.last_payload

        good = "You have earned **30,000 ₸** for 12 approved hours. 1 shift is waiting for approval and is not counted yet."
        answer, sent = await ask(self.worker, good)
        self.assertTrue(answer["ai_metadata"]["generated"], answer["ai_metadata"])
        self.assertEqual((sent["pay_type"], sent["approved_shift_hours"], sent["shifts_waiting_for_approval"], sent["salary_amount_minor"]),
                         ("hourly", 12, 1, None))
        self.assertTrue((await ask(self.worker, "Заработано 30 000 ₸ за 12 ч, ещё 1 смена ждёт подтверждения.", "Сколько я заработал?"))[0]["ai_metadata"]["generated"])
        # The waiting shift is worth 25,000: neither its value nor other hours may appear.
        for wrong in ("You have earned 55,000 ₸ so far.", "You have 22 approved hours.", "3 shifts are waiting for approval."):
            answer, _ = await ask(self.worker, wrong)
            self.assertFalse(answer["ai_metadata"]["generated"], wrong)
            self.assertIn("This is approved shift time: 12 h.", answer["response"])
        # The calculated answer says it too, in both languages, and only to people paid by the hour.
        for question, words in (("What is my monthly salary?", "You have no monthly salary"), ("Какая у меня месячная зарплата?", "Месячного оклада у вас нет")):
            self.assertIn(words, (await ask(self.worker, None, question))[0]["response"])
            self.assertNotIn(words, (await ask(monthly, None, question))[0]["response"])
        answer, sent = await ask(monthly, "Your monthly salary is 210,000 ₸, and 140,000 ₸ of it is earned so far.")
        self.assertTrue(answer["ai_metadata"]["generated"], answer["ai_metadata"])
        self.assertEqual((sent["pay_type"], sent["salary_amount_minor"], sent["approved_shift_hours"]), ("monthly", 21_000_000, None))

    async def test_a_monthly_salary_is_counted_as_before(self):
        person, job = await self.hire("monthly@example.com", 0, monthly_salary_amount_minor=21_000_000)
        calc = await self.calc(person["h"])
        self.assertEqual(calc["earned_amount_minor"], 21_000_000 * 14 // 21)  # weekdays of January 2027
        self.assertEqual((calc["pay_type"], calc["approved_minutes"]), ("monthly", 0))
        self.assertIn("by the hour", (await self.add(SATURDAY, 60, 409, person["h"]))["detail"])

    async def test_changing_the_kind_of_pay(self):
        await self.approve(await self.add(SATURDAY, 600))
        [row] = await self.get(self.owner["h"], f"/employers/{self.company_id}/employees")
        path = f"/salary-profiles/{row['salary_profile_id']}"
        await self.put(self.owner["h"], path, 422, pay_type="monthly")
        await self.put(self.owner["h"], path, 422, monthly_salary_amount_minor=100)
        changed = await self.put(self.owner["h"], path, pay_type="monthly", monthly_salary_amount_minor=21_000_000)
        self.assertIsNone(changed["hourly_rate_minor"])
        self.assertEqual((await self.calc())["earned_amount_minor"], 14_000_000)
        back = await self.put(self.owner["h"], path, pay_type="hourly", hourly_rate_minor=RATE)
        self.assertEqual(back["monthly_salary_amount_minor"], 0)
        self.assertEqual((await self.calc())["earned_amount_minor"], 10 * RATE)
        log = await self.get(self.owner["h"], f"/employers/{self.company_id}/activity")
        details = [i["details"] for i in log["items"] if i["action"] == "SALARY_PROFILE_UPDATED"]
        self.assertIn({"before_minor": 21_000_000, "after_minor": RATE, "after_per_hour": True}, details)


class RightsTests(ShiftCase):
    async def test_refused_days_and_lengths(self):
        await self.add(date(2027, 1, 21), 60, 400)
        await self.add(date(2026, 12, 31), 60, 400)
        for minutes in (0, -60, 1441):
            await self.add(SATURDAY, minutes, 422)
        await self.add(SATURDAY, 1000)
        await self.add(SATURDAY, 441, 409)
        await self.add(SATURDAY, 440)

    async def test_a_manager_decides_for_the_department_without_seeing_pay(self):
        manager, own_job = await self.make_manager("manager@example.com", self.hall)
        outsider, foreign_job = await self.hire("cook@example.com", RATE)
        shift, foreign = await self.add(SATURDAY, 600), await self.add(SATURDAY, 600, h=outsider["h"])
        own = await self.add(SATURDAY, 600, h=manager["h"])
        path = f"/shifts/employers/{self.company_id}"
        seen = await self.get(manager["h"], path)
        self.assertEqual({s["id"] for s in seen["items"]}, {shift["id"], own["id"]})
        self.assertEqual([p["employment_id"] for p in seen["people"]], [self.job])
        self.assertTrue(all(s["amount_minor"] is None and s["hourly_rate_minor"] is None for s in seen["items"]))
        approved = await self.approve(shift, manager["h"])
        self.assertEqual((approved["status"], approved["amount_minor"]), ("approved", None))
        await self.approve(foreign, manager["h"], 404)
        await self.approve(own, manager["h"], 409)
        body = {"work_date": SUNDAY.isoformat(), "minutes": 300}
        await self.post(manager["h"], path, 409, employment_id=own_job, **body)
        await self.post(manager["h"], path, 404, employment_id=foreign_job, **body)
        added = await self.post(manager["h"], path, 201, employment_id=self.job, **body)
        self.assertEqual(added["status"], "approved")
        self.assertEqual((await self.calc())["earned_amount_minor"], 15 * RATE)
        whole = await self.get(self.owner["h"], path)
        self.assertEqual(len(whole["items"]), 4)
        self.assertTrue(all(s["amount_minor"] for s in whole["items"]))

    async def test_strangers_and_employees_decide_nothing(self):
        shift = await self.add(SATURDAY, 600)
        stranger = await self.register("stranger@example.com")
        for h in (self.worker["h"], stranger["h"]):
            await self.approve(shift, h, 404)
            await self.get(h, f"/shifts/employers/{self.company_id}", 404)
        self.assertEqual(await self.get(stranger["h"], "/shifts/mine"), [])
        await self.add(SATURDAY, 60, 404, stranger["h"])

    async def test_pay_terms_are_one_kind(self):
        path = f"/employers/{self.company_id}/invitations"
        for terms in ({}, {"pay_type": "hourly"}, {"pay_type": "hourly", "hourly_rate_minor": RATE, "monthly_salary_amount_minor": 1},
                      {"monthly_salary_amount_minor": 1, "hourly_rate_minor": RATE}, {"pay_type": "hourly", "hourly_rate_minor": 2_500_001}):
            await self.post(self.owner["h"], path, 422, email="new@example.com", **terms)
        with patch("app.services.invitation_service.MAX_TO_ONE_ADDRESS_AND_DAY", 9):
            made = await self.post(self.owner["h"], path, 201, email="new@example.com", pay_type="hourly", hourly_rate_minor=RATE)
            again = await self.post(self.owner["h"], f"{path}/{made['id']}/resend")
        self.assertEqual((again["pay_type"], again["hourly_rate_minor"]), ("hourly", RATE))
