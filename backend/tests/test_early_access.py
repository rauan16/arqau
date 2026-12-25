"""The Early Access list, and registration that is closed to everyone without an invitation."""

import asyncio
import unittest
from unittest.mock import patch

from sqlalchemy.exc import OperationalError
from sqlalchemy.ext.asyncio import AsyncSession

from app import main
from app.core import database
from app.core.auth_rate_limit import WAITLIST_MAX_REQUESTS
from app.main import app
from app.services.invitation_service import invitation_token
from tests.test_invitations import InvitationCase
from tests.test_p0_ewa_lifecycle import PASSWORD


class WaitlistCases:
    async def join(self, email="visitor@example.com", **extra):
        return await self.client.post("/waitlist", json={"email": email, "language": "ru", **extra})

    async def saved(self) -> list[tuple]:
        return await self.rows("SELECT email, language FROM waitlist_entries ORDER BY email")

    async def test_an_address_is_saved_once_and_the_answer_never_differs(self) -> None:
        answers = [await self.join(email) for email in ("Visitor@Example.com", "visitor@example.com", "other@example.com")]
        self.assertEqual({(a.status_code, a.text) for a in answers}, {(200, '{"status":"received"}')})
        self.assertEqual(await self.saved(), [("other@example.com", "ru"), ("visitor@example.com", "ru")])
        self.assertEqual(await self.rows("SELECT id FROM email_outbox"), [])
        self.assertEqual(await self.rows("SELECT id FROM users"), [])

    async def test_the_same_address_at_the_same_moment(self) -> None:
        answers = await asyncio.gather(*(self.join() for _ in range(8)))
        self.assertEqual({a.status_code for a in answers}, {200})
        self.assertEqual(len(await self.saved()), 1)


class WaitlistTests(WaitlistCases, InvitationCase):
    async def test_a_wrong_address_is_refused(self) -> None:
        for email in ("", "visitor", "a@b", "a b@example.com", "x@demo.invalid", "a@example.com\nb@example.com", None, "a" * 300 + "@example.com"):
            self.assertEqual((await self.join(email)).status_code, 422, email)
        self.assertEqual((await self.join(language="de")).status_code, 422)
        self.assertEqual(await self.saved(), [])

    async def test_the_list_cannot_be_read_or_changed(self) -> None:
        await self.join()
        for method in ("GET", "PUT", "PATCH", "DELETE"):
            self.assertEqual((await self.client.request(method, "/waitlist")).status_code, 405)
        self.assertEqual([path for path in app.openapi()["paths"] if "waitlist" in path], ["/waitlist"])

    async def test_a_limit_per_visitor(self) -> None:
        for number in range(WAITLIST_MAX_REQUESTS):
            self.assertEqual((await self.join(f"v{number}@example.com")).status_code, 200)
        refused = await self.join("late@example.com")
        self.assertEqual(refused.status_code, 429)
        self.assertGreater(int(refused.headers["Retry-After"]), 3000)
        self.assertEqual(len(await self.saved()), WAITLIST_MAX_REQUESTS)

    async def test_a_database_failure_is_reported_without_details(self) -> None:
        for failure in (OperationalError("INSERT secret", {"email": "visitor@example.com"}, Exception("boom")), ConnectionRefusedError("10.0.0.1")):
            with patch.object(AsyncSession, "commit", side_effect=failure), self.assertLogs("arqau.waitlist") as logs:
                response = await self.join()
            self.assertEqual(response.status_code, 503)
            for private in ("INSERT", "boom", "10.0.0.1", "visitor"):
                self.assertNotIn(private, response.text + "".join(logs.output))
        self.assertEqual(await self.saved(), [])


class ClosedRegistrationTests(InvitationCase):
    async def closed(self, email="new@example.com", token=None):
        with patch.dict("os.environ", {"REGISTRATION_OPEN": ""}):
            return await self.client.post("/auth/register", json={"email": email, "password": PASSWORD, "invitation": token})

    async def company(self):
        owner = await self.register("owner@example.com")
        return owner, await self.employer(owner, "Alpha")

    async def test_a_visitor_cannot_create_an_account(self) -> None:
        for token in (None, "", "x" * 43):
            response = await self.closed(token=token)
            self.assertEqual((response.status_code, response.json()["detail"]), (403, "Registration is by invitation only"))
        self.assertEqual(await self.rows("SELECT id FROM users"), [])

    async def test_an_invited_person_registers_and_accepts(self) -> None:
        owner, company = await self.company()
        token = invitation_token(await self.sent(owner, company, "new@example.com"))
        self.assertEqual((await self.closed("someone@example.com", token)).status_code, 403)
        response = await self.closed("New@Example.com", token)
        self.assertEqual(response.status_code, 200, response.text)
        headers = {"Authorization": f"Bearer {response.json()['access_token']}"}
        accepted = await self.client.post("/invitations/accept", json={"token": token}, headers=headers)
        self.assertEqual(accepted.status_code, 200, accepted.text)
        # A used link opens nothing any more.
        self.assertEqual((await self.closed("new@example.com", token)).status_code, 403)

    async def test_an_invitation_that_is_over_opens_nothing(self) -> None:
        owner, company = await self.company()
        expired = await self.sent(owner, company, "a@example.com")
        await self.expire(expired)
        withdrawn = await self.sent(owner, company, "b@example.com")
        await self.ok(owner, "POST", f"/employers/{company}/invitations/{withdrawn}/withdraw")
        replaced = await self.sent(owner, company, "c@example.com")
        await self.sent(owner, company, "c@example.com")
        for email, invitation in (("a@example.com", expired), ("b@example.com", withdrawn), ("c@example.com", replaced)):
            self.assertEqual((await self.closed(email, invitation_token(invitation))).status_code, 403, email)

    async def test_people_with_an_account_still_sign_in(self) -> None:
        await self.register("old@example.com")
        with patch.dict("os.environ", {"REGISTRATION_OPEN": ""}):
            response = await self.client.post("/auth/login", json={"email": "old@example.com", "password": PASSWORD})
        self.assertEqual(response.status_code, 200, response.text)


class StartTests(unittest.IsolatedAsyncioTestCase):
    async def test_a_database_without_tables_stops_the_server_with_the_way_out(self) -> None:
        engine, _ = database.create_database("sqlite+aiosqlite:///:memory:")
        self.addAsyncCleanup(engine.dispose)
        with patch.object(main.database, "engine", engine), self.assertRaisesRegex(RuntimeError, "alembic upgrade head"):
            await main.require_schema()
