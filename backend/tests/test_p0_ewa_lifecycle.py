"""EWA lifecycle and authorization regressions (findings S1, S2, S3, S4).

Uses separate employer and employee accounts, the way the product is used.
"""

import tempfile
import unittest
from datetime import datetime, timedelta
from pathlib import Path

import httpx
from sqlalchemy import select, text

from app.config import get_settings
from app.core.auth_rate_limit import _reset_all_limiters
from app.database import Base, configure_database, create_database, get_db
from app.main import app
from app.models import AuditLog
from app.services.invitation_service import invitation_token

PASSWORD = "Passw0rd!x"


class EwaLifecycleCase(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self) -> None:
        self.temp_dir = tempfile.TemporaryDirectory()
        path = Path(self.temp_dir.name) / "lifecycle.db"
        self.original_url = get_settings().database_url
        url = f"sqlite+aiosqlite:///{path.as_posix()}"
        self.engine, self.sessions = create_database(url)
        await configure_database(url)
        async with self.engine.begin() as connection:
            await connection.run_sync(Base.metadata.create_all)

        async def override_db():
            async with self.sessions() as session:
                yield session

        app.dependency_overrides[get_db] = override_db
        self.client = httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://testserver"
        )

    async def asyncTearDown(self) -> None:
        await self.client.aclose()
        app.dependency_overrides.clear()
        if self.original_url:
            await configure_database(self.original_url)
        await self.engine.dispose()
        self.temp_dir.cleanup()

    # -- helpers -------------------------------------------------------
    async def register(self, email: str) -> dict:
        _reset_all_limiters()
        response = await self.client.post(
            "/auth/register", json={"email": email, "password": PASSWORD, "name": email.split("@")[0]}
        )
        self.assertEqual(response.status_code, 200, response.text)
        data = response.json()
        return {"id": data["user_id"], "h": {"Authorization": f"Bearer {data['access_token']}"}}

    async def set_role(self, user: dict, role: str) -> None:
        async with self.sessions() as session:
            await session.execute(
                text("UPDATE users SET role = :r WHERE id = :u"), {"r": role, "u": user["id"]}
            )
            await session.commit()

    async def employer(self, owner: dict, name: str) -> str:
        response = await self.client.post("/employers/", headers=owner["h"], json={"legal_name": name})
        self.assertEqual(response.status_code, 200, response.text)
        employer_id = response.json()["id"]
        response = await self.client.put(
            f"/employers/{employer_id}/ewa/policy",
            headers=owner["h"],
            json={"enabled": True, "max_access_percentage": 50},
        )
        self.assertEqual(response.status_code, 200, response.text)
        return employer_id

    async def _hire(self, path: str, owner: dict, employer_id: str, email: str, extra: dict) -> httpx.Response:
        start = (datetime.utcnow() - timedelta(days=400)).isoformat()
        body = {"email": email, "monthly_salary_amount_minor": 30_000_000, "start_date": start, **extra}
        return await self.client.post(f"/employers/{employer_id}/{path}", headers=owner["h"], json=body)

    async def onboard(self, owner: dict, employer_id: str, email: str, **extra) -> httpx.Response:
        """The owner adds themselves."""
        return await self._hire("employees/onboard", owner, employer_id, email, extra)

    async def invite(self, owner: dict, employer_id: str, email: str, **extra) -> httpx.Response:
        return await self._hire("invitations", owner, employer_id, email, extra)

    async def accept(self, employee: dict, invitation_id: str) -> httpx.Response:
        """Follow the link from the email and agree."""
        return await self.client.post(
            "/invitations/accept", headers=employee["h"], json={"token": invitation_token(invitation_id)}
        )

    async def salary_of(self, employment_id: str) -> str:
        async with self.sessions() as session:
            return (await session.execute(
                text("SELECT id FROM salary_profiles WHERE employment_id = :e"), {"e": employment_id}
            )).scalar_one()

    async def offer(self, owner: dict, employer_id: str, person: dict) -> str:
        """An offer made without an email, by the ids of an existing account."""
        employee = await self.client.post("/employees/", headers=owner["h"], json={"user_id": person["id"]})
        self.assertEqual(employee.status_code, 200, employee.text)
        response = await self.link(owner, employee.json()["id"], employer_id)
        self.assertEqual((response.status_code, response.json()["status"]), (200, "invited"))
        return response.json()["id"]

    async def company(self) -> dict:
        """RealCo with one active employee."""
        boss = await self.register("boss@example.com")
        worker = await self.register("worker@example.com")
        employer_id = await self.employer(boss, "RealCo")
        response = await self.invite(boss, employer_id, "worker@example.com")
        self.assertEqual(response.status_code, 201, response.text)
        accepted = await self.accept(worker, response.json()["id"])
        self.assertEqual(accepted.status_code, 200, accepted.text)
        employment = accepted.json()["employment"]
        return {
            "boss": boss,
            "worker": worker,
            "employer_id": employer_id,
            "employee_id": employment["employee_id"],
            "employment_id": employment["id"],
            "salary_id": await self.salary_of(employment["id"]),
        }

    async def request(self, user: dict, amount: int = 100, **extra) -> httpx.Response:
        return await self.client.post(
            "/ewa/request", headers=user["h"], json={"amount_minor": amount, **extra}
        )

    async def act(self, user: dict, employer_id: str, request_id: str, action: str) -> httpx.Response:
        return await self.client.post(
            f"/ewa/employers/{employer_id}/requests/{request_id}/{action}", headers=user["h"]
        )

    async def link(self, actor: dict, employee_id: str, employer_id: str, **extra) -> httpx.Response:
        return await self.client.post(
            "/employments/",
            headers=actor["h"],
            json={"employee_id": employee_id, "employer_id": employer_id, **extra},
        )


