"""Migration d7b2e5f8a309: hourly pay is added, and nobody's salary changes.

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
BEFORE, AFTER = "c4a9d7e2b816", "d7b2e5f8a309"

DATA = (
    "INSERT INTO users (id, email, hashed_password, role) VALUES ('u1','1@x.kz','h','employee')",
    "INSERT INTO employers (id, legal_name) VALUES ('a','A')",
    "INSERT INTO employees (id, user_id) VALUES ('p1','u1')",
    "INSERT INTO employments (id, employee_id, employer_id, status) VALUES ('e1','p1','a','active')",
    "INSERT INTO salary_profiles (id, employment_id, currency, monthly_salary_amount_minor, effective_from, status) "
    "VALUES ('s1','e1','KZT',42000000,'2026-01-01','active')",
)
KEPT = "SELECT id, employment_id, currency, monthly_salary_amount_minor, status FROM salary_profiles"
SHIFT = ("INSERT INTO work_shifts (id, employer_id, employment_id, work_date, minutes, hourly_rate_minor, status, "
         "recorded_by_user_id, created_at) VALUES ('{}','a','e1','2026-02-07',{},250000,'{}','u1','2026-02-07')")


class ShiftPayMigrationTests(unittest.TestCase):
    def test_salaries_stay_and_wrong_shifts_are_refused(self) -> None:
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
                    self.assertEqual(run("SELECT pay_type, hourly_rate_minor FROM salary_profiles"), [("monthly", None)])
                    run(SHIFT.format("ok", 720, "approved"))
                    for minutes, state in ((0, "approved"), (1441, "approved"), (60, "paid")):
                        with self.assertRaises(IntegrityError):
                            run(SHIFT.format("bad", minutes, state))
                    command.downgrade(config, BEFORE)
                    self.assertEqual(run(KEPT), before)


if __name__ == "__main__":
    unittest.main()
