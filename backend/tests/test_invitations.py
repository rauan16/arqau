"""Invitations by email: consent, secrecy, links that work once, and limits."""

import ast
import json
import unittest
from datetime import datetime, timedelta
from pathlib import Path
from unittest.mock import patch

from sqlalchemy import event, text

from app.services import invitation_service
from app.services.invitation_service import invitation_token, token_hash
from tests.test_company_roles import SALARY, CompanyCase


class InvitationCase(CompanyCase):
    async def rows(self, sql: str, **params) -> list[tuple]:
        async with self.sessions() as session:
            return [tuple(row) for row in await session.execute(text(sql), params)]

    async def run_sql(self, sql: str, **params) -> None:
        async with self.sessions() as session:
            await session.execute(text(sql), params)
            await session.commit()

    async def sent(self, owner, company, email, **extra) -> str:
        response = await self.invite(owner, company, email, **extra)
        self.assertEqual(response.status_code, 201, response.text)
        return response.json()["id"]

    async def preview(self, user, invitation_id: str, status=200) -> dict:
        return await self.ok(user, "POST", "/invitations/preview", {"token": invitation_token(invitation_id)}, status)

    async def decline(self, user, invitation_id: str):
        return await self.call(user, "POST", "/invitations/decline", {"token": invitation_token(invitation_id)})

    async def expire(self, invitation_id: str) -> None:
        await self.run_sql("UPDATE invitations SET expires_at = :t WHERE id = :i",
                           t=datetime.utcnow() - timedelta(seconds=1), i=invitation_id)


class EnumerationTests(InvitationCase):
    async def test_the_answer_is_the_same_for_every_address(self) -> None:
        w = await self.world()
        await self.register("free@example.com")
        await self.register("wanted@example.com")
        await self.sent(w["rival"], w["rival_c"], "wanted@example.com")
        addresses = {
            "nobody": "nobody@example.com", "has an account": "free@example.com",
            "works elsewhere": "rworker@example.com", "invited elsewhere": "wanted@example.com",
            "works here": "worker@example.com", "owns another company": "rival@example.com",
            "invited here already": "invitee@example.com",
        }
        varying = ("id", "email", "created_at", "expires_at", "start_date")
        seen, queries = {}, {}
        for case, email in addresses.items():
            log: list[str] = []
            listener = lambda _c, _cur, statement, params, *_: log.append(f"{statement} {params}")
            event.listen(self.engine.sync_engine, "before_cursor_execute", listener)
            response = await self.invite(w["owner"], w["c"], email)
            event.remove(self.engine.sync_engine, "before_cursor_execute", listener)
            body = response.json()
            self.assertEqual(body["email"], email)
            seen[case] = (response.status_code, {k: v for k, v in body.items() if k not in varying},
                          sorted(k for k in response.headers if k != "content-length"))
            queries[case] = [q for q in log]
            # The address is never looked up among accounts, so timing cannot tell either.
            self.assertFalse([q for q in log if "FROM users" in q and email in q], case)
        for case in seen:
            self.assertEqual(seen[case], seen["nobody"], case)
            self.assertEqual(len(queries[case]), len(queries["nobody"]), case)
        listed = await self.ok(w["owner"], "GET", f"/employers/{w['c']}/invitations")
        shapes = {json.dumps({k: v for k, v in i.items() if k not in varying}, sort_keys=True) for i in listed}
        self.assertEqual(len(shapes), 1)

    async def test_other_doors_give_the_same_refusal(self) -> None:
        w = await self.world()
        for path in (f"/employers/{w['c']}/employees/onboard", "/employees/"):
            answers = set()
            for email in ("nobody@example.com", "rworker@example.com", "worker@example.com"):
                response = await self.call(w["owner"], "POST", path, {"email": email, "monthly_salary_amount_minor": 5})
                answers.add((response.status_code, response.text))
            self.assertEqual({status for status, _ in answers}, {403}, path)
            self.assertEqual(len(answers), 1, path)

    def test_the_company_side_does_not_mention_accounts(self) -> None:
        tree = ast.parse(Path(invitation_service.__file__).read_text(encoding="utf-8"))
        for function in ("create", "_store", "_limit", "_own_pending", "resend", "withdraw", "list_for_company"):
            node = next(n for n in tree.body if isinstance(n, ast.AsyncFunctionDef) and n.name == function)
            names = {n.id for part in node.body for n in ast.walk(part) if isinstance(n, ast.Name)}
            self.assertEqual(names & {"User", "Employee", "Employment", "find_user_by_email"}, set(), function)

    async def test_the_company_learns_nothing_when_the_link_is_opened(self) -> None:
        w = await self.world()
        path = f"/employers/{w['c']}/invitations"
        before = await self.ok(w["owner"], "GET", path)
        await self.preview(None, w["invitation"])
        await self.preview(await self.register("invitee@example.com"), w["invitation"])
        self.assertEqual(await self.ok(w["owner"], "GET", path), before)


