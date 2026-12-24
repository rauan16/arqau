"""Migration a7e4d2b95c13: invitations by email change no existing row.

Runs on SQLite. Set MIGRATION_TEST_DATABASE_URL to an empty, throwaway
PostgreSQL database to run the same checks there.
"""

import asyncio
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from alembic import command
from alembic.config import Config
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import create_async_engine

ROOT = Path(__file__).resolve().parents[1]
BEFORE, AFTER = "9d6b3c7e1f28", "a7e4d2b95c13"

DATA = (
    "INSERT INTO users (id, email, hashed_password, role) VALUES ('u1','1@x.kz','h','employee'), ('u2','2@x.kz','h','employee')",
    "INSERT INTO employers (id, legal_name) VALUES ('a','A'), ('b','B')",
    "INSERT INTO departments (id, employer_id, name, name_key) VALUES ('da','a','Sales','sales'), ('db','b','Sales','sales')",
    "INSERT INTO employees (id, user_id) VALUES ('p1','u1'), ('p2','u2')",
    "INSERT INTO employments (id, employee_id, employer_id, status, department_id) VALUES "
    "('works','p1','a','active','da'), ('old_offer','p2','a','invited',NULL)",
)
KEPT = (
    "SELECT u.id, u.email, u.hashed_password, u.role, e.id, e.status, e.department_id FROM users u "
    "JOIN employees p ON p.user_id = u.id JOIN employments e ON e.employee_id = p.id ORDER BY u.id"
)
INVITE = (
    "INSERT INTO invitations (id, employer_id, email, token_hash, status, expires_at, language, invited_by_user_id, "
    "department_id, monthly_salary_amount_minor, currency, pay_schedule, start_date, created_at) VALUES "
    "('{0}','a','{1}','{0}','{2}','2026-02-01','ru','u1',{3},5,'KZT','monthly','2026-01-01','2026-01-01')"
)


class InvitationMigrationTests(unittest.TestCase):
    def test_upgrade_and_downgrade(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            url = os.getenv("MIGRATION_TEST_DATABASE_URL") or (
                f"sqlite+aiosqlite:///{(Path(directory) / 'm.db').as_posix()}"
            )
            config = Config(str(ROOT / "alembic.ini"))
            config.set_main_option("script_location", str(ROOT / "alembic"))

            async def execute(statements):
                engine = create_async_engine(url)
                rows = []
                try:
                    async with engine.begin() as connection:
                        if url.startswith("sqlite"):
                            await connection.execute(text("PRAGMA foreign_keys=ON"))
                        for statement in statements:
                            result = await connection.execute(text(statement))
                            if result.returns_rows:
                                rows = [tuple(row) for row in result]
                finally:
                    await engine.dispose()
                return rows

            def run(*statements):
                return asyncio.run(execute(statements))

            with patch.dict(os.environ, {"DATABASE_URL": url, "APP_ENV": "testing"}):
                command.upgrade(config, BEFORE)
                run(*DATA)
                before = run(KEPT)
                for _ in range(2):  # and once more after going back
                    command.upgrade(config, AFTER)
                    self.assertEqual(run(KEPT), before)
                    self.assertEqual(
                        [(language, bool(a), bool(b)) for language, a, b in
                         run("SELECT language, email_new_requests, email_company_updates FROM users")],
                        [(None, True, True)] * 2)
                    run(INVITE.format("i1", "x@x.kz", "pending", "'da'"), INVITE.format("i2", "x@x.kz", "replaced", "NULL"))
                    for refused in (
                        INVITE.format("i3", "x@x.kz", "pending", "NULL"),  # a second open one
                        INVITE.format("i1", "y@x.kz", "pending", "NULL"),  # the same token
                        INVITE.format("i4", "z@x.kz", "pending", "'db'"),  # another company's department
                    ):
                        with self.assertRaises(IntegrityError):
                            run(refused)
                    command.downgrade(config, BEFORE)
                    self.assertEqual(run(KEPT), before)


if __name__ == "__main__":
    unittest.main()
