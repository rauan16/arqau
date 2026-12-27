"""The public demo: private copies, ordinary rights, and nothing real is ever touched."""

import sys
from contextlib import contextmanager
from datetime import date, datetime, timedelta
from unittest.mock import patch

from sqlalchemy import func, select

from app.config import Settings, get_settings
from app.core.auth_rate_limit import DEMO_MAX_STARTS
from app.core.clock import local_date
from app.core.rate_limit import acquire_provider_call, get_demo_provider_limiter, get_provider_limiter
from app.database import Base
from app.main import app
from app.models import DemoSandbox, EmailOutbox, User, WageAccessRequest
from app.services import demo_data, demo_service
from app.services.ai_copilot import FakeCopilotProvider, get_copilot_provider
from app.services.ewa_engine import calculate_ewa
from app.services.money_overview import analyze_purchase, load_money_overview
from tests.test_p0_ewa_lifecycle import EwaLifecycleCase


@contextmanager
def day(value: date):
    """Everything the server calls "today", so tests do not depend on the date."""
    names = [name for name, module in list(sys.modules.items()) if name.startswith("app.") and hasattr(module, "local_today")]
    patches = [patch(f"{name}.local_today", return_value=value) for name in names]
    # The sample company is written as on this day too.
    patches.append(patch.object(demo_service, "local_date", return_value=value))
    for item in patches:
        item.start()
    try:
        yield
    finally:
        for item in patches:
            item.stop()


class DemoCase(EwaLifecycleCase):
    async def start(self, role="employee", h=None, path="session", language="en"):
        return await self.client.post(f"/demo/{path}", headers=h or {}, json={"role": role, "language": language})

    async def enter(self, role="employee", h=None, path="session", language="en") -> dict:
        response = await self.start(role, h, path, language)
        self.assertEqual(response.status_code, 200, response.text)
        return {"Authorization": f"Bearer {response.json()['access_token']}", "refresh": response.json()["refresh_token"]}

    async def get(self, h, path, status=200):
        response = await self.client.get(path, headers=h)
        self.assertEqual(response.status_code, status, f"{path}: {response.text}")
        return response.json()

    async def post(self, h, path, status=200, **body):
        response = await self.client.post(path, headers=h, json=body or None)
        self.assertEqual(response.status_code, status, f"{path}: {response.text}")
        return response.json()

    async def company(self, h) -> str:
        [membership] = await self.get(h, "/employers/memberships")
        return membership["employer"]["id"]

    async def rows(self) -> dict:
        async with self.sessions() as db:
            return {
                table.name: sorted(repr(tuple(row)) for row in (await db.execute(table.select())).all())
                for table in Base.metadata.sorted_tables
            }

    async def expire(self):
        async with self.sessions() as db:
            for copy in (await db.execute(select(DemoSandbox))).scalars():
                copy.expires_at = datetime.utcnow() - timedelta(minutes=1)
            await db.commit()