class LinkTests(InvitationCase):
    async def test_someone_without_an_account_registers_and_accepts(self) -> None:
        w = await self.world()
        offer = await self.sent(w["owner"], w["c"], "Newbie@Example.com", display_name=" New  Person ",
                                department_id=w["sales"], external_employee_id="N-1", payday_day=5)
        shown = await self.preview(None, offer)
        self.assertEqual((shown["status"], shown["employer_name"], shown["for_you"], shown["terms"]),
                         ("pending", "Alpha", None, None))
        self.assertEqual(shown["email_hint"], "n***@example.com")
        self.assertNotIn(str(SALARY), json.dumps(shown))
        self.assertEqual((await self.accept({"h": {}}, offer)).status_code, 401)

        person = await self.register("newbie@example.com")
        self.assertFalse((await self.ok(person, "GET", "/auth/me"))["is_verified"])
        terms = (await self.preview(person, offer))["terms"]
        self.assertEqual((terms["monthly_salary_amount_minor"], terms["department_name"]), (SALARY, "Sales"))
        self.assertEqual(await self.rows("SELECT 1 FROM employees WHERE user_id = :u", u=person["id"]), [])

        accepted = await self.accept(person, offer)
        self.assertEqual(accepted.status_code, 200, accepted.text)
        self.assertTrue((await self.ok(person, "GET", "/auth/me"))["is_verified"])
        [row] = [p for p in await self.ok(w["owner"], "GET", f"/employers/{w['c']}/employees")
                 if p["user_id"] == person["id"]]
        self.assertEqual(
            (row["display_name"], row["external_employee_id"], row["department_name"], row["employment_status"],
             row["monthly_salary_amount_minor"]), ("New Person", "N-1", "Sales", "active", SALARY))
        self.assertEqual((await self.request(person, 500)).status_code, 200)
        self.assertNotIn(offer, [i["id"] for i in await self.ok(w["owner"], "GET", f"/employers/{w['c']}/invitations")])

    async def test_a_link_works_once(self) -> None:
        w = await self.world()
        guest = await self.register("guest@example.com")
        offer = await self.sent(w["owner"], w["c"], "guest@example.com")
        self.assertEqual((await self.accept(guest, offer)).status_code, 200)
        for response in (await self.accept(guest, offer), await self.decline(guest, offer)):
            self.assertEqual((response.status_code, response.json()["detail"]),
                             (409, "This invitation was already answered"))
        # Nor does it bring someone back after they left.
        [(employment,)] = await self.rows("SELECT employment_id FROM invitations WHERE id = :i", i=offer)
        await self.ok(w["owner"], "POST", f"/employments/{employment}/end", {})
        self.assertEqual((await self.accept(guest, offer)).status_code, 409)
        self.assertEqual((await self.preview(guest, offer))["status"], "accepted")

    async def test_expired_withdrawn_and_replaced_links(self) -> None:
        w = await self.world()
        o, c = w["owner"], w["c"]
        guest = await self.register("guest@example.com")

        offer = await self.sent(o, c, "guest@example.com")
        await self.expire(offer)
        shown = await self.preview(guest, offer)
        self.assertEqual((shown["status"], shown["terms"]), ("expired", None))
        self.assertEqual((await self.accept(guest, offer)).json()["detail"], "This invitation has expired")
        self.assertEqual((await self.decline(None, offer)).status_code, 409)
        self.assertEqual({i["status"] for i in await self.ok(o, "GET", f"/employers/{c}/invitations")},
                         {"expired", "pending"})

        renewed = await self.ok(o, "POST", f"/employers/{c}/invitations/{offer}/resend")
        self.assertEqual((renewed["status"], renewed["email"]), ("pending", "guest@example.com"))
        self.assertNotEqual(renewed["id"], offer)
        self.assertEqual((await self.accept(guest, offer)).json()["detail"], "The company sent a newer invitation")

        await self.ok(o, "POST", f"/employers/{c}/invitations/{renewed['id']}/withdraw")
        self.assertEqual((await self.accept(guest, renewed["id"])).json()["detail"], "The company withdrew this invitation")
        self.assertEqual((await self.preview(None, renewed["id"]))["status"], "withdrawn")
        for action in ("withdraw", "resend"):
            self.assertEqual((await self.call(o, "POST", f"/employers/{c}/invitations/{renewed['id']}/{action}")).status_code, 409)
        self.assertEqual(await self.rows("SELECT 1 FROM employees WHERE user_id = :u", u=guest["id"]), [])

    async def test_someone_elses_link(self) -> None:
        w = await self.world()
        thief = await self.register("thief@example.com")
        shown = await self.preview(thief, w["invitation"])
        self.assertEqual((shown["for_you"], shown["terms"]), (False, None))
        before = await self.snapshot()
        response = await self.accept(thief, w["invitation"])
        self.assertEqual((response.status_code, response.json()["detail"]),
                         (403, "This invitation was sent to another email address"))
        self.assertEqual(await self.snapshot(), before)
        self.assertFalse((await self.ok(thief, "GET", "/auth/me"))["is_verified"])

    async def test_registering_someone_elses_address_gives_nothing(self) -> None:
        """An account alone does not prove the address: the link does."""
        w = await self.world()
        squatter = await self.register("invitee@example.com")
        self.assertEqual(await self.ok(squatter, "GET", "/invitations/mine"), [])
        for action in ("accept", "decline"):
            response = await self.call(squatter, "POST", f"/invitations/{action}", {"invitation_id": w["invitation"]})
            self.assertEqual(response.status_code, 404)
        # Not even whether the id exists.
        response = await self.call(squatter, "POST", "/invitations/accept", {"invitation_id": "x" * 36})
        self.assertEqual(response.status_code, 404)

    async def test_a_confirmed_address_sees_new_invitations_without_the_link(self) -> None:
        w = await self.world()
        guest = await self.hire(w["owner"], w["c"], "guest@example.com")
        await self.ok(w["owner"], "POST", f"/employments/{guest['employment']}/end", {})
        offer = await self.sent(w["rival"], w["rival_c"], "guest@example.com")
        [listed] = await self.ok(guest, "GET", "/invitations/mine")
        self.assertEqual((listed["invitation_id"], listed["employer_name"]), (offer, "Beta"))
        stranger = w["worker"]  # confirmed too, but another address
        self.assertEqual(await self.ok(stranger, "GET", "/invitations/mine"), [])
        body = {"invitation_id": offer}
        self.assertEqual((await self.call(stranger, "POST", "/invitations/accept", body)).status_code, 404)
        await self.ok(guest, "POST", "/invitations/accept", body)
        self.assertEqual(await self.ok(guest, "GET", "/invitations/mine"), [])

    async def test_declining_needs_no_account_and_opening_answers_nothing(self) -> None:
        w = await self.world()
        for _ in range(3):  # mail scanners open links
            await self.preview(None, w["invitation"])
        self.assertEqual((await self.preview(None, w["invitation"]))["status"], "pending")
        self.assertEqual((await self.call(None, "GET", "/invitations/accept")).status_code, 405)
        self.assertEqual((await self.decline(None, w["invitation"])).status_code, 204)
        [row] = await self.ok(w["owner"], "GET", f"/employers/{w['c']}/invitations")
        self.assertEqual(row["status"], "declined")
        entry = (await self.ok(w["owner"], "GET", f"/employers/{w['c']}/activity?limit=1"))["items"][0]
        self.assertEqual((entry["action"], entry["actor_name"], entry["subject_name"]),
                         ("INVITATION_DECLINED", None, "invitee@example.com"))

    async def test_made_up_tokens(self) -> None:
        w = await self.world()
        for token in ("x" * 43, w["invitation"], token_hash(invitation_token(w["invitation"]))):
            for action in ("preview", "decline"):
                response = await self.call(None, "POST", f"/invitations/{action}", {"token": token})
                self.assertEqual(response.status_code, 404)
        for body in ({}, {"token": "short"}, {"token": "x" * 43, "invitation_id": "y"}):
            self.assertEqual((await self.call(w["worker"], "POST", "/invitations/accept", body)).status_code, 422)
        broken = {"h": {"Authorization": "Bearer nonsense"}}
        self.assertEqual((await self.call(broken, "POST", "/invitations/preview", {"token": "x" * 43})).status_code, 401)

    async def test_the_token_is_never_stored_or_shown_to_the_company(self) -> None:
        w = await self.world()
        token = invitation_token(w["invitation"])
        self.assertGreaterEqual(len(token), 43)  # 256 bits
        self.assertNotEqual(token, invitation_token("another"))
        with patch.dict("os.environ", {"SECRET_KEY": "another-secret-with-more-than-thirty-two-characters"}):
            self.assertNotEqual(token, invitation_token(w["invitation"]))
        self.assertNotIn(token, json.dumps(await self.snapshot(), default=str))
        for path in ("invitations", "activity", "employees"):
            body = (await self.call(w["owner"], "GET", f"/employers/{w['c']}/{path}")).text
            self.assertNotIn(token, body)
            self.assertNotIn(token_hash(token), body)
        self.assertNotIn(token_hash(token), (await self.call(w["owner"], "GET", "/admin/audit-logs?limit=500")).text)


