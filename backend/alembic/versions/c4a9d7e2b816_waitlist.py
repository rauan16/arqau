"""Addresses left on the Early Access page. Only adds a table.

Revision ID: c4a9d7e2b816
Revises: b3f8c6d1a742
"""

import sqlalchemy as sa
from alembic import op

revision = "c4a9d7e2b816"
down_revision = "b3f8c6d1a742"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "waitlist_entries",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("email", sa.String(320), nullable=False, unique=True),
        sa.Column("language", sa.String(2), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("waitlist_entries")
