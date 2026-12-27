"""Provider failures over real HTTP: the real client library against a local server."""

import json
import threading
import time
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from unittest import mock

import httpx2 as httpx

from app.config import provider_base_url
from app.main import app
from app.services.ai_copilot import OpenAICopilotProvider, _provider_pause, get_copilot_provider
from tests.test_p0_ewa_lifecycle import EwaLifecycleCase

ANSWER = {"response": "Вы заработали деньги в этом периоде, подробности в приложении.",
          "key_facts": [], "data_limitations": [], "suggested_questions": []}


def completion(content, finish="stop") -> bytes:
    return json.dumps({
        "id": "x", "object": "chat.completion", "created": 1, "model": "m",
        "choices": [{"index": 0, "finish_reason": finish, "message": {"role": "assistant", "content": content}}],
    }).encode()


class ProviderFailures(EwaLifecycleCase):
    async def asyncSetUp(self) -> None:
        await super().asyncSetUp()
        self.status, self.body, self.delay, self.seen = 200, b"", 0.0, []
        case = self

        class Handler(BaseHTTPRequestHandler):
            def do_POST(self):
                case.seen.append(self.path)
                self.rfile.read(int(self.headers["Content-Length"]))
                time.sleep(case.delay)
                try:
                    self.send_response(case.status)
                    self.send_header("Content-Type", "application/json")
                    self.send_header("Content-Length", str(len(case.body)))
                    self.end_headers()
                    self.wfile.write(case.body)
                except OSError:
                    pass  # the client gave up first

            def log_message(self, *args):
                pass

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.use(f"http://127.0.0.1:{self.server.server_port}/v1")
        self.worker = (await self.company())["worker"]

    async def asyncTearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        await super().asyncTearDown()

    def use(self, base_url: str) -> None:
        patcher = mock.patch.dict("os.environ", {"OPENAI_BASE_URL": base_url})
        patcher.start()
        self.addCleanup(patcher.stop)
        provider = OpenAICopilotProvider("secret-key-value", "m", httpx.Timeout(1.0))
        app.dependency_overrides[get_copilot_provider] = lambda: provider

    async def ask(self) -> dict:
        response = await self.client.post(
            "/ai/chat", headers=self.worker["h"], json={"message": "Сколько я уже заработал?"})
        self.assertEqual(response.status_code, 200, response.text)
        self.assertNotIn("secret-key-value", response.text)
        return response.json()

    async def test_working_provider_is_used(self) -> None:
        self.body = completion(json.dumps(ANSWER))
        reply = await self.ask()
        self.assertTrue(reply["ai_metadata"]["generated"], reply["ai_metadata"])
        self.assertEqual(self.seen, ["/v1/chat/completions"])

    async def test_every_failure_gives_the_calculated_answer(self) -> None:
        error = b'{"error": {"message": "internal detail"}}'
        cases = (
            ("rate limit", 429, error, 0, "provider_rate_limited"),
            ("server error", 500, error, 0, "provider_http_error"),
            ("bad key", 401, error, 0, "provider_http_error"),
            ("no credit", 402, error, 0, "provider_no_credit"),
            ("empty", 200, completion(""), 0, "malformed_response"),
            ("not json", 200, completion("Hello"), 0, "malformed_response"),
            ("wrong shape", 200, completion('{"answer": 1}'), 0, "schema_invalid"),
            ("cut off", 200, completion('{"response": "Вы', "length"), 0, "provider_token_limit"),
            ("too slow", 200, completion(json.dumps(ANSWER)), 1.6, "provider_timeout"),
        )
        for name, status, body, delay, reason in cases:
            with self.subTest(name):
                _provider_pause.reset()
                self.status, self.body, self.delay = status, body, delay
                await self.assert_calculated(reason)

    async def test_a_refusing_provider_is_left_alone_for_a_while(self) -> None:
        """No credit (10 minutes) and "slow down" (30 seconds): the same honest reason, without a new call."""
        for status, reason, seconds in ((402, "provider_no_credit", 600), (429, "provider_rate_limited", 30)):
            with self.subTest(status):
                _provider_pause.reset()
                self.seen.clear()
                self.status, self.body = status, b'{"error": {"message": "internal detail"}}'
                for _ in range(3):
                    await self.assert_calculated(reason)
                self.assertEqual(len(self.seen), 1)
                # When the pause is over the assistant returns by itself.
                self.status, self.body = 200, completion(json.dumps(ANSWER))
                later = time.monotonic() + seconds
                with mock.patch.object(_provider_pause, "now", return_value=later - 5):
                    await self.assert_calculated(reason)
                with mock.patch.object(_provider_pause, "now", return_value=later + 5):
                    self.assertTrue((await self.ask())["ai_metadata"]["generated"])
                self.assertEqual(len(self.seen), 2)

    async def test_other_failures_do_not_pause(self) -> None:
        self.status, self.body = 500, b"{}"
        await self.assert_calculated("provider_http_error")
        self.status, self.body = 200, completion(json.dumps(ANSWER))
        self.assertTrue((await self.ask())["ai_metadata"]["generated"])

    async def test_the_whole_call_has_a_limit(self) -> None:
        """A provider that keeps the connection alive must not keep the person waiting."""
        self.body, self.delay = completion(json.dumps(ANSWER)), 0.8
        with mock.patch("app.services.ai_copilot.COPILOT_TOTAL_SECONDS", 0.2):
            await self.assert_calculated("provider_timeout")

    async def test_no_connection(self) -> None:
        self.use("http://127.0.0.1:9/v1")
        await self.assert_calculated("provider_connection_error", "provider_timeout")

    async def assert_calculated(self, *reasons: str) -> None:
        reply = await self.ask()
        self.assertFalse(reply["ai_metadata"]["generated"])
        self.assertIn(reply["ai_metadata"]["fallback_reason"], reasons)
        self.assertIn("Вы заработали", reply["response"])
        self.assertIn("₸", reply["response"])
        self.assertNotIn("internal detail", json.dumps(reply))


class BaseUrlTests(unittest.TestCase):
    def test_address_selection(self) -> None:
        with mock.patch.dict("os.environ", {"OPENAI_BASE_URL": ""}):
            self.assertIsNone(provider_base_url("sk-test"))
            self.assertEqual(provider_base_url("sk-or-test"), "https://openrouter.ai/api/v1")
        with mock.patch.dict("os.environ", {"OPENAI_BASE_URL": "http://localhost:1/v1"}):
            self.assertEqual(provider_base_url("sk-or-test"), "http://localhost:1/v1")
