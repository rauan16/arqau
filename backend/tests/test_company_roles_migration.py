"""Migration 8c5f1e2a9d64: roles, departments and per-company names.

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
BEFORE, AFTER = "7e3a8b0d2f51", "8c5f1e2a9d64"

COMPANIES = (
    "INSERT INTO users (id, email, hashed_password, role) VALUES "
    "('boss','b@x.kz','h','employee'), ('u','u@x.kz','h','employee')",
    "INSERT INTO employers (id, legal_name) VALUES ('a','A'), ('b','B')",
    "INSERT INTO employer_admins (id, user_id, employer_id) VALUES ('m','boss','a')",
    "INSERT INTO employees (id, user_id, display_name, external_employee_id) VALUES ('e','u','Typed by A','A-7')",
    "INSERT INTO employments (id, employee_id, employer_id, status, start_date, created_at) VALUES "
    "('late','e','b','invited','2026-02-01','2026-02-01'), ('first','e','a','active','2026-01-01','2026-01-01')",
    "INSERT INTO salary_profiles (id, employment_id, monthly_salary_amount_minor, effective_from) "
    "VALUES ('s','first',500,'2026-01-01')",
)
KEPT = "SELECT e.id, e.status, s.monthly_salary_amount_minor FROM employments e " \
       "LEFT JOIN salary_profiles s ON s.employment_id = e.id ORDER BY e.id"


class CompanyRolesMigrationTests(unittest.TestCase):
    def test_owners_keep_their_rights_and_names_stay_in_one_company(self) -> None:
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

            def refused(statement):
                with self.assertRaises(IntegrityError, msg=statement):
                    run(statement)

            with patch.dict(os.environ, {"DATABASE_URL": url, "APP_ENV": "testing"}):
                command.upgrade(config, BEFORE)
                run(*COMPANIES)
                before = run(KEPT)
                command.upgrade(config, AFTER)

                self.assertEqual(run(KEPT), before)
                self.assertEqual(run("SELECT role, department_id FROM employer_admins"), [("owner", None)])
                self.assertEqual(
                    run("SELECT id, display_name, external_employee_id FROM employments ORDER BY id"),
                    [("first", "Typed by A", "A-7"), ("late", None, None)],
                )

                run("INSERT INTO departments (id, employer_id, name, name_key) VALUES ('da','a','Sales','sales'), "
                    "('db','b','Sales','sales')",
                    "UPDATE employments SET department_id = 'da' WHERE id = 'first'",
                    "INSERT INTO employer_admins (id, user_id, employer_id, role, department_id) "
                    "VALUES ('mgr','u','a','manager','da')")
                # The database itself keeps companies apart.
                refused("UPDATE employments SET department_id = 'db' WHERE id = 'first'")
                refused("UPDATE employer_admins SET department_id = 'db' WHERE id = 'mgr'")
                refused("UPDATE employer_admins SET role = 'owner' WHERE id = 'mgr'")
                refused("UPDATE employer_admins SET role = 'boss' WHERE id = 'm'")
                refused("INSERT INTO departments (id, employer_id, name, name_key) VALUES ('d2','a','SALES','sales')")
                refused("UPDATE employments SET end_date = '2025-01-01' WHERE id = 'first'")

                command.downgrade(config, BEFORE)
                self.assertEqual(run(KEPT), before)
                # Older code would give a manager every right, so managers do not survive.
                self.assertEqual(run("SELECT id FROM employer_admins"), [("m",)])
                refused("UPDATE employments SET end_date = '2025-01-01' WHERE id = 'first'")
                command.upgrade(config, AFTER)
                self.assertEqual(run("SELECT role FROM employer_admins"), [("owner",)])


if __name__ == "__main__":
    unittest.main()
