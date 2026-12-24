"""Migration 7e3a8b0d2f51 adds planning without touching existing rows.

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
BEFORE, AFTER = "6d2f7a9c1e40", "7e3a8b0d2f51"


class PlannedBillsMigrationTests(unittest.TestCase):
    def test_existing_goals_survive_upgrade_and_downgrade(self) -> None:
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

            goals = "SELECT id, title, target_minor, current_minor FROM goals"
            with patch.dict(os.environ, {"DATABASE_URL": url, "APP_ENV": "testing"}):
                command.upgrade(config, BEFORE)
                asyncio.run(run(
                    "INSERT INTO users (id, email, hashed_password, role) VALUES ('u','u@x.kz','h','employee')",
                    "INSERT INTO goals (id, user_id, title, target_minor, current_minor) VALUES ('g','u','Trip',500,100)",
                ))
                before = asyncio.run(run(goals))
                command.upgrade(config, AFTER)
                self.assertEqual(asyncio.run(run(goals)), before)
                self.assertEqual(
                    asyncio.run(run("SELECT monthly_plan_minor, month_saved_minor, saved_month FROM goals")),
                    [(None, None, None)],
                )
                asyncio.run(run(
                    "INSERT INTO planned_bills (id, user_id, title, amount_minor, due_date, due_day, repeats_monthly) "
                    "VALUES ('b','u','Rent',5,'2026-12-31',31,true)",
                    "INSERT INTO financial_settings (user_id, reserve_minor) VALUES ('u', 0)",
                ))
                command.downgrade(config, BEFORE)
                self.assertEqual(asyncio.run(run(goals)), before)
                command.upgrade(config, AFTER)
                self.assertEqual(asyncio.run(run("SELECT id FROM planned_bills")), [])


if __name__ == "__main__":
    unittest.main()
