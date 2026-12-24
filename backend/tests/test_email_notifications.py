"""Who is written to, what the emails say, and how they are delivered."""

import asyncio
import json
import logging
import re
import unittest
from datetime import datetime, timedelta
from html.parser import HTMLParser
from unittest.mock import patch

import httpx
from fastapi import FastAPI
from pydantic import ValidationError
from sqlalchemy import select

from app.api.v1 import dev_emails
from app.config import Settings, get_settings
from app.main import app
from app.models import EmailOutbox
from app.services import email_service
from app.services import email_templates as templates
from app.services.email_service import (
    LEASE, MAX_ATTEMPTS, RETRY_AFTER, RETRY_WINDOW, DeliveryError, LogProvider, Message, ResendProvider,
    deliver_one, get_provider,
)
from app.services.invitation_service import invitation_token
from tests.test_company_roles import SALARY
from tests.test_invitations import InvitationCase

SITE = "http://localhost:3000"


class FakeProvider:
    """Accepts everything, or fails as told."""

    delivers = True

    def __init__(self, *errors) -> None:
        self.errors, self.calls = list(errors), []

    async def send(self, message: Message, key: str) -> str:
        self.calls.append((message, key))
        error = self.errors.pop(0) if self.errors else None
        if error:
            raise error
        return f"msg-{len(self.calls)}"


class EmailCase(InvitationCase):
    async def outbox(self, kind: str = "") -> list[EmailOutbox]:
        async with self.sessions() as session:
            query = select(EmailOutbox).order_by(EmailOutbox.created_at, EmailOutbox.id)
            return list((await session.execute(query.where(EmailOutbox.kind == kind) if kind else query)).scalars())

    async def clear(self) -> None:
        await self.run_sql("DELETE FROM email_outbox")

    async def deliver(self, provider=None, now=None) -> list[Message]:
        provider = provider or FakeProvider()
        while await deliver_one(self.sessions, provider, now):
            pass
        return [message for message, _ in getattr(provider, "calls", [])]

    async def to(self, kind: str) -> list[str]:
        return sorted(row.recipient for row in await self.outbox(kind))


