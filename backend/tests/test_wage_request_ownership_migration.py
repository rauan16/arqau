"""Backfill rules of migration 6d2f7a9c1e40, on a disposable database.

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
from sqlalchemy.ext.asyncio import create_async_engine

ROOT = Path(__file__).resolve().parents[1]
BEFORE, AFTER = "5c9e8f1a2b3d", "6d2f7a9c1e40"

SEED = [
    "INSERT INTO employers (id, legal_name) VALUES ('A','A'),('B','B')",
    "INSERT INTO employments (id, employee_id, employer_id, status) VALUES "
    "('one-A','e-one','A','active'),('two-A','e-two','A','active'),('two-B','e-two','B','inactive')",
    "INSERT INTO wage_access_requests (id, user_id, amount_minor, status) VALUES "
    "('audited','two',1,'pending'),('single','one',1,'pending'),('ambiguous','two',1,'pending')",
    "INSERT INTO audit_logs (id, action, entity_id, employer_id) VALUES "
    "('log','USER_REQUESTED_WITHDRAWAL','audited','A')",
]


class OwnershipMigrationTests(unittest.TestCase):
    def test_backfill_and_downgrade(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            url = os.getenv("MIGRATION_TEST_DATABASE_URL") or (
                f"sqlite+aiosqlite:///{(Path(directory) / 'm.db').as_posix()}"
            )
            config = Config(str(ROOT / "alembic.ini"))
            config.set_main_option("script_location", str(ROOT / "alembic"))

            async def run(*statements):
                engine = create_async_engine(url)
                rows = []
                async with engine.begin() as connection:
                    for statement in statements:
                        result = await connection.execute(text(statement))
                        if result.returns_rows:
                            rows = [tuple(row) for row in result]
                await engine.dispose()
                return rows

            with patch.dict(os.environ, {"DATABASE_URL": url, "APP_ENV": "testing"}):
                command.upgrade(config, BEFORE)
                users = [
                    f"INSERT INTO users (id, email, hashed_password, role) VALUES ('{u}','{u}@x.kz','h','employee')"
                    for u in ("one", "two")
                ]
                people = ["INSERT INTO employees (id, user_id) VALUES ('e-one','one'),('e-two','two')"]
                asyncio.run(run(*users, *people, *SEED))
                command.upgrade(config, AFTER)
                query = "SELECT id, employer_id, employment_id FROM wage_access_requests ORDER BY id"
                self.assertEqual(
                    asyncio.run(run(query)),
                    [("ambiguous", None, None), ("audited", "A", "two-A"), ("single", "A", "one-A")],
                )
                command.downgrade(config, BEFORE)
                self.assertEqual(len(asyncio.run(run("SELECT id FROM wage_access_requests"))), 3)
                command.upgrade(config, AFTER)


if __name__ == "__main__":
    unittest.main()
