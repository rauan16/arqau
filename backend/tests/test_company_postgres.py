"""Company permissions, invitations and emails under real row locks. PostgreSQL only.

    TEST_POSTGRES_URL=postgresql+asyncpg://postgres@127.0.0.1:5432/arqau_test
    python -m alembic upgrade head      (with DATABASE_URL set to the same address)
    python -m pytest tests/test_company_postgres.py -n 0

Every table is emptied, so only a local database with "test" in its name is accepted.
SQLite has no row locks: without the variable these tests are skipped.
"""

import asyncio
import os
import unittest
from types import SimpleNamespace

import httpx
from sqlalchemy import text
from sqlalchemy.engine import make_url

from app.config import get_settings
from app.database import Base, configure_database, create_database, get_db
from app.main import app
from app.services.email_service import deliver_one
from app.services.invitation_service import invitation_token
from tests.test_company_roles import CompanyCase
from tests.test_early_access import WaitlistCases
from tests.test_email_notifications import FakeProvider

URL = os.environ.get("TEST_POSTGRES_URL", "")


@unittest.skipUnless(URL, "TEST_POSTGRES_URL is not set")
class PostgresCase(CompanyCase):
    async def asyncSetUp(self) -> None:
        url = make_url(URL)
        if url.host not in ("localhost", "127.0.0.1") or url.query or "test" not in (url.database or ""):
            raise RuntimeError("Refused: not a local test database")
        self.temp_dir = SimpleNamespace(cleanup=lambda: None)
        self.original_url = get_settings().database_url
        self.engine, self.sessions = create_database(URL)
        await configure_database(URL)
        async with self.engine.begin() as connection:
            tables = ", ".join(table.name for table in Base.metadata.sorted_tables)
            await connection.exec_driver_sql(f"TRUNCATE {tables} CASCADE")

        async def override():
            async with self.sessions() as session:
                yield session

        app.dependency_overrides[get_db] = override
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://testserver")

    async def while_locked(self, table: str, row_id: str, action, meanwhile):
        """Start `action`, let it wait for the locked row, do `meanwhile`, then release the row."""
        async with self.sessions() as holder:
            await holder.execute(text(f"SELECT id FROM {table} WHERE id = :id FOR UPDATE"), {"id": row_id})
            waiting = asyncio.create_task(action)
            for _ in range(200):
                await asyncio.sleep(0.02)
                async with self.sessions() as watcher:
                    blocked = (await watcher.execute(text(
                        "SELECT count(*) FROM pg_stat_activity WHERE wait_event_type = 'Lock' "
                        "AND datname = current_database()"))).scalar_one()
                if blocked:
                    break
            else:
                self.fail("the action never waited for the row")
            await meanwhile()
            await holder.rollback()
        return await waiting

    async def rows(self, sql: str, **params) -> list[tuple]:
        async with self.sessions() as session:
            return [tuple(row) for row in await session.execute(text(sql), params)]


class PostgresPermissionTests(PostgresCase):
    async def test_rights_lost_while_waiting_for_a_request(self) -> None:
        w = await self.world()
        response = await self.while_locked(
            "wage_access_requests", w["worker_request"],
            self.act(w["head"], w["c"], w["worker_request"], "approve"),
            lambda: self.ok(w["owner"], "DELETE", f"/employers/{w['c']}/members/{w['head_member']}", status=204),
        )
        self.assertEqual(response.status_code, 403, response.text)
        async with self.sessions() as session:
            status = (await session.execute(
                text("SELECT status FROM wage_access_requests WHERE id = :id"), {"id": w["worker_request"]}
            )).scalar_one()
        self.assertEqual(status, "pending")

    async def test_rights_lost_while_waiting_for_an_employment(self) -> None:
        w = await self.world()
        second = await self.give(w["owner"], w["c"], w["other"], "owner")
        response = await self.while_locked(
            "employments", w["worker"]["employment"],
            self.call(w["other"], "PUT", f"/salary-profiles/{w['worker']['salary']}",
                      {"monthly_salary_amount_minor": 90_000_000}),
            lambda: self.ok(w["owner"], "DELETE", f"/employers/{w['c']}/members/{second}", status=204),
        )
        self.assertIn(response.status_code, (403, 404), response.text)
        salary = await self.ok(w["owner"], "GET", f"/salary-profiles/{w['worker']['salary']}")
        self.assertEqual(salary["monthly_salary_amount_minor"], 30_000_000)

    async def test_request_and_move_at_the_same_moment_agree_on_the_department(self) -> None:
        w = await self.world()
        for target in ("stock", "sales") * 4:
            made, moved = await asyncio.gather(
                self.request(w["worker"], 1000),
                self.call(w["owner"], "PATCH", f"/employments/{w['worker']['employment']}", {"department_id": w[target]}),
            )
            self.assertEqual((made.status_code, moved.status_code), (200, 200), made.text + moved.text)
            # Both write to the log under the same row lock, so it says which came first.
            async with self.sessions() as session:
                got = (await session.execute(
                    text("SELECT department_id FROM wage_access_requests WHERE id = :id"), {"id": made.json()["id"]}
                )).scalar_one()
                moved_to = (await session.execute(text(
                    "SELECT after_data ->> 'department_id' FROM audit_logs WHERE action = 'EMPLOYMENT_UPDATED' "
                    "AND created_at < (SELECT created_at FROM audit_logs WHERE entity_id = :id) "
                    "ORDER BY created_at DESC LIMIT 1"), {"id": made.json()["id"]})).scalar_one_or_none()
            self.assertEqual(got, moved_to or w["sales"])
            seen = [r["id"] for r in await self.ok(w["head"], "GET", f"/ewa/employers/{w['c']}/requests")]
            self.assertEqual(made.json()["id"] in seen, got == w["sales"])