class EventTests(EmailCase):
    async def test_new_requests_reach_only_those_who_may_decide_them(self) -> None:
        w = await self.world()
        await self.hire(w["owner"], w["c"], "stockhead@example.com")
        await self.clear()
        for asker, expected in (
            # The head of Sales is not told about Stock. Revoked and former members are told nothing.
            ("worker", ["head@example.com", "manager@example.com", "owner@example.com"]),
            ("other", ["manager@example.com", "owner@example.com"]),
            ("head", ["manager@example.com", "owner@example.com"]),  # never the person who asks
            ("rival_worker", ["rival@example.com"]),
        ):
            self.assertEqual((await self.request(w[asker], 600)).status_code, 200)
            self.assertEqual(await self.to("request_new"), expected, asker)
            await self.clear()
        # The platform-wide flag takes the right to decide, and the emails with it.
        await self.set_role(w["manager"], "finance_manager")
        await self.request(w["other"], 600)
        self.assertEqual(await self.to("request_new"), ["owner@example.com"])

    async def test_a_right_lost_or_a_decision_made_before_sending_stops_the_email(self) -> None:
        w = await self.world()
        await self.clear()
        await self.request(w["worker"], 600)
        await self.ok(w["owner"], "DELETE", f"/employers/{w['c']}/members/{w['head_member']}", status=204)
        sent = await self.deliver()
        self.assertEqual(sorted(m.to for m in sent), ["manager@example.com", "owner@example.com"])
        second = (await self.request(w["worker"], 700)).json()["id"]
        await self.act(w["owner"], w["c"], second, "reject")
        self.assertEqual([m.to for m in await self.deliver()], ["worker@example.com"])
        self.assertEqual({r.status for r in await self.outbox("request_new")}, {"sent", "cancelled"})

    async def test_approved_paid_and_rejected_say_different_things(self) -> None:
        w = await self.world()
        o, c = w["owner"], w["c"]
        await self.clear()
        await self.act(w["manager"], c, w["worker_request"], "approve")
        [approved] = await self.deliver()
        self.assertEqual(approved.to, "worker@example.com")
        self.assertIn("ещё не выплачен", approved.subject)
        self.assertIn("Деньги пока не отправлены", approved.text)
        await self.act(o, c, w["worker_request"], "pay")
        [paid] = await self.deliver()
        self.assertIn("ARQAU не переводит деньги", paid.text)
        response = await self.client.post(
            f"/ewa/employers/{c}/requests/{w['other_request']}/reject", headers=o["h"],
            params={"reason": "Ведомость <b>закрыта</b>\nhttps://evil.example"})
        self.assertEqual(response.status_code, 200)
        [rejected] = await self.deliver()
        self.assertEqual(rejected.to, "other@example.com")
        self.assertIn("Причина: Ведомость <b>закрыта</b>", rejected.text)
        self.assertIn("&lt;b&gt;закрыта&lt;/b&gt;", rejected.html)
        self.assertNotIn("evil.example", rejected.html)
        bare = (await self.request(w["other"], 900)).json()["id"]
        await self.clear()
        await self.act(o, c, bare, "reject")
        self.assertIn("не указал причину", (await self.deliver())[0].text)

    async def test_an_approval_paid_at_once_is_announced_once(self) -> None:
        w = await self.world()
        await self.clear()
        await self.act(w["owner"], w["c"], w["worker_request"], "approve")
        await self.act(w["owner"], w["c"], w["worker_request"], "pay")
        self.assertEqual([m.subject for m in await self.deliver()], ["Работодатель отметил запрос как выплаченный"])

    async def test_changes_at_work(self) -> None:
        w = await self.world()
        o, worker = w["owner"], w["worker"]
        await self.clear()
        await self.ok(o, "PATCH", f"/employments/{worker['employment']}", {"department_id": w["stock"], "display_name": "Ann"})
        [details] = await self.deliver()
        self.assertIn("Изменено: отдел, имя", details.text)
        salary = f"/salary-profiles/{worker['salary']}"
        await self.ok(o, "PUT", salary, {"monthly_salary_amount_minor": 77_777_700})
        await self.ok(o, "PUT", salary, {"payday_day": 5})
        await self.ok(o, "PUT", salary, {"payday_day": 5})  # nothing changed, nothing sent
        pay = await self.deliver()
        self.assertEqual([m.to for m in pay], ["worker@example.com"] * 2)
        self.assertNotIn("777", re.sub(r"\s", "", pay[0].html))
        day = datetime.utcnow().date() - timedelta(days=1)
        await self.ok(o, "POST", f"/employments/{worker['employment']}/end", {"last_day": day.isoformat()})
        [ended] = await self.deliver()
        self.assertIn(f"{day.day} {templates.MONTHS['ru'][day.month - 1]} {day.year}", ended.text)
        # Nobody is written to about what they did themselves.
        await self.ok(w["head"], "PATCH", f"/employments/{w['head']['employment']}", {"display_name": "Me"})
        self.assertEqual(await self.deliver(), [])

    async def test_accepting_tells_the_owners_only(self) -> None:
        w = await self.world()
        guest = await self.register("guest@example.com")
        offer = await self.sent(w["owner"], w["c"], "guest@example.com", display_name="Ann")
        await self.clear()
        await self.accept(guest, offer)
        [message] = await self.deliver()
        self.assertEqual((message.to, "Ann" in message.subject), ("owner@example.com", True))

    async def test_preferences_turn_off_only_what_is_optional(self) -> None:
        w = await self.world()
        off = {"email_new_requests": False, "email_company_updates": False}
        for person in ("owner", "manager", "head", "worker"):
            shown = await self.ok(w[person], "PATCH", "/auth/preferences", off)
            self.assertEqual({k: shown[k] for k in off}, off)
            self.assertEqual(shown["decides_requests"], person != "worker")
        await self.clear()
        await self.request(w["worker"], 600)
        await self.ok(w["owner"], "PATCH", f"/employments/{w['worker']['employment']}", {"display_name": "Ann"})
        guest = await self.register("guest@example.com")
        await self.accept(guest, await self.sent(w["owner"], w["c"], "guest@example.com"))
        self.assertEqual(await self.outbox("request_new") + await self.outbox("details_changed")
                         + await self.outbox("invitation_accepted"), [])
        # Money, job and security emails stay.
        await self.act(w["owner"], w["c"], w["worker_request"], "approve")
        await self.ok(w["owner"], "PUT", f"/salary-profiles/{w['worker']['salary']}", {"payday_day": 9})
        await self.ok(w["owner"], "POST", f"/employments/{w['worker']['employment']}/end", {})
        self.assertEqual({r.kind for r in await self.outbox()},
                         {"invitation", "request_approved", "pay_terms_changed", "employment_ended"})
        response = await self.call(w["worker"], "PATCH", "/auth/preferences", {"language": "de"})
        self.assertEqual(response.status_code, 422)
        self.assertEqual((await self.call(None, "GET", "/auth/preferences")).status_code, 401)

    async def test_language(self) -> None:
        w = await self.world()
        await self.clear()
        await self.ok(w["worker"], "PATCH", "/auth/preferences", {"language": "en"})
        await self.act(w["owner"], w["c"], w["worker_request"], "approve")
        await self.act(w["owner"], w["c"], w["other_request"], "approve")
        await self.sent(w["owner"], w["c"], "guest@example.com", language="en")
        subjects = {m.to: m.subject for m in await self.deliver()}
        self.assertEqual(subjects["worker@example.com"], "Request approved, not paid yet")
        self.assertEqual(subjects["other@example.com"], "Запрос одобрен, но ещё не выплачен")
        self.assertEqual(subjects["guest@example.com"], "Alpha invites you to ARQAU")

    async def test_the_action_and_its_email_are_saved_together(self) -> None:
        w = await self.world()
        guest = await self.register("guest@example.com")
        offer = await self.sent(w["owner"], w["c"], "guest@example.com")
        before = await self.snapshot()
        calls = (
            (w["owner"], "POST", f"/employers/{w['c']}/invitations", {"email": "n@example.com", "monthly_salary_amount_minor": 5}),
            (guest, "POST", "/invitations/accept", {"token": invitation_token(offer)}),
            (w["worker"], "POST", "/ewa/request", {"amount_minor": 700}),
            (w["owner"], "POST", f"/ewa/employers/{w['c']}/requests/{w['worker_request']}/approve", None),
            (w["owner"], "PUT", f"/salary-profiles/{w['worker']['salary']}", {"monthly_salary_amount_minor": 5}),
            (w["owner"], "POST", f"/employments/{w['worker']['employment']}/end", {}),
        )
        for user, method, path, body in calls:
            with self.subTest(path=path), patch("app.services.notification_service.enqueue", side_effect=OSError("db")):
                with self.assertRaises(OSError):
                    await self.call(user, method, path, body)
                self.assertEqual(await self.snapshot(), before)