class TestLifecycle(EwaLifecycleCase):
    async def test_request_approve_pay(self) -> None:
        c = await self.company()
        created = await self.request(c["worker"])
        self.assertEqual(created.status_code, 200, created.text)
        rid = created.json()["id"]

        listed = await self.client.get(
            f"/ewa/employers/{c['employer_id']}/requests", headers=c["boss"]["h"]
        )
        self.assertEqual([r["id"] for r in listed.json()], [rid])

        for action, status in (("approve", "approved"), ("pay", "paid")):
            response = await self.act(c["boss"], c["employer_id"], rid, action)
            self.assertEqual(response.status_code, 200, response.text)
            self.assertEqual(response.json()["status"], status)

        mine = await self.client.get("/ewa/requests", headers=c["worker"]["h"])
        self.assertEqual(mine.json()[0]["status"], "paid")

    async def test_reject_restores_capacity(self) -> None:
        c = await self.company()
        before = (await self.client.get("/ewa/calculation", headers=c["worker"]["h"])).json()
        rid = (await self.request(c["worker"])).json()["id"]
        response = await self.act(c["boss"], c["employer_id"], rid, "reject")
        self.assertEqual(response.status_code, 200, response.text)
        after = (await self.client.get("/ewa/calculation", headers=c["worker"]["h"])).json()
        self.assertEqual(before["available_amount_minor"], after["available_amount_minor"])


