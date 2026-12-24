"""Bind each wage access request to one employer and employment.

Additive and nullable. Existing rows are filled from the audit event written in
the same transaction as the request, then from the person's only employment.
Ambiguous rows stay NULL: employees still see them, employers do not.

Revision ID: 6d2f7a9c1e40
Revises: 5c9e8f1a2b3d
"""

import sqlalchemy as sa
from alembic import op

revision = "6d2f7a9c1e40"
down_revision = "5c9e8f1a2b3d"
branch_labels = None
depends_on = None

_BACKFILL = (
    # 1. Employer recorded by the server when the request was created.
    """
    UPDATE wage_access_requests SET employer_id = (
        SELECT MIN(a.employer_id) FROM audit_logs a
        WHERE a.action = 'USER_REQUESTED_WITHDRAWAL'
          AND a.entity_id = wage_access_requests.id)
    WHERE employer_id IS NULL
    """,
    # 2. The matching employment, when there is exactly one.
    """
    UPDATE wage_access_requests SET employment_id = (
        SELECT MIN(em.id) FROM employments em JOIN employees e ON e.id = em.employee_id
        WHERE e.user_id = wage_access_requests.user_id
          AND em.employer_id = wage_access_requests.employer_id
        HAVING COUNT(*) = 1)
    WHERE employer_id IS NOT NULL AND employment_id IS NULL
    """,
    # 3. No audit event: use the person's only employment.
    """
    UPDATE wage_access_requests SET employment_id = (
        SELECT MIN(em.id) FROM employments em JOIN employees e ON e.id = em.employee_id
        WHERE e.user_id = wage_access_requests.user_id
        HAVING COUNT(*) = 1)
    WHERE employer_id IS NULL
    """,
    """
    UPDATE wage_access_requests SET employer_id = (
        SELECT em.employer_id FROM employments em
        WHERE em.id = wage_access_requests.employment_id)
    WHERE employer_id IS NULL AND employment_id IS NOT NULL
    """,
)


def upgrade() -> None:
    with op.batch_alter_table("wage_access_requests") as batch_op:
        batch_op.add_column(sa.Column("employer_id", sa.String(), nullable=True))
        batch_op.add_column(sa.Column("employment_id", sa.String(), nullable=True))
        batch_op.create_foreign_key("fk_wara_employer_id", "employers", ["employer_id"], ["id"])
        batch_op.create_foreign_key("fk_wara_employment_id", "employments", ["employment_id"], ["id"])
    op.create_index(
        "ix_wage_access_requests_employer_created",
        "wage_access_requests",
        ["employer_id", "created_at"],
    )
    for statement in _BACKFILL:
        op.execute(sa.text(statement))


def downgrade() -> None:
    op.drop_index("ix_wage_access_requests_employer_created", table_name="wage_access_requests")
    with op.batch_alter_table("wage_access_requests") as batch_op:
        batch_op.drop_constraint("fk_wara_employment_id", type_="foreignkey")
        batch_op.drop_constraint("fk_wara_employer_id", type_="foreignkey")
        batch_op.drop_column("employment_id")
        batch_op.drop_column("employer_id")