class DeliveryTests(EmailCase):
    async def one(self) -> EmailOutbox:
        w = await self.world()
        await self.clear()
        await self.act(w["owner"], w["c"], w["worker_request"], "approve")
        [row] = await self.outbox()
        return row

    async def test_sent_once_however_many_workers(self) -> None:
        await self.one()
        provider = FakeProvider()
        await asyncio.gather(*(deliver_one(self.sessions, provider) for _ in range(5)))
        self.assertEqual(len(provider.calls), 1)
        [row] = await self.outbox()
        self.assertEqual((row.status, row.attempts, row.provider_message_id, row.last_error), ("sent", 1, "msg-1", None))

    async def test_a_failure_changes_nothing_but_the_email(self) -> None:
        await self.one()
        before = await self.rows("SELECT status FROM wage_access_requests ORDER BY id")
        await self.deliver(FakeProvider(DeliveryError("http_503", retry=True)))
        self.assertEqual(await self.rows("SELECT status FROM wage_access_requests ORDER BY id"), before)
        [row] = await self.outbox()
        self.assertEqual((row.status, row.last_error, row.attempts), ("pending", "http_503", 1))

    async def test_retries_are_spaced_bounded_and_use_one_key(self) -> None:
        row = await self.one()
        provider = FakeProvider(*[DeliveryError("network_ConnectError", retry=True)] * 20)
        now = datetime.utcnow() + timedelta(seconds=1)
        self.assertLess(sum(RETRY_AFTER, timedelta()), RETRY_WINDOW)
        for attempt in range(1, MAX_ATTEMPTS + 1):
            self.assertTrue(await deliver_one(self.sessions, provider, now))
            [row] = await self.outbox()
            self.assertEqual(row.attempts, attempt)
            if attempt < MAX_ATTEMPTS:
                self.assertEqual(row.next_attempt_at, now + RETRY_AFTER[attempt - 1])
                self.assertFalse(await deliver_one(self.sessions, provider, row.next_attempt_at - timedelta(seconds=1)))
                now = row.next_attempt_at
        self.assertEqual((row.status, row.last_error), ("failed", "network_ConnectError"))
        self.assertFalse(await deliver_one(self.sessions, provider, now + timedelta(days=9)))
        self.assertEqual(len(provider.calls), MAX_ATTEMPTS)
        self.assertEqual({key for _, key in provider.calls}, {row.id})
        self.assertEqual(len({(m.html, m.text, m.subject) for m, _ in provider.calls}), 1)

    async def test_a_permanent_refusal_is_not_repeated(self) -> None:
        await self.one()
        provider = FakeProvider(DeliveryError("http_422", retry=False))
        await self.deliver(provider)
        self.assertEqual([(r.status, r.last_error) for r in await self.outbox()], [("failed", "http_422")])
        self.assertEqual(len(provider.calls), 1)

    async def test_a_worker_that_died_gives_the_email_back(self) -> None:
        await self.one()
        now = datetime.utcnow() + timedelta(seconds=1)

        class Dies(FakeProvider):
            async def send(self, message, key):
                await super().send(message, key)
                raise asyncio.CancelledError

        dead = Dies()
        with self.assertRaises(asyncio.CancelledError):
            await deliver_one(self.sessions, dead, now)
        self.assertEqual([r.status for r in await self.outbox()], ["sending"])
        provider = FakeProvider()
        self.assertFalse(await deliver_one(self.sessions, provider, now + LEASE / 2))
        self.assertTrue(await deliver_one(self.sessions, provider, now + LEASE))
        self.assertEqual(provider.calls[0][1], dead.calls[0][1])  # the provider recognises the repeat
        self.assertEqual([r.status for r in await self.outbox()], ["sent"])

    async def test_no_attempt_after_the_provider_forgot_the_key(self) -> None:
        await self.one()
        now = datetime.utcnow() + timedelta(seconds=1)
        await deliver_one(self.sessions, FakeProvider(DeliveryError("http_500", retry=True)), now)
        late = FakeProvider()
        self.assertFalse(await deliver_one(self.sessions, late, now + RETRY_WINDOW + timedelta(minutes=1)))
        self.assertEqual(([r.status for r in await self.outbox()], late.calls), (["failed"], []))

    async def test_a_slow_worker_cannot_overwrite_the_one_that_took_over(self) -> None:
        await self.one()
        now, sessions, provider = datetime.utcnow() + timedelta(seconds=1), self.sessions, FakeProvider()

        class Slow(FakeProvider):
            async def send(self, message, key):
                await deliver_one(sessions, provider, now + LEASE)
                raise DeliveryError("timeout", retry=True)

        await deliver_one(self.sessions, Slow(), now)
        self.assertEqual([(r.status, r.attempts) for r in await self.outbox()], [("sent", 2)])

    async def test_the_same_event_is_saved_once(self) -> None:
        await self.one()
        async with self.sessions() as session:
            for _ in range(3):
                await email_service.enqueue(session, kind="request_approved", key="same", email="a@example.com", data={})
            await session.commit()
        self.assertEqual(len([r for r in await self.outbox() if r.dedupe_key == "same"]), 1)

    async def test_without_a_provider_nothing_is_called_sent(self) -> None:
        w = await self.world()
        with patch.object(httpx.AsyncClient, "post", side_effect=AssertionError("network")):
            await self.deliver(LogProvider())
        self.assertEqual({r.status for r in await self.outbox()} - {"cancelled"}, {"not_sent"})
        [shown] = await self.ok(w["owner"], "GET", f"/employers/{w['c']}/invitations")
        self.assertEqual((shown["status"], shown["email_status"]), ("pending", "not_sent"))

    async def test_withdrawn_and_expired_invitations_are_not_sent(self) -> None:
        w = await self.world()
        late = await self.sent(w["owner"], w["c"], "late@example.com")
        await self.expire(late)
        await self.ok(w["owner"], "POST", f"/employers/{w['c']}/invitations/{w['invitation']}/withdraw")
        recipients = [m.to for m in await self.deliver()]
        self.assertNotIn("late@example.com", recipients)
        self.assertNotIn("invitee@example.com", recipients)

    async def test_logs_never_contain_addresses_links_or_keys(self) -> None:
        w = await self.world()
        tokens = [invitation_token(w["invitation"])]
        await self.sent(w["owner"], w["c"], "guest@example.com")

        def answer(request):
            return httpx.Response(500, json={"name": "application_error", "message": "bad guest@example.com re_secret_key"})

        provider = ResendProvider("re_secret_key", "ARQAU <a@arqau.example>", httpx.MockTransport(answer))
        with self.assertLogs(level=logging.DEBUG) as logs:
            await self.deliver(provider)
        ours = "\n".join(line for line in logs.output if "aiosqlite" not in line)
        self.assertIn("http_500_application_error", ours)
        for secret in ("@example.com", "re_secret_key", *tokens):
            self.assertNotIn(secret, ours)
        stored = json.dumps([(r.last_error, r.data) for r in await self.outbox()])
        for secret in ("@example.com", "re_secret_key", *tokens, str(SALARY)):
            self.assertNotIn(secret, stored)

    async def test_the_worker_wakes_up_and_survives_errors(self) -> None:
        w = await self.world()
        provider = FakeProvider(ValueError("template"))
        with patch.object(email_service, "get_provider", return_value=provider):
            stop = asyncio.Event()
            worker = asyncio.create_task(email_service.run_worker(stop))
            try:
                for person in ("worker", "other"):
                    await self.act(w["owner"], w["c"], w[f"{person}_request"], "approve")
                for _ in range(200):
                    if any(m.to == "other@example.com" for m, _ in provider.calls):
                        break
                    await asyncio.sleep(0.02)
                else:
                    self.fail("the worker did not notice a new email")
            finally:
                await email_service.stop_worker(worker, stop)
                email_service._wake = None
            self.assertIsNone(worker.exception())  # it stopped by itself, not by force

    async def test_stopping_lets_the_email_in_progress_finish(self) -> None:
        await self.one()
        started = asyncio.Event()

        class Slow(FakeProvider):
            async def send(self, message, key):
                started.set()
                await asyncio.sleep(0.2)
                return await super().send(message, key)

        with patch.object(email_service, "get_provider", return_value=Slow()):
            stop = asyncio.Event()
            worker = asyncio.create_task(email_service.run_worker(stop))
            await started.wait()
            await email_service.stop_worker(worker, stop)
            email_service._wake = None
        self.assertEqual([r.status for r in await self.outbox()], ["sent"])