class TestS2SalaryWrites(EwaLifecycleCase):
    async def test_employee_cannot_edit_own_salary(self) -> None:
        c = await self.company()
        response = await self.client.put(
            f"/salary-profiles/{c['salary_id']}",
            headers=c["worker"]["h"],
            json={"monthly_salary_amount_minor": 300_000_000},
        )
        self.assertEqual(response.status_code, 403, response.text)
        calc = (await self.client.get("/ewa/calculation", headers=c["worker"]["h"])).json()
        self.assertEqual(calc["salary_amount_minor"], 30_000_000)

    async def test_owner_can_edit_employee_salary(self) -> None:
        c = await self.company()
        response = await self.client.put(
            f"/salary-profiles/{c['salary_id']}",
            headers=c["boss"]["h"],
            json={"monthly_salary_amount_minor": 31_000_000},
        )
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["monthly_salary_amount_minor"], 31_000_000)

    async def test_other_employer_cannot_edit_salary(self) -> None:
        c = await self.company()
        rival = await self.register("rival@example.com")
        await self.employer(rival, "RivalCo")
        response = await self.client.put(
            f"/salary-profiles/{c['salary_id']}",
            headers=rival["h"],
            json={"monthly_salary_amount_minor": 1},
        )
        self.assertEqual(response.status_code, 404, response.text)

    async def test_finance_manager_is_read_only(self) -> None:
        c = await self.company()
        await self.set_role(c["boss"], "finance_manager")
        headers = c["boss"]["h"]
        other = await self.register("other@example.com")
        responses = [
            await self.client.put(
                f"/salary-profiles/{c['salary_id']}", headers=headers,
                json={"monthly_salary_amount_minor": 1_000},
            ),
            await self.client.post(
                "/salary-profiles/", headers=headers,
                json={"employment_id": c["employment_id"], "currency": "KZT",
                      "monthly_salary_amount_minor": 1_000, "effective_from": "2026-01-01T00:00:00"},
            ),
            await self.link(c["boss"], c["employee_id"], c["employer_id"]),
            await self.client.post("/employees/", headers=headers, json={"user_id": other["id"]}),
        ]
        self.assertEqual([r.status_code for r in responses], [403] * 4)
        read = await self.client.get(f"/salary-profiles/{c['salary_id']}", headers=headers)
        self.assertEqual(read.status_code, 200)


class TestS4LinkGuard(EwaLifecycleCase):
    async def test_cannot_link_person_employed_elsewhere(self) -> None:
        c = await self.company()
        shell = await self.employer(c["worker"], "ShellCo")
        for status, refused in (("active", 409), ("invited", 409), ("inactive", 422)):
            response = await self.link(c["worker"], c["employee_id"], shell, status=status)
            self.assertEqual(response.status_code, refused, response.text)


class TestS1Ownership(EwaLifecycleCase):
    async def test_other_employer_cannot_see_or_act_on_request(self) -> None:
        c = await self.company()
        shell = await self.employer(c["worker"], "ShellCo")
        # Force the cross-employer link the API now refuses (legacy data).
        async with self.sessions() as session:
            await session.execute(
                text(
                    "INSERT INTO employments (id, employee_id, employer_id, status) "
                    "VALUES ('legacy-link', :e, :s, 'inactive')"
                ),
                {"e": c["employee_id"], "s": shell},
            )
            await session.commit()
        rid = (await self.request(c["worker"])).json()["id"]
        listed = await self.client.get(f"/ewa/employers/{shell}/requests", headers=c["worker"]["h"])
        self.assertEqual(listed.json(), [])
        for action in ("approve", "reject", "pay"):
            response = await self.act(c["worker"], shell, rid, action)
            self.assertEqual(response.status_code, 404, response.text)
        ok = await self.act(c["boss"], c["employer_id"], rid, "approve")
        self.assertEqual(ok.status_code, 200, ok.text)

    async def test_two_active_employments_are_refused(self) -> None:
        c = await self.company()
        shell = await self.employer(c["worker"], "ShellCo")
        async with self.sessions() as session:
            await session.execute(
                text(
                    "INSERT INTO employments (id, employee_id, employer_id, status) "
                    "VALUES ('second', :e, :s, 'active')"
                ),
                {"e": c["employee_id"], "s": shell},
            )
            await session.commit()
        self.assertEqual((await self.request(c["worker"])).status_code, 409)

    async def test_employer_sees_who_is_asking(self) -> None:
        c = await self.company()
        await self.request(c["worker"])
        listed = await self.client.get(
            f"/ewa/employers/{c['employer_id']}/requests", headers=c["boss"]["h"]
        )
        self.assertEqual(listed.json()[0]["employee_name"], "worker")
        self.assertFalse(listed.json()[0]["is_own_request"])

    async def test_idempotency_key(self) -> None:
        c = await self.company()
        first = await self.request(c["worker"], 100, idempotency_key="k")
        again = await self.request(c["worker"], 100, idempotency_key="k")
        self.assertEqual(first.json()["id"], again.json()["id"])
        self.assertEqual((await self.request(c["worker"], 200, idempotency_key="k")).status_code, 409)

    async def test_finished_request_cannot_change_again(self) -> None:
        c = await self.company()
        rid = (await self.request(c["worker"])).json()["id"]
        await self.act(c["boss"], c["employer_id"], rid, "reject")
        for action in ("approve", "pay", "reject"):
            response = await self.act(c["boss"], c["employer_id"], rid, action)
            self.assertEqual(response.status_code, 400, response.text)