class PostgresInvitationTests(PostgresCase):
    def codes(self, responses) -> list[int]:
        return sorted(response.status_code for response in responses)

    async def test_one_open_invitation_however_many_are_sent_at_once(self) -> None:
        w = await self.world()
        for number in range(3):
            email = f"guest{number}@example.com"
            sent = await asyncio.gather(*(self.invite(w["owner"], w["c"], email) for _ in range(4)))
            self.assertEqual(self.codes(sent), [201] * 4, [r.text for r in sent])
            self.assertEqual(
                await self.rows("SELECT status, count(*) FROM invitations WHERE email = :e GROUP BY 1 ORDER BY 1", e=email),
                [("pending", 1), ("replaced", 3)])

    async def test_a_link_opened_twice_makes_one_employee(self) -> None:
        w = await self.world()
        for number in range(3):
            email = f"guest{number}@example.com"
            guest = await self.register(email)
            offer = (await self.invite(w["owner"], w["c"], email)).json()["id"]
            answers = await asyncio.gather(*(self.accept(guest, offer) for _ in range(4)))
            self.assertEqual(self.codes(answers), [200, 409, 409, 409])
            self.assertEqual(await self.rows(
                "SELECT count(DISTINCT p.id), count(DISTINCT e.id), count(s.id) FROM employees p "
                "JOIN employments e ON e.employee_id = p.id JOIN salary_profiles s ON s.employment_id = e.id "
                "WHERE p.user_id = :u", u=guest["id"]), [(1, 1, 1)])
            # One email to the only owner for each invitation accepted so far.
            self.assertEqual(await self.rows(
                "SELECT count(*) FROM email_outbox WHERE kind = 'invitation_accepted' AND recipient = 'owner@example.com' "
                "AND dedupe_key LIKE '%' || (SELECT employment_id FROM invitations WHERE id = :i) || '%'", i=offer), [(1,)])

    async def test_two_companies_accepted_at_once_give_one_job(self) -> None:
        w = await self.world()
        for number in range(4):
            email = f"guest{number}@example.com"
            guest = await self.register(email)
            offers = [(await self.invite(owner, company, email)).json()["id"]
                      for owner, company in ((w["owner"], w["c"]), (w["rival"], w["rival_c"]))]
            answers = await asyncio.gather(*(self.accept(guest, offer) for offer in offers))
            self.assertEqual(self.codes(answers), [200, 409], [r.text for r in answers])

    async def test_accept_against_withdraw_resend_and_decline(self) -> None:
        w = await self.world()
        path = f"/employers/{w['c']}/invitations"
        for number in range(6):
            email = f"guest{number}@example.com"
            guest = await self.register(email)
            offer = (await self.invite(w["owner"], w["c"], email)).json()["id"]
            rival = (
                self.call(w["owner"], "POST", f"{path}/{offer}/withdraw"),
                self.call(w["owner"], "POST", f"{path}/{offer}/resend"),
                self.call(None, "POST", "/invitations/decline", {"token": invitation_token(offer)}),
            )
            chosen = rival[number % 3]
            for unused in rival:
                if unused is not chosen:
                    unused.close()
            accepted, other = await asyncio.gather(self.accept(guest, offer), chosen)
            self.assertEqual((accepted.status_code == 200) + (other.status_code < 300), 1, accepted.text + other.text)
            employed = await self.rows(
                "SELECT 1 FROM employments e JOIN employees p ON p.id = e.employee_id WHERE p.user_id = :u", u=guest["id"])
            self.assertEqual(len(employed), accepted.status_code == 200)

    async def test_a_department_removed_at_the_same_moment(self) -> None:
        w = await self.world()
        for number in range(4):
            department = (await self.ok(
                w["owner"], "POST", f"/employers/{w['c']}/departments", {"name": f"D{number}"}, 201))["id"]
            removed, invited = await asyncio.gather(
                self.call(w["owner"], "DELETE", f"/employers/{w['c']}/departments/{department}"),
                self.invite(w["owner"], w["c"], f"guest{number}@example.com", department_id=department))
            self.assertEqual((removed.status_code == 204) + (invited.status_code == 201), 1, removed.text + invited.text)

    async def test_each_email_is_sent_by_one_worker(self) -> None:
        w = await self.world()
        for number in range(6):
            await self.invite(w["owner"], w["c"], f"guest{number}@example.com")
        provider = FakeProvider()

        async def worker() -> None:
            while await deliver_one(self.sessions, provider):
                pass

        await asyncio.gather(*(worker() for _ in range(5)))
        keys = [key for _, key in provider.calls]
        self.assertEqual(len(keys), len(set(keys)))
        self.assertEqual(await self.rows("SELECT 1 FROM email_outbox WHERE status NOT IN ('sent', 'cancelled')"), [])


class PostgresWaitlistTests(WaitlistCases, PostgresCase):
    pass