class PreviewTests(EmailCase):
    async def get(self, path="", host="127.0.0.1:8000", client="127.0.0.1"):
        site = FastAPI()
        site.include_router(dev_emails.router)
        site.dependency_overrides = app.dependency_overrides
        transport = httpx.ASGITransport(app=site, client=(client, 5000))
        async with httpx.AsyncClient(transport=transport, base_url=f"http://{host}") as browser:
            return await browser.get(f"/dev/emails{path}")

    async def test_shows_what_was_captured_even_after_things_moved_on(self) -> None:
        w = await self.world()
        await self.clear()
        for step in ("approve", "pay"):
            await self.act(w["owner"], w["c"], w["worker_request"], step)
            await self.deliver(LogProvider())
        page = (await self.get()).text
        self.assertIn("None of these emails was sent", page)
        self.assertIn("ещё не выплачен", page)
        self.assertIn("отметил запрос как выплаченный", page)
        approved = (await self.outbox("request_approved"))[0].id
        self.assertIn("Деньги пока не отправлены", (await self.get(f"/{approved}")).text)
        self.assertEqual((await self.get("/unknown")).status_code, 404)

    async def test_a_changed_secret_key_does_not_break_the_page(self) -> None:
        await self.world()
        with patch.dict("os.environ", {"SECRET_KEY": "another-secret-with-more-than-thirty-two-characters"}):
            self.assertEqual((await self.get()).status_code, 200)

    async def test_only_this_computer(self) -> None:
        for change in ({"client": "10.0.0.5"}, {"host": "evil.example"}, {"host": "192.168.1.5:8000"}):
            self.assertEqual((await self.get(**change)).status_code, 404, change)
        # Not part of the product unless it was asked for.
        self.assertEqual((await self.client.get("/dev/emails", headers={"Host": "localhost"})).status_code, 404)