class TestS3SelfApproval(EwaLifecycleCase):
    async def test_cannot_approve_or_pay_own_request(self) -> None:
        c = await self.company()
        async with self.sessions() as session:
            await session.execute(
                text("INSERT INTO employer_admins (id, user_id, employer_id) VALUES ('m', :u, :e)"),
                {"u": c["worker"]["id"], "e": c["employer_id"]},
            )
            await session.commit()
        rid = (await self.request(c["worker"])).json()["id"]
        own = await self.act(c["worker"], c["employer_id"], rid, "approve")
        self.assertEqual(own.status_code, 409, own.text)
        ok = await self.act(c["boss"], c["employer_id"], rid, "approve")
        self.assertEqual(ok.status_code, 200)
        own = await self.act(c["worker"], c["employer_id"], rid, "pay")
        self.assertEqual(own.status_code, 409, own.text)
        async with self.sessions() as session:
            actors = (
                await session.execute(
                    select(AuditLog.actor_user_id).where(AuditLog.action == "WITHDRAWAL_APPROVED")
                )
            ).scalars().all()
        self.assertEqual(actors, [c["boss"]["id"]])


class TestS4Consent(EwaLifecycleCase):
    async def test_invited_employee_must_accept_first(self) -> None:
        boss = await self.register("boss@example.com")
        worker = await self.register("worker@example.com")
        stranger = await self.register("stranger@example.com")
        employer_id = await self.employer(boss, "RealCo")
        invited = (await self.invite(boss, employer_id, "worker@example.com")).json()
        self.assertEqual(invited["status"], "pending")
        self.assertEqual((await self.request(worker)).status_code, 400)

        preview = (await self.client.post(
            "/invitations/preview", headers=worker["h"], json={"token": invitation_token(invited["id"])}
        )).json()
        self.assertEqual(preview["terms"]["employer_name"], "RealCo")
        self.assertEqual(preview["terms"]["monthly_salary_amount_minor"], 30_000_000)

        for outsider in (stranger, boss):
            self.assertEqual((await self.accept(outsider, invited["id"])).status_code, 403)
        self.assertEqual((await self.accept(worker, invited["id"])).status_code, 200)
        self.assertEqual((await self.accept(worker, invited["id"])).status_code, 409)
        self.assertEqual((await self.request(worker)).status_code, 200)

    async def test_offer_from_one_employer_does_not_lock_out_another(self) -> None:
        worker = await self.register("worker@example.com")
        offers = []
        for name in ("squatter", "real"):
            owner = await self.register(f"{name}@example.com")
            employer_id = await self.employer(owner, name)
            first = await self.invite(owner, employer_id, "worker@example.com")
            response = await self.invite(owner, employer_id, "worker@example.com")
            self.assertEqual((first.status_code, response.status_code), (201, 201), response.text)
            offers.append(response.json()["id"])
            # The second invitation replaced the first.
            self.assertEqual((await self.accept(worker, first.json()["id"])).status_code, 409)
        self.assertEqual((await self.accept(worker, offers[1])).status_code, 200)
        self.assertEqual((await self.accept(worker, offers[0])).status_code, 409)
        declined = await self.client.post(
            "/invitations/decline", json={"token": invitation_token(offers[0])}
        )
        self.assertEqual(declined.status_code, 204)

    async def test_direct_employment_also_needs_consent(self) -> None:
        boss = await self.register("boss@example.com")
        worker = await self.register("worker@example.com")
        employer_id = await self.employer(boss, "RealCo")
        offer = await self.offer(boss, employer_id, worker)
        [listed] = (await self.client.get("/employments/invitations", headers=worker["h"])).json()
        self.assertEqual((listed["employment_id"], listed["employer_name"]), (offer, "RealCo"))
        path = f"/employments/{offer}/accept"
        self.assertEqual((await self.client.post(path, headers=boss["h"])).status_code, 404)
        self.assertEqual((await self.client.post(path, headers=worker["h"])).json()["status"], "active")
        self.assertEqual((await self.client.post(path, headers=worker["h"])).status_code, 409)


