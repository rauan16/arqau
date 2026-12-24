"""The department a wage request was made in.

Before this, a request was shown to whoever manages the person's current
department, so moving someone also handed over their earlier requests.

Existing requests get the current department only when the person's record was
never edited, because then it is certainly the department they asked from. For
the rest it is not guessed: the request stays with the whole company.

Revision ID: 9d6b3c7e1f28
Revises: 8c5f1e2a9d64
"""

import sqlalchemy as sa
from alembic import op

revision = "9d6b3c7e1f28"
down_revision = "8c5f1e2a9d64"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("wage_access_requests") as batch_op:
        batch_op.add_column(sa.Column("department_id", sa.String(), nullable=True))
        batch_op.create_foreign_key(
            "fk_wara_department", "departments",
            ["department_id", "employer_id"], ["id", "employer_id"],
        )
    op.execute(sa.text("""
        UPDATE wage_access_requests SET department_id = (
            SELECT e.department_id FROM employments e
            WHERE e.id = wage_access_requests.employment_id
              AND e.employer_id = wage_access_requests.employer_id)
        WHERE NOT EXISTS (
            SELECT 1 FROM audit_logs a
            WHERE a.entity_type = 'employment' AND a.action = 'EMPLOYMENT_UPDATED'
              AND a.entity_id = wage_access_requests.employment_id)
    """))


def downgrade() -> None:
    with op.batch_alter_table("wage_access_requests") as batch_op:
        batch_op.drop_constraint("fk_wara_department", type_="foreignkey")
        batch_op.drop_column("department_id")