class ResendTests(unittest.IsolatedAsyncioTestCase):
    MESSAGE = Message("a@example.com", "Subject", "<p>x</p>", "x")

    async def send(self, answer):
        provider = ResendProvider("re_test", "ARQAU <no-reply@arqau.example>", httpx.MockTransport(answer))
        return await provider.send(self.MESSAGE, "key-1")

    async def test_the_request_follows_the_documentation(self) -> None:
        seen = []

        def answer(request: httpx.Request):
            seen.append(request)
            return httpx.Response(200, json={"id": "abc"})

        self.assertEqual(await self.send(answer), "abc")
        [request] = seen
        self.assertEqual((request.method, str(request.url)), ("POST", "https://api.resend.com/emails"))
        self.assertEqual((request.headers["authorization"], request.headers["idempotency-key"]), ("Bearer re_test", "key-1"))
        self.assertEqual(json.loads(request.content), {
            "from": "ARQAU <no-reply@arqau.example>", "to": ["a@example.com"], "subject": "Subject",
            "html": "<p>x</p>", "text": "x"})

    async def test_which_answers_are_worth_repeating(self) -> None:
        for status, name, retry in (
            (400, "validation_error", False), (401, "missing_api_key", True), (403, "validation_error", True),
            (409, "concurrent_idempotent_requests", True), (409, "invalid_idempotent_request", False),
            (422, "invalid_from_address", False), (429, "daily_quota_exceeded", True), (500, "application_error", True),
        ):
            with self.subTest(status=status, name=name), self.assertRaises(DeliveryError) as caught:
                await self.send(lambda _: httpx.Response(status, json={"name": name, "message": "a@example.com"}))
            self.assertEqual((caught.exception.retry, caught.exception.code), (retry, f"http_{status}_{name}"))
        with self.assertRaises(DeliveryError) as caught:
            await self.send(lambda _: httpx.Response(429, headers={"Retry-After": "90"}, text="not json"))
        self.assertEqual((caught.exception.wait, caught.exception.code), (timedelta(seconds=90), "http_429"))
        for failure in (httpx.ConnectError("x"), httpx.ReadTimeout("x")):
            def broken(_, failure=failure):
                raise failure
            with self.assertRaises(DeliveryError) as caught:
                await self.send(broken)
            self.assertTrue(caught.exception.retry)


