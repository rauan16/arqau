"""Hourly pay and the shifts it is counted from. Only adds columns and a table.

Everyone who has a salary today keeps it: `pay_type` starts as "monthly".

Revision ID: d7b2e5f8a309
Revises: c4a9d7e2b816
"""

import sqlalchemy as sa
from alembic import op

revision = "d7b2e5f8a309"
down_revision = "c4a9d7e2b816"
branch_labels = None
depends_on = None

TABLES = ("salary_profiles", "invitations")


def upgrade() -> None:
    for table in TABLES:
        op.add_column(table, sa.Column("pay_type", sa.String(), nullable=False, server_default="monthly"))
        op.add_column(table, sa.Column("hourly_rate_minor", sa.Integer(), nullable=True))
    op.create_table(
        "work_shifts",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("employer_id", sa.String(), sa.ForeignKey("employers.id"), nullable=False),
        sa.Column("employment_id", sa.String(), sa.ForeignKey("employments.id"), nullable=False),
        sa.Column("work_date", sa.Date(), nullable=False),
        sa.Column("minutes", sa.Integer(), nullable=False),
        sa.Column("hourly_rate_minor", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(), nullable=False),
        sa.Column("recorded_by_user_id", sa.String(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("decided_by_user_id", sa.String(), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("decided_at", sa.DateTime(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.CheckConstraint("minutes > 0 AND minutes <= 1440 AND hourly_rate_minor > 0", name="ck_work_shifts_amounts"),
        sa.CheckConstraint("status IN ('waiting', 'approved', 'rejected')", name="ck_work_shifts_status"),
    )
    op.create_index("ix_work_shifts_employment_date", "work_shifts", ["employment_id", "work_date"])
    op.create_index("ix_work_shifts_employer_date", "work_shifts", ["employer_id", "work_date"])


def downgrade() -> None:
    op.drop_table("work_shifts")
    for table in TABLES:
        op.drop_column(table, "hourly_rate_minor")
        op.drop_column(table, "pay_type")
