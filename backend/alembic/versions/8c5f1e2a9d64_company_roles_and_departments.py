"""Company roles, departments and per-company employee details.

Existing company members become owners: they could already do everything.
The name and number a company typed move from the person to the employment, so
another company never sees them. Only the first employment inherits the old
values, because that is the company that entered them.

Revision ID: 8c5f1e2a9d64
Revises: 7e3a8b0d2f51
"""

import sqlalchemy as sa
from alembic import op

revision = "8c5f1e2a9d64"
down_revision = "7e3a8b0d2f51"
branch_labels = None
depends_on = None

_FIRST_EMPLOYMENT = """
    employments.id = (
        SELECT first.id FROM employments first
        WHERE first.employee_id = employments.employee_id
        ORDER BY first.created_at, first.id LIMIT 1)
"""


def _employments():
    """SQLite rebuilds the table, which would silently drop its CHECK."""
    return op.batch_alter_table("employments", table_args=(
        sa.CheckConstraint(
            "(end_date IS NULL OR end_date >= start_date) AND "
            "(eligible_to IS NULL OR eligible_to >= eligible_from)",
            name="ck_employments_dates",
        ),
    ))


def upgrade() -> None:
    op.create_table(
        "departments",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("employer_id", sa.String(), sa.ForeignKey("employers.id"), nullable=False),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("name_key", sa.String(), nullable=False),
        sa.Column("archived_at", sa.DateTime(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=True),
        sa.UniqueConstraint("employer_id", "name_key", name="uq_departments_employer_name"),
        # Target of the composite keys below.
        sa.UniqueConstraint("id", "employer_id", name="uq_departments_id_employer"),
    )
    with op.batch_alter_table("employer_admins") as batch_op:
        batch_op.add_column(sa.Column("role", sa.String(), nullable=False, server_default="owner"))
        batch_op.add_column(sa.Column("department_id", sa.String(), nullable=True))
        batch_op.create_foreign_key(
            "fk_employer_admins_department", "departments",
            ["department_id", "employer_id"], ["id", "employer_id"],
        )
        batch_op.create_check_constraint(
            "ck_employer_admins_role",
            "role = 'manager' OR (role = 'owner' AND department_id IS NULL)",
        )
    with _employments() as batch_op:
        batch_op.add_column(sa.Column("department_id", sa.String(), nullable=True))
        batch_op.add_column(sa.Column("display_name", sa.String(), nullable=True))
        batch_op.add_column(sa.Column("external_employee_id", sa.String(), nullable=True))
        batch_op.create_foreign_key(
            "fk_employments_department", "departments",
            ["department_id", "employer_id"], ["id", "employer_id"],
        )
    op.create_index("ix_employments_department_id", "employments", ["department_id"])
    for column in ("display_name", "external_employee_id"):
        op.execute(sa.text(
            f"UPDATE employments SET {column} = (SELECT e.{column} FROM employees e "
            f"WHERE e.id = employments.employee_id) WHERE {_FIRST_EMPLOYMENT}"
        ))


def downgrade() -> None:
    # The older code gives every member full rights, salaries included.
    op.execute(sa.text("DELETE FROM employer_admins WHERE role <> 'owner'"))
    op.drop_index("ix_employments_department_id", table_name="employments")
    with _employments() as batch_op:
        batch_op.drop_constraint("fk_employments_department", type_="foreignkey")
        for column in ("external_employee_id", "display_name", "department_id"):
            batch_op.drop_column(column)
    with op.batch_alter_table("employer_admins") as batch_op:
        batch_op.drop_constraint("ck_employer_admins_role", type_="check")
        batch_op.drop_constraint("fk_employer_admins_department", type_="foreignkey")
        batch_op.drop_column("department_id")
        batch_op.drop_column("role")
    op.drop_table("departments")