class ConsentAndScopeTests(InvitationCase):
    async def test_the_payload_cannot_add_rights_or_skip_consent(self) -> None:
        w = await self.world()
        guest = await self.register("guest@example.com")
        response = await self.call(w["owner"], "POST", f"/employers/{w['c']}/invitations", {
            "email": "guest@example.com", "monthly_salary_amount_minor": SALARY,
            "status": "accepted", "role": "owner", "employer_id": w["rival_c"], "token_hash": "0" * 64,
            "invited_by_user_id": w["worker"]["id"], "expires_at": "2099-01-01T00:00:00", "is_verified": True})
        self.assertEqual(response.status_code, 201, response.text)
        offer = response.json()["id"]
        [(employer, inviter, status, expires, digest)] = await self.rows(
            "SELECT employer_id, invited_by_user_id, status, expires_at, token_hash FROM invitations WHERE id = :i", i=offer)
        self.assertEqual((employer, inviter, status, digest),
                         (w["c"], w["owner"]["id"], "pending", token_hash(invitation_token(offer))))
        self.assertTrue(str(expires).startswith(str((datetime.utcnow() + timedelta(days=7)).date())))
        accepted = await self.call(guest, "POST", "/invitations/accept", {
            "token": invitation_token(offer), "role": "owner", "monthly_salary_amount_minor": 1, "department_id": w["stock"]})
        self.assertEqual(accepted.status_code, 200)
        self.assertIsNone(accepted.json()["employment"]["department_id"])
        self.assertEqual(await self.ok(guest, "GET", "/employers/memberships"), [])
        self.assertEqual(await self.rows(
            "SELECT monthly_salary_amount_minor FROM salary_profiles s JOIN employments e ON e.id = s.employment_id "
            "JOIN employees p ON p.id = e.employee_id WHERE p.user_id = :u", u=guest["id"]), [(SALARY,)])

    async def test_one_job_at_a_time(self) -> None:
        w = await self.world()
        for owner, company, detail in (
            (w["rival"], w["rival_c"], "You are already linked to another employer"),
            (w["owner"], w["c"], "You already work at this company"),
        ):
            offer = await self.sent(owner, company, "worker@example.com")
            response = await self.accept(w["worker"], offer)
            self.assertEqual((response.status_code, response.json()["detail"]), (409, detail))
            # Only the person is told. The company still sees a waiting invitation.
            [row] = [i for i in await self.ok(owner, "GET", f"/employers/{company}/invitations") if i["id"] == offer]
            self.assertEqual(row["status"], "pending")

    async def test_your_own_address_goes_through_the_own_salary_rule(self) -> None:
        w = await self.world()
        response = await self.invite(w["owner"], w["c"], "OWNER@example.com")
        self.assertEqual(response.status_code, 409)
        await self.give(w["owner"], w["c"], w["worker"], "owner")
        response = await self.onboard(w["owner"], w["c"], "owner@example.com")
        self.assertEqual(response.status_code, 403)

    async def test_a_new_invitation_replaces_the_open_one_only_in_the_same_company(self) -> None:
        w = await self.world()
        first = await self.sent(w["owner"], w["c"], "guest@example.com")
        other = await self.sent(w["rival"], w["rival_c"], "guest@example.com")
        second = await self.sent(w["owner"], w["c"], "GUEST@example.com", monthly_salary_amount_minor=99)
        states = dict(await self.rows("SELECT id, status FROM invitations WHERE email = 'guest@example.com'"))
        self.assertEqual(states, {first: "replaced", second: "pending", other: "pending"})

    async def test_limits(self) -> None:
        w = await self.world()
        with patch.object(invitation_service, "MAX_TO_ONE_ADDRESS_AND_DAY", 2):
            for expected in (201, 201, 429):
                self.assertEqual((await self.invite(w["owner"], w["c"], "guest@example.com")).status_code, expected)
            # Another company's count is its own, or it would reveal the first one's invitations.
            self.assertEqual((await self.invite(w["rival"], w["rival_c"], "guest@example.com")).status_code, 201)
        [(used,)] = await self.rows("SELECT count(*) FROM invitations WHERE invited_by_user_id = :u", u=w["owner"]["id"])
        with patch.object(invitation_service, "MAX_PER_PERSON_AND_HOUR", used + 1):
            self.assertEqual((await self.invite(w["owner"], w["c"], "a@example.com")).status_code, 201)
            before = await self.snapshot()
            self.assertEqual((await self.invite(w["owner"], w["c"], "b@example.com")).status_code, 429)
            self.assertEqual(await self.snapshot(), before)

    async def test_wrong_input(self) -> None:
        w = await self.world()
        for extra in ({"email": "nope"}, {"monthly_salary_amount_minor": 0}, {"monthly_salary_amount_minor": 2**31},
                      {"currency": "KZTT"}, {"language": "de"}, {"payday_day": 32}, {"display_name": "x" * 121}):
            body = {"email": "a@example.com", "monthly_salary_amount_minor": 5, **extra}
            response = await self.call(w["owner"], "POST", f"/employers/{w['c']}/invitations", body)
            self.assertEqual(response.status_code, 422, extra)

    async def test_nothing_is_kept_when_accepting_fails_half_way(self) -> None:
        w = await self.world()
        guest = await self.register("guest@example.com")
        offer = await self.sent(w["owner"], w["c"], "guest@example.com")
        before = await self.snapshot()
        with patch("app.services.invitation_service.SalaryProfile", side_effect=OSError("disk")):
            with self.assertRaises(OSError):
                await self.accept(guest, offer)
        self.assertEqual(await self.snapshot(), before)
        self.assertEqual((await self.accept(guest, offer)).status_code, 200)

    async def test_offers_made_before_invitations_by_email_still_work(self) -> None:
        w = await self.world()
        guest = await self.register("guest@example.com")
        offer = await self.offer(w["owner"], w["c"], guest)
        [listed] = await self.ok(guest, "GET", "/employments/invitations")
        self.assertEqual(listed["employment_id"], offer)
        self.assertEqual((await self.ok(guest, "POST", f"/employments/{offer}/accept"))["status"], "active")


if __name__ == "__main__":
    unittest.main()
