"""Migration 9d6b3c7e1f28: which department an existing request belongs to.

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
BEFORE, AFTER = "8c5f1e2a9d64", "9d6b3c7e1f28"

DATA = (
    "INSERT INTO users (id, email, hashed_password, role) VALUES ('u1','1@x.kz','h','employee'), ('u2','2@x.kz','h','employee')",
    "INSERT INTO employers (id, legal_name) VALUES ('a','A'), ('b','B')",
    "INSERT INTO departments (id, employer_id, name, name_key) VALUES ('da','a','Sales','sales'), ('db','b','Sales','sales')",
    "INSERT INTO employees (id, user_id) VALUES ('p1','u1'), ('p2','u2')",
    "INSERT INTO employments (id, employee_id, employer_id, status, department_id) VALUES "
    "('stayed','p1','a','active','da'), ('edited','p2','a','active','da')",
    "INSERT INTO audit_logs (id, action, entity_type, entity_id, created_at) VALUES "
    "('l','EMPLOYMENT_UPDATED','employment','edited','2026-02-01')",
    "INSERT INTO wage_access_requests (id, user_id, amount_minor, status, employer_id, employment_id, idempotency_key) VALUES "
    "('sure','u1',100,'paid','a','stayed','k1'), ('unsure','u2',200,'pending','a','edited',NULL), "
    "('legacy','u1',300,'paid',NULL,NULL,NULL)",
)
KEPT = "SELECT id, user_id, amount_minor, status, employer_id, employment_id, idempotency_key FROM wage_access_requests ORDER BY id"


class RequestDepartmentMigrationTests(unittest.TestCase):
    def test_only_certain_departments_are_filled_in(self) -> None:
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
                        run("SELECT id, department_id FROM wage_access_requests ORDER BY id"),
                        [("legacy", None), ("sure", "da"), ("unsure", None)],
                    )
                    with self.assertRaises(IntegrityError):  # another company's department
                        run("UPDATE wage_access_requests SET department_id = 'db' WHERE id = 'sure'")
                    with self.assertRaises(IntegrityError):  # the unique key survived the rebuild
                        run("UPDATE wage_access_requests SET idempotency_key = 'k1' WHERE id = 'unsure'")
                    command.downgrade(config, BEFORE)
                    self.assertEqual(run(KEPT), before)


if __name__ == "__main__":
    unittest.main()
