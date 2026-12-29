"""A reserve that ARQAU keeps up to date until the next pay. Only adds a column, off for everyone.

Revision ID: e8c3f6a1d470
Revises: d7b2e5f8a309
"""

import sqlalchemy as sa
from alembic import op

revision = "e8c3f6a1d470"
down_revision = "d7b2e5f8a309"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("financial_settings", sa.Column("reserve_auto", sa.Boolean(), nullable=False, server_default=sa.false()))


def downgrade() -> None:
    op.drop_column("financial_settings", "reserve_auto")
