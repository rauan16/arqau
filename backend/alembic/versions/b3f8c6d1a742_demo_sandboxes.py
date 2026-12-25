"""Private copies of the sample company for the public demo.

Only adds: a table and an empty mark on accounts and companies. No existing row
changes, and an empty mark means a real record.

Revision ID: b3f8c6d1a742
Revises: a7e4d2b95c13
"""

import sqlalchemy as sa
from alembic import op

revision = "b3f8c6d1a742"
down_revision = "a7e4d2b95c13"
branch_labels = None
depends_on = None

MARKED = ("users", "employers")


def upgrade() -> None:
    op.create_table(
        "demo_sandboxes",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("expires_at", sa.DateTime(), nullable=False),
        sa.Column("owner_id", sa.String(), nullable=True),
        sa.Column("manager_id", sa.String(), nullable=True),
        sa.Column("employee_id", sa.String(), nullable=True),
    )
    op.create_index("ix_demo_sandboxes_expires_at", "demo_sandboxes", ["expires_at"])
    for table in MARKED:
        with op.batch_alter_table(table) as batch_op:
            batch_op.add_column(sa.Column("demo_sandbox_id", sa.String(), nullable=True))
            batch_op.create_foreign_key(f"fk_{table}_demo_sandbox", "demo_sandboxes", ["demo_sandbox_id"], ["id"])
        op.create_index(f"ix_{table}_demo_sandbox_id", table, ["demo_sandbox_id"])


def downgrade() -> None:
    for table in MARKED:
        op.drop_index(f"ix_{table}_demo_sandbox_id", table_name=table)
        with op.batch_alter_table(table) as batch_op:
            batch_op.drop_constraint(f"fk_{table}_demo_sandbox", type_="foreignkey")
            batch_op.drop_column("demo_sandbox_id")
    op.drop_table("demo_sandboxes")