class AccessTests(DemoCase):
    async def test_each_role_has_only_its_ordinary_rights(self):
        employee = await self.enter("employee")
        self.assertEqual((await self.get(employee, "/auth/me"))["demo"]["role"], "employee")
        self.assertEqual(await self.get(employee, "/employers/memberships"), [])

        manager = await self.enter("manager", employee)
        owner = await self.enter("owner", employee)
        company = await self.company(owner)
        self.assertEqual(await self.company(manager), company)
        self.assertEqual((await self.get(owner, "/auth/me"))["demo"]["role"], "owner")

        waiting = [r for r in await self.get(owner, f"/ewa/employers/{company}/requests") if r["status"] == "pending"]
        for path in ("overview", "employees", "activity", "members", "departments"):
            await self.get(employee, f"/employers/{company}/{path}", 404)
            await self.get(owner, f"/employers/{company}/{path}")
        await self.get(employee, f"/ewa/employers/{company}/requests", 404)
        await self.post(employee, f"/ewa/employers/{company}/requests/{waiting[0]['id']}/approve", 403)
        await self.get(manager, f"/employers/{company}/activity", 403)
        # Timur works in the other department.
        self.assertNotIn(waiting[0]["id"], [r["id"] for r in await self.get(manager, f"/ewa/employers/{company}/requests")])
        self.assertEqual({p["department_name"] for p in await self.get(manager, f"/employers/{company}/employees")}, {"Dining room"})
        self.assertEqual(len(await self.get(owner, f"/employers/{company}/employees")), 5)

    async def test_two_visitors_and_a_real_company_never_meet(self):
        real = await self.register("real@example.com")
        real_company = await self.employer(real, "Real")
        first, second = await self.enter("owner"), await self.enter("owner")
        one, two = await self.company(first), await self.company(second)
        self.assertNotEqual(one, two)
        for h, foreign in ((first, two), (second, one), (first, real_company), (real["h"], one)):
            for path in (f"/employers/{foreign}/overview", f"/employers/{foreign}/employees", f"/ewa/employers/{foreign}/requests"):
                self.assertIn((await self.client.get(path, headers=h)).status_code, (403, 404), path)

    async def test_actions_that_reach_real_people_are_closed(self):
        real = await self.register("real@example.com")
        owner = await self.enter("owner")
        company = await self.company(owner)
        for path, body in (
            ("/employers/", {"legal_name": "Another"}),
            (f"/employers/{company}/invitations", {"email": "real@example.com", "monthly_salary_amount_minor": 10_000_000,
                                                  "start_date": "2026-01-01T00:00:00"}),
            (f"/employers/{company}/invitations/any/resend", None),
            ("/invitations/accept", {"token": "x" * 20}),
            ("/employees/", {"user_id": real["id"]}),
            ("/employments/", {"employee_id": "x", "employer_id": company, "start_date": "2026-01-01T00:00:00"}),
        ):
            answer = await self.post(owner, path, 403, **(body or {}))
            self.assertEqual(answer["detail"], "Not available in the demo")
        # Nor can a real company take in a demo account.
        await self.employer(real, "Real")
        demo_id = (await self.get(owner, "/auth/me"))["id"]
        await self.post(real["h"], "/employees/", 400, user_id=demo_id)

    async def test_demo_accounts_have_no_password_and_an_address_nobody_can_use(self):
        me = await self.get(await self.enter(), "/auth/me")
        self.assertTrue(me["email"].endswith("@demo.invalid"))
        for path in ("login", "register"):
            response = await self.client.post(f"/auth/{path}", json={"email": me["email"], "password": "Passw0rd!x"})
            self.assertEqual(response.status_code, 422)

    async def test_a_real_account_keeps_its_session_and_cannot_reset(self):
        real = await self.register("real@example.com")
        before = await self.rows()
        self.assertEqual((await self.start(h=real["h"])).status_code, 409)
        self.assertEqual((await self.start(h=real["h"], path="reset")).status_code, 403)
        self.assertEqual((await self.start(path="reset")).status_code, 403)
        self.assertEqual(await self.rows(), before)
        self.assertIsNone((await self.get(real["h"], "/auth/me"))["demo"])

    async def test_limit_on_new_demos(self):
        async def cheap(db, language):
            raise RuntimeError("created")
        with patch.object(demo_service, "create_copy", cheap):
            for _ in range(DEMO_MAX_STARTS):
                with self.assertRaises(RuntimeError):
                    await self.start()
            response = await self.start()
        self.assertEqual(response.status_code, 429)
        self.assertIn("Retry-After", response.headers)

    async def test_when_all_places_are_taken_a_running_demo_is_kept_to_its_end(self):
        old = await self.enter()
        with patch.object(demo_service, "MAX_COPIES", 1):
            async with self.sessions() as db:
                copy = (await db.execute(select(DemoSandbox))).scalar_one()
                self.assertEqual(copy.expires_at - copy.created_at, timedelta(hours=24))
                copy.created_at -= timedelta(hours=23, minutes=50)
                copy.expires_at -= timedelta(hours=23, minutes=50)
                await db.commit()
            self.assertEqual((await self.start()).status_code, 503)
            await self.get(old, "/auth/me")
            await self.enter("manager", old)
            await self.expire()
            await self.enter()
            async with self.sessions() as db:
                self.assertEqual((await db.execute(select(func.count()).select_from(DemoSandbox))).scalar_one(), 1)
        await self.get(old, "/auth/me", 401)

    async def test_switched_off(self):
        demo = await self.enter()
        off = get_settings().model_copy(update={"demo_enabled": False})
        with patch("app.api.v1.demo.get_settings", return_value=off), patch.object(demo_service, "get_settings", return_value=off):
            self.assertEqual((await self.start()).status_code, 404)
            await self.get(demo, "/auth/me", 401)
            await self.post({}, "/auth/refresh", 401, refresh_token=demo["refresh"])

    def test_production_needs_an_explicit_switch(self):
        self.assertFalse(Settings.model_fields["demo_enabled"].default)
        with patch.dict("os.environ", {
            "APP_ENV": "production", "SECRET_KEY": "k" * 40, "OPENAI_API_KEY": "x",
            "DATABASE_URL": "postgresql://u:p@db.example.com/a", "CORS_ORIGINS": "https://a.example.com", "DEMO_ENABLED": "",
        }):
            self.assertFalse(get_settings().demo_enabled)
            with patch.dict("os.environ", {"DEMO_ENABLED": "true"}):
                self.assertTrue(get_settings().demo_enabled)