class SettingsTests(unittest.TestCase):
    GOOD = dict(environment="development", email_provider="resend", resend_api_key="re_x",
                email_from="ARQAU <no-reply@arqau.example>", app_public_url="https://arqau.example")

    def test_nothing_is_sent_unless_it_is_configured(self) -> None:
        with patch.dict("os.environ", {}, clear=False) as env:
            env.pop("EMAIL_PROVIDER", None)
            self.assertEqual(get_settings().email_provider, "log")
        self.assertFalse(get_provider(Settings(environment="development")).delivers)
        self.assertTrue(get_provider(Settings(**self.GOOD)).delivers)
        self.assertNotIn("re_x", repr(Settings(**self.GOOD)))

    def test_incomplete_settings_stop_the_start(self) -> None:
        for change in ({"resend_api_key": ""}, {"email_from": "ARQAU"}, {"app_public_url": "http://arqau.example"},
                       {"app_public_url": "https://arqau.example/x"}, {"environment": "testing"},
                       {"email_preview": True}, {"email_provider": "smtp"}):
            with self.subTest(change=change), self.assertRaises(ValidationError):
                Settings(**{**self.GOOD, **change})


class _Links(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.links, self.tags, self.lang = [], set(), None

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        self.tags.add(tag)
        if tag == "html":
            self.lang = attrs.get("lang")
        if tag == "a":
            self.links.append(attrs["href"])
        if tag == "img":
            assert "alt" in attrs


class TemplateTests(unittest.TestCase):
    def all(self, language: str) -> dict[str, templates.Email]:
        base = {"company": "Пример & Co", "url": f"{SITE}/dashboard"}
        return {
            "invitation": templates.invitation(language, inviter="Марат", email="a@example.com",
                                               expires_at=datetime(2026, 12, 31, 20), **base),
            "accepted": templates.invitation_accepted(language, person="Ann", **base),
            "new": templates.request_new(language, department="Sales", **base),
            "approved": templates.request_approved(language, **base),
            "rejected": templates.request_rejected(language, explanation="", **base),
            "paid": templates.request_paid(language, **base),
            "ended": templates.employment_ended(language, last_day="2026-12-24", **base),
            "pay": templates.pay_terms_changed(language, **base),
            "details": templates.details_changed(language, fields=["department_id"], **base),
        }

    def test_every_email_in_both_languages(self) -> None:
        for language in ("ru", "en"):
            for name, email in self.all(language).items():
                with self.subTest(language=language, email=name):
                    message = templates.render(email, to="a@example.com", language=language, site=SITE)
                    page = _Links()
                    page.feed(message.html)
                    self.assertEqual((page.lang, set(page.links)), (language, {email.action[1]}))
                    self.assertFalse(page.tags & {"script", "form", "link", "iframe"})
                    self.assertIn("Пример &amp; Co", message.html)
                    self.assertNotIn("₸", message.html + message.text)
                    self.assertNotIn("None", message.text)
                    self.assertIn(email.action[1], message.text)
                    self.assertLess(len(message.html), 100_000)  # Gmail cuts longer ones
                    visible = re.sub(r"<[^>]+>|Пример|Марат|&\w+;", "", message.html.split("</head>")[1])
                    self.assertEqual(bool(re.search("[а-яё]", visible, re.I)), language == "ru")
                    self.assertNotRegex(message.html, r"gradient|box-shadow")

    def test_the_expiry_is_a_local_day(self) -> None:
        self.assertIn(("Valid until", "1 January 2027"), self.all("en")["invitation"].facts)

    def test_names_cannot_carry_links_or_break_the_subject(self) -> None:
        self.assertEqual(templates.clean("Win https://evil.example/x now\r\nBcc: a@b.c\u202e"), "Win now Bcc: a@b.c")
        self.assertEqual(templates.clean("WWW.evil.example"), "")
        self.assertEqual(len(templates.clean("x" * 500)), 80)


if __name__ == "__main__":
    unittest.main()
