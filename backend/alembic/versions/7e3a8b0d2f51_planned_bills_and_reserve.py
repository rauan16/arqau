"""Planned bills, reserve and monthly goal plans, plus owner indexes.

Additive: new tables, nullable goal columns and indexes. No row is changed.

Revision ID: 7e3a8b0d2f51
Revises: 6d2f7a9c1e40
"""

import sqlalchemy as sa
from alembic import op

revision = "7e3a8b0d2f51"
down_revision = "6d2f7a9c1e40"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "planned_bills",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("user_id", sa.String(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("title", sa.String(), nullable=False),
        sa.Column("amount_minor", sa.Integer(), nullable=False),
        sa.Column("category", sa.String(), nullable=True),
        sa.Column("due_date", sa.Date(), nullable=False),
        sa.Column("due_day", sa.Integer(), nullable=False),
        sa.Column("repeats_monthly", sa.Boolean(), nullable=False),
        sa.Column("paid_on", sa.Date(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=True),
        sa.CheckConstraint("amount_minor > 0", name="ck_planned_bills_amount_positive"),
    )
    op.create_index("ix_planned_bills_user_id", "planned_bills", ["user_id"])
    op.create_table(
        "financial_settings",
        sa.Column("user_id", sa.String(), sa.ForeignKey("users.id"), primary_key=True),
        sa.Column("reserve_minor", sa.Integer(), nullable=True),
        sa.Column("carried_over_minor", sa.Integer(), nullable=True),
        sa.Column("carried_over_month", sa.String(7), nullable=True),
        sa.Column("updated_at", sa.DateTime(), nullable=True),
    )
    op.add_column("goals", sa.Column("monthly_plan_minor", sa.Integer(), nullable=True))
    op.add_column("goals", sa.Column("month_saved_minor", sa.Integer(), nullable=True))
    op.add_column("goals", sa.Column("saved_month", sa.String(7), nullable=True))
    op.create_index("ix_transactions_user_date", "transactions", ["user_id", "date"])
    op.create_index("ix_budgets_user_id", "budgets", ["user_id"])
    op.create_index("ix_goals_user_id", "goals", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_goals_user_id", table_name="goals")
    op.drop_index("ix_budgets_user_id", table_name="budgets")
    op.drop_index("ix_transactions_user_date", table_name="transactions")
    with op.batch_alter_table("goals") as batch_op:
        batch_op.drop_column("saved_month")
        batch_op.drop_column("month_saved_minor")
        batch_op.drop_column("monthly_plan_minor")
    op.drop_table("financial_settings")
    op.drop_index("ix_planned_bills_user_id", table_name="planned_bills")
    op.drop_table("planned_bills")