class JourneyTests(DemoCase):
    async def test_early_pay_from_request_to_payment(self):
        with day(date.today().replace(day=20)):
            employee = await self.enter()
            manager, owner = await self.enter("manager", employee), await self.enter("owner", employee)
            company = await self.company(owner)
            queue = f"/ewa/employers/{company}/requests"

            free = (await self.get(employee, "/ewa/calculation"))["max_requestable_amount_minor"]
            made = await self.post(employee, "/ewa/request", amount_minor=2_000_000)
            self.assertEqual(made["status"], "pending")
            self.assertEqual((await self.get(employee, "/ewa/calculation"))["max_requestable_amount_minor"], free - 2_000_000)
            self.assertIn(made["id"], [r["id"] for r in await self.get(manager, queue)])
            await self.post(manager, f"{queue}/{made['id']}/approve")
            await self.post(manager, f"{queue}/{made['id']}/pay", 403)
            await self.post(owner, f"{queue}/{made['id']}/pay")
            mine = {r["id"]: r["status"] for r in await self.get(employee, "/ewa/requests")}
            self.assertEqual(mine[made["id"]], "paid")

            refused = await self.post(employee, "/ewa/request", amount_minor=1_000_000)
            await self.post(manager, f"{queue}/{refused['id']}/reject?reason=Payroll")
            row = next(r for r in await self.get(employee, "/ewa/requests") if r["id"] == refused["id"])
            self.assertEqual((row["status"], row["rejection_reason"]), ("rejected", "Payroll"))
        async with self.sessions() as db:
            self.assertEqual((await db.execute(select(func.count()).select_from(EmailOutbox))).scalar_one(), 0)

    async def test_one_safe_to_spend_everywhere(self):
        h = await self.enter(language="ru")
        summary = await self.get(h, "/finance/summary")
        safe = summary["safe_to_spend_minor"]
        self.assertGreater(safe, 0)
        self.assertEqual((await self.post(h, "/financial/purchase-analysis", amount_minor=100))["safer_amount_minor"], safe)
        app.dependency_overrides[get_copilot_provider] = lambda: FakeCopilotProvider(exc=RuntimeError("down"))
        answer = await self.post(h, "/ai/chat", message="Сколько я могу потратить в этом месяце?")
        self.assertTrue(answer["ai_metadata"]["fallback_used"])
        shown = "".join(c for c in str(answer["response"]) + str(answer["key_facts"]) if c.isdigit())
        self.assertIn(str(safe // 100), shown)

    async def test_the_figures_hold_on_any_day(self):
        for now in (datetime(2027, 3, 1, 4), datetime(2027, 2, 2, 20), datetime(2026, 12, 15, 9), datetime(2028, 2, 29, 12),
                    datetime(2027, 1, 31, 21), datetime(2026, 12, 31, 10)):
            with self.subTest(now=now), day(local_date(now)):
                today = local_date(now)
                async with self.sessions() as db:
                    copy = await demo_service.create_copy(db, "ru", now)
                    await db.commit()
                    overview = await load_money_overview(db, copy.employee_id, today)
                    self.assertGreater(analyze_purchase(overview, 100)["safer_amount_minor"], 0)
                    requests = (await db.execute(
                        select(WageAccessRequest).join(User, User.id == WageAccessRequest.user_id)
                        .where(User.demo_sandbox_id == copy.id)
                    )).scalars().all()
                    self.assertEqual(sorted(r.status for r in requests), ["approved", "paid", "paid", "pending", "rejected"])
                    for r in requests:
                        self.assertLessEqual(max(filter(None, (r.created_at, r.approved_at, r.paid_at, r.rejected_at))), now)
                        self.assertLess(r.pay_period_start, r.pay_period_end)
                    people = (await db.execute(select(User.id).where(User.demo_sandbox_id == copy.id))).scalars()
                    for person in people:
                        result = await calculate_ewa(db, person, today)
                        self.assertGreaterEqual(result.available_amount_minor, 0)

    def test_texts_exist_in_both_languages(self):
        for person in demo_data.PEOPLE.values():
            self.assertTrue(all(person.name) and person.name[1].isascii())
            # A role, never the name of an invented person.
            for ru, en in filter(None, (person.name, person.full_name)):
                self.assertRegex(ru, r"^(Владелец компании|Менеджер|Сотрудник( \d)?)$")
                self.assertRegex(en, r"^(Company owner|Manager|Employee( \d)?)$")


class ResetTests(DemoCase):
    async def real_records(self):
        """A real company with a person, a request and an email."""
        boss, worker = await self.register("boss@example.com"), await self.register("worker@example.com")
        company = await self.employer(boss, "Real")
        invited = (await self.invite(boss, company, "worker@example.com")).json()
        self.assertEqual((await self.accept(worker, invited["id"])).status_code, 200)
        await self.post(worker["h"], "/budgets", category="Food", limit_minor=1000)

    async def test_start_over_replaces_only_the_callers_copy(self):
        await self.real_records()
        other = await self.enter("owner")
        kept = await self.rows()
        first = await self.enter()
        await self.post(first, "/budgets", category="Mine", limit_minor=1000)
        first_me = await self.get(first, "/auth/me")
        fresh = await self.enter("owner", first, "reset")

        await self.get(first, "/auth/me", 401)
        await self.post({}, "/auth/refresh", 401, refresh_token=first["refresh"])
        self.assertNotEqual((await self.get(fresh, "/auth/me"))["id"], first_me["id"])
        await self.get(other, "/auth/me")
        async with self.sessions() as db:
            newest = (await db.execute(select(DemoSandbox).order_by(DemoSandbox.created_at.desc()))).scalars().first()
            await demo_service.delete_copy(db, newest.id)
            await db.commit()
        # Every table is as it was: nothing real lost, nothing of the demos left.
        self.assertEqual(await self.rows(), kept)

    async def test_an_expired_demo_ends_and_is_removed_by_the_next_visitor(self):
        await self.real_records()
        kept = await self.rows()
        with day(date.today().replace(day=20)):
            old = await self.enter()
            owner = await self.enter("owner", old)
            company = await self.company(owner)
            await self.post(old, "/ewa/request", amount_minor=1_000_000)
            await self.post(owner, f"/employers/{company}/departments", 201, name="New")
            await self.post(old, "/auth/refresh", refresh_token=old["refresh"])
        await self.expire()
        await self.get(old, "/auth/me", 401)
        async with self.sessions() as db:
            await demo_service.make_room(db)
        self.assertEqual(await self.rows(), kept)

    async def test_deleting_without_an_id_is_refused(self):
        async with self.sessions() as db:
            for nothing in (None, ""):
                with self.assertRaises(ValueError):
                    await demo_service.delete_copy(db, nothing)


class AssistantBudgetTests(DemoCase):
    async def test_the_accounts_of_a_demo_share_calls_and_all_demos_a_ceiling(self):
        with patch.object(get_provider_limiter(), "_max_calls", 2), patch.object(get_demo_provider_limiter(), "_max_calls", 3):
            taken = [await acquire_provider_call(*who) for who in (("a", "one"), ("b", "one"), ("c", "one"), ("d", "two"), ("e", "two"))]
            self.assertEqual(taken, [True, True, False, True, False])
            self.assertTrue(await acquire_provider_call("real"))

    async def test_a_slow_provider_gives_way_to_the_calculated_answer(self):
        import asyncio

        class Slow(FakeCopilotProvider):
            async def generate_copilot(self, *args, **kwargs):
                await asyncio.sleep(5)

        h = await self.enter()
        app.dependency_overrides[get_copilot_provider] = lambda: Slow({})
        with patch("app.services.ai_copilot.DEMO_TOTAL_SECONDS", 0.05):
            answer = await self.post(h, "/ai/chat", message="How much can I spend this month?")
        self.assertEqual(answer["ai_metadata"]["fallback_reason"], "provider_timeout")
