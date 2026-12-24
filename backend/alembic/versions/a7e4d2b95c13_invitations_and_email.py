"""Invitations by email, the email outbox and email preferences.

Only adds: no existing row changes. Open offers made the old way (employments
with the status "invited") stay valid and are answered as before.

Revision ID: a7e4d2b95c13
Revises: 9d6b3c7e1f28
"""

import sqlalchemy as sa
from alembic import op

revision = "a7e4d2b95c13"
down_revision = "9d6b3c7e1f28"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("users") as batch_op:
        batch_op.add_column(sa.Column("language", sa.String(2), nullable=True))
        batch_op.add_column(sa.Column("email_new_requests", sa.Boolean(), nullable=False, server_default=sa.true()))
        batch_op.add_column(sa.Column("email_company_updates", sa.Boolean(), nullable=False, server_default=sa.true()))
    op.create_table(
        "invitations",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("employer_id", sa.String(), sa.ForeignKey("employers.id"), nullable=False),
        sa.Column("email", sa.String(), nullable=False),
        sa.Column("token_hash", sa.String(64), nullable=False, unique=True),
        sa.Column("status", sa.String(), nullable=False),
        sa.Column("expires_at", sa.DateTime(), nullable=False),
        sa.Column("language", sa.String(2), nullable=False),
        sa.Column("invited_by_user_id", sa.String(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("display_name", sa.String(), nullable=True),
        sa.Column("external_employee_id", sa.String(), nullable=True),
        sa.Column("department_id", sa.String(), nullable=True),
        sa.Column("monthly_salary_amount_minor", sa.Integer(), nullable=False),
        sa.Column("currency", sa.String(3), nullable=False),
        sa.Column("pay_schedule", sa.String(), nullable=False),
        sa.Column("payday_day", sa.Integer(), nullable=True),
        sa.Column("start_date", sa.DateTime(), nullable=False),
        sa.Column("employment_id", sa.String(), sa.ForeignKey("employments.id"), nullable=True),
        sa.Column("answered_at", sa.DateTime(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(
            ["department_id", "employer_id"], ["departments.id", "departments.employer_id"],
            name="fk_invitations_department",
        ),
    )
    op.create_index("ix_invitations_employer_created", "invitations", ["employer_id", "created_at"])
    op.create_index("ix_invitations_email", "invitations", ["email"])
    op.create_index(
        "uq_invitations_one_pending", "invitations", ["employer_id", "email"], unique=True,
        sqlite_where=sa.text("status = 'pending'"), postgresql_where=sa.text("status = 'pending'"),
    )
    op.create_table(
        "email_outbox",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("dedupe_key", sa.String(), nullable=False, unique=True),
        sa.Column("kind", sa.String(), nullable=False),
        sa.Column("recipient", sa.String(), nullable=False),
        sa.Column("recipient_user_id", sa.String(), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("language", sa.String(2), nullable=False),
        sa.Column("data", sa.JSON(), nullable=False),
        sa.Column("status", sa.String(), nullable=False),
        sa.Column("attempts", sa.Integer(), nullable=False),
        sa.Column("first_attempt_at", sa.DateTime(), nullable=True),
        sa.Column("next_attempt_at", sa.DateTime(), nullable=False),
        sa.Column("last_error", sa.String(), nullable=True),
        sa.Column("provider_message_id", sa.String(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("sent_at", sa.DateTime(), nullable=True),
    )
    op.create_index("ix_email_outbox_due", "email_outbox", ["status", "next_attempt_at"])


def downgrade() -> None:
    op.drop_table("email_outbox")
    op.drop_table("invitations")
    with op.batch_alter_table("users") as batch_op:
        for column in ("email_company_updates", "email_new_requests", "language"):
            batch_op.drop_column(column)