class TestRelatedFixes(EwaLifecycleCase):
    async def test_same_day_onboarding_is_eligible(self) -> None:
        boss = await self.register("boss@example.com")
        worker = await self.register("worker@example.com")
        employer_id = await self.employer(boss, "RealCo")
        response = await self.client.post(
            f"/employers/{employer_id}/invitations",
            headers=boss["h"],
            json={"email": "worker@example.com", "monthly_salary_amount_minor": 30_000_000},
        )
        await self.accept(worker, response.json()["id"])
        calc = (await self.client.get("/ewa/calculation", headers=worker["h"])).json()
        self.assertTrue(calc["eligible"], calc["eligibility_reasons"])

    async def test_email_case_and_timezone_dates(self) -> None:
        boss = await self.register("boss@example.com")
        worker = await self.register("Mixed.Case@example.com")
        employer_id = await self.employer(boss, "RealCo")
        invited = await self.invite(
            boss, employer_id, "MIXED.case@example.com", start_date="2026-01-01T00:00:00Z"
        )
        self.assertEqual(invited.status_code, 201, invited.text)
        response = await self.accept(worker, invited.json()["id"])
        self.assertEqual(response.json()["employment"]["start_date"], "2026-01-01T00:00:00")
        login = await self.client.post(
            "/auth/login", json={"email": "MIXED.case@example.com", "password": PASSWORD}
        )
        self.assertEqual(login.status_code, 200)
        duplicate = await self.client.post(
            "/auth/register", json={"email": "MIXED.CASE@example.com", "password": PASSWORD}
        )
        self.assertEqual(duplicate.status_code, 400)

    async def test_failed_login_is_audited(self) -> None:
        await self.register("boss@example.com")
        response = await self.client.post(
            "/auth/login", json={"email": "boss@example.com", "password": "wrong"}
        )
        self.assertEqual(response.status_code, 401)
        async with self.sessions() as session:
            rows = (
                await session.execute(select(AuditLog).where(AuditLog.action == "LOGIN_FAILED"))
            ).scalars().all()
        self.assertEqual(len(rows), 1)

    async def test_owner_reads_own_records_only(self) -> None:
        c = await self.company()
        rival = await self.register("rival@example.com")
        await self.employer(rival, "RivalCo")
        paths = [
            f"/employees/{c['employee_id']}",
            f"/employments/{c['employment_id']}",
            f"/salary-profiles/{c['salary_id']}",
        ]
        for path in paths:
            self.assertEqual((await self.client.get(path, headers=c["boss"]["h"])).status_code, 200)
            self.assertEqual((await self.client.get(path, headers=rival["h"])).status_code, 404)
        logs = await self.client.get("/admin/audit-logs", headers=c["boss"]["h"])
        self.assertEqual({row["employer_id"] for row in logs.json()}, {c["employer_id"]})
        row = (
            await self.client.get(f"/employers/{c['employer_id']}/employees", headers=c["boss"]["h"])
        ).json()[0]
        self.assertEqual(row["employment_status"], "active")
        self.assertEqual(row["monthly_salary_amount_minor"], 30_000_000)
