from sqlalchemy import Boolean, CheckConstraint, Column, Date, DateTime, ForeignKey, ForeignKeyConstraint, Integer, Index, JSON, String, Text, UniqueConstraint, event, text, true, false
from sqlalchemy.orm import relationship, Mapped
from datetime import datetime
from uuid import uuid4
from app.database import Base

# Role constants. Stored as plain strings on User.role.
ROLE_EMPLOYEE = "employee"
ROLE_EMPLOYER_ADMIN = "employer_admin"
ROLE_FINANCE_MANAGER = "finance_manager"
ROLE_SUPER_ADMIN = "super_admin"

# Default role assigned to legacy users who have no explicit role.
DEFAULT_ROLE = ROLE_EMPLOYEE

VALID_ROLES = (ROLE_EMPLOYEE, ROLE_EMPLOYER_ADMIN, ROLE_FINANCE_MANAGER, ROLE_SUPER_ADMIN)


# Employment.status values. Only "active" gives access to earned wages.
EMPLOYMENT_ACTIVE = "active"
EMPLOYMENT_INVITED = "invited"  # waiting for the employee to accept
EMPLOYMENT_DECLINED = "declined"
EMPLOYMENT_WITHDRAWN = "withdrawn"  # the company took the invitation back
EMPLOYMENT_ENDED = "ended"
# Offers that never became employment.
CLOSED_OFFERS = (EMPLOYMENT_DECLINED, EMPLOYMENT_WITHDRAWN)
# Statuses that do not stop the person from joining a company.
NOT_EMPLOYED = (EMPLOYMENT_INVITED, *CLOSED_OFFERS, EMPLOYMENT_ENDED)

# EmployerAdmin.role values: what a person may do inside one company.
COMPANY_OWNER = "owner"
COMPANY_MANAGER = "manager"


class DemoSandbox(Base):
    """One visitor's private copy of the sample company. See services/demo_service.py."""

    __tablename__ = "demo_sandboxes"

    id = Column(String, primary_key=True)
    created_at = Column(DateTime, nullable=False)
    expires_at = Column(DateTime, nullable=False, index=True)
    # The three accounts a visitor can use. Set last, so without a foreign key.
    owner_id = Column(String, nullable=True)
    manager_id = Column(String, nullable=True)
    employee_id = Column(String, nullable=True)


class User(Base):
    __tablename__ = "users"

    id = Column(String, primary_key=True)
    email = Column(String, unique=True, index=True, nullable=False)
    name = Column(String, nullable=True)
    hashed_password = Column(String, nullable=False)
    is_verified = Column(Boolean, default=False)
    is_active = Column(Boolean, default=True)
    # Explicit role. Legacy users without a value default to employee.
    role = Column(String, nullable=False, server_default=DEFAULT_ROLE)
    # Language of emails, as chosen on the website. NULL: never signed in there since.
    language = Column(String(2), nullable=True)
    # Emails a person may turn off. Everything else is always sent.
    email_new_requests = Column(Boolean, nullable=False, default=True, server_default=true())
    email_company_updates = Column(Boolean, nullable=False, default=True, server_default=true())
    created_at = Column(DateTime, default=datetime.utcnow)
    # Set only for accounts of the public demo. NULL: a real person.
    demo_sandbox_id = Column(String, ForeignKey("demo_sandboxes.id", name="fk_users_demo_sandbox"), nullable=True, index=True)

    onboarding = relationship("Onboarding", back_populates="user", uselist=False)
    transactions = relationship("Transaction", back_populates="user")
    budgets = relationship("Budget", back_populates="user")
    goals = relationship("Goal", back_populates="user")
    earned_wages = relationship("EarnedWages", back_populates="user", uselist=False)
    wage_requests = relationship("WageAccessRequest", back_populates="user", foreign_keys="WageAccessRequest.user_id")
    employee = relationship("Employee", back_populates="user")
    refresh_tokens = relationship("RefreshToken", back_populates="user", cascade="all, delete-orphan")
    employer_admins = relationship("EmployerAdmin", back_populates="user", cascade="all, delete-orphan")


class Onboarding(Base):
    __tablename__ = "onboarding"

    id = Column(String, primary_key=True)
    user_id = Column(String, ForeignKey("users.id"), unique=True, nullable=False)
    pay_frequency = Column(String, nullable=True)
    monthly_income_range = Column(String, nullable=True)
    payday_range = Column(String, nullable=True)
    financial_pressure = Column(String, nullable=True)
    early_access_use_case = Column(String, nullable=True)
    ai_help_preference = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    user = relationship("User", back_populates="onboarding")


class Transaction(Base):
    __tablename__ = "transactions"
    __table_args__ = (Index("ix_transactions_user_date", "user_id", "date"),)

    id = Column(String, primary_key=True)
    user_id = Column(String, ForeignKey("users.id"), nullable=False)
    type = Column(String, nullable=False)
    amount_minor = Column(Integer, nullable=False)
    category = Column(String, nullable=True)
    merchant = Column(String, nullable=True)
    description = Column(String, nullable=True)
    date = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="transactions")


class Budget(Base):
    __tablename__ = "budgets"

    id = Column(String, primary_key=True)
    user_id = Column(String, ForeignKey("users.id"), nullable=False, index=True)
    category = Column(String, nullable=False)
    limit_minor = Column(Integer, nullable=False)
    spent_minor = Column(Integer, default=0)
    period = Column(String, default="monthly")
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="budgets")


class Goal(Base):
    __tablename__ = "goals"

    id = Column(String, primary_key=True)
    user_id = Column(String, ForeignKey("users.id"), nullable=False, index=True)
    title = Column(String, nullable=False)
    target_minor = Column(Integer, nullable=False)
    current_minor = Column(Integer, default=0)
    deadline = Column(String, nullable=True)
    status = Column(String, default="active")
    progress_pct = Column(Integer, default=0)
    monthly_plan_minor = Column(Integer, nullable=True)
    # Saved in `saved_month` (YYYY-MM): that money is no longer free this month.
    month_saved_minor = Column(Integer, nullable=True)
    saved_month = Column(String(7), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="goals")


class PlannedBill(Base):
    """A payment the person expects. `due_date` is the next unpaid one."""

    __tablename__ = "planned_bills"
    __table_args__ = (CheckConstraint("amount_minor > 0", name="ck_planned_bills_amount_positive"),)

    id = Column(String, primary_key=True)
    user_id = Column(String, ForeignKey("users.id"), nullable=False, index=True)
    title = Column(String, nullable=False)
    amount_minor = Column(Integer, nullable=False)
    category = Column(String, nullable=True)
    due_date = Column(Date, nullable=False)
    # Kept apart from due_date, so 31 January → 28 February → 31 March.
    due_day = Column(Integer, nullable=False)
    repeats_monthly = Column(Boolean, nullable=False, default=False)
    # Last payment. A one-off bill with a payment is finished.
    paid_on = Column(Date, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class FinancialSettings(Base):
    __tablename__ = "financial_settings"

    user_id = Column(String, ForeignKey("users.id"), primary_key=True)
    # NULL means never set, which is different from a reserve of zero.
    reserve_minor = Column(Integer, nullable=True)
    # True: ARQAU works the reserve out every day, so that money lasts until the next pay.
    reserve_auto = Column(Boolean, nullable=False, default=False, server_default=false())
    # Money left from the previous month, valid only for `carried_over_month`.
    carried_over_minor = Column(Integer, nullable=True)
    carried_over_month = Column(String(7), nullable=True)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class EarnedWages(Base):
    __tablename__ = "earned_wages"

    id = Column(String, primary_key=True)
    user_id = Column(String, ForeignKey("users.id"), unique=True, nullable=False)
    earned_amount_minor = Column(Integer, default=0)
    accessed_amount_minor = Column(Integer, default=0)
    available_amount_minor = Column(Integer, default=0)
    period_start = Column(String, nullable=True)
    period_end = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    user = relationship("User", back_populates="earned_wages")


class WageAccessRequest(Base):
    __tablename__ = "wage_access_requests"

    id = Column(String, primary_key=True)
    user_id = Column(String, ForeignKey("users.id"), nullable=False)
    amount_minor = Column(Integer, nullable=False)
    status = Column(String, default="pending")
    reason = Column(String, nullable=True)
    pay_period_start = Column(DateTime, nullable=True)
    pay_period_end = Column(DateTime, nullable=True)
    approved_at = Column(DateTime, nullable=True)
    rejected_at = Column(DateTime, nullable=True)
    cancelled_at = Column(DateTime, nullable=True)
    paid_at = Column(DateTime, nullable=True)
    approved_by_user_id = Column(String, ForeignKey("users.id", name="fk_wara_approved_by_user_id"), nullable=True)
    rejected_by_user_id = Column(String, ForeignKey("users.id", name="fk_wara_rejected_by_user_id"), nullable=True)
    cancelled_by_user_id = Column(String, ForeignKey("users.id", name="fk_wara_cancelled_by_user_id"), nullable=True)
    paid_by_user_id = Column(String, ForeignKey("users.id", name="fk_wara_paid_by_user_id"), nullable=True)
    rejection_reason = Column(String, nullable=True)
    # Owner of the request, fixed at creation. NULL only for legacy rows whose
    # employer could not be determined; employers can never act on those.
    employer_id = Column(String, ForeignKey("employers.id", name="fk_wara_employer_id"), nullable=True)
    employment_id = Column(String, ForeignKey("employments.id", name="fk_wara_employment_id"), nullable=True)
    # Where the person worked when asking. Never follows them to another
    # department. NULL means only those with the whole company handle it.
    department_id = Column(String, nullable=True)
    idempotency_key = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    user = relationship("User", back_populates="wage_requests", foreign_keys="WageAccessRequest.user_id")

    __table_args__ = (
        ForeignKeyConstraint(
            ["department_id", "employer_id"], ["departments.id", "departments.employer_id"],
            name="fk_wara_department",
        ),
        Index("ix_wage_access_requests_user_pay_period", "user_id", "pay_period_start", "pay_period_end"),
        Index("ix_wage_access_requests_status_created", "status", "created_at"),
        Index("ix_wage_access_requests_employer_created", "employer_id", "created_at"),
        Index("ix_wage_access_requests_idempotency_key", "idempotency_key", unique=True),
    )


class Employer(Base):
    __tablename__ = "employers"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    legal_name = Column(String, nullable=False)
    display_name = Column(String, nullable=True)
    registration_number = Column(String, nullable=True)
    country = Column(String, nullable=True)
    status = Column(String, default="active")
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    # Set only for companies of the public demo. NULL: a real company.
    demo_sandbox_id = Column(String, ForeignKey("demo_sandboxes.id", name="fk_employers_demo_sandbox"), nullable=True, index=True)

    __table_args__ = (
        Index("ix_employers_status", "status"),
    )

    employments = relationship("Employment", back_populates="employer")
    employer_admins = relationship("EmployerAdmin", back_populates="employer")
    ewa_policies = relationship("EwaPolicy", back_populates="employer", uselist=False)


class Department(Base):
    """Part of a company. Archived, never deleted: old employments point here."""

    __tablename__ = "departments"
    __table_args__ = (
        UniqueConstraint("employer_id", "name_key", name="uq_departments_employer_name"),
        UniqueConstraint("id", "employer_id", name="uq_departments_id_employer"),
    )

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    employer_id = Column(String, ForeignKey("employers.id"), nullable=False)
    name = Column(String, nullable=False)
    # Case-insensitive name, or the id once archived, which frees the name.
    name_key = Column(String, nullable=False)
    archived_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class Employee(Base):
    """The person. What a company typed about them belongs to Employment."""

    __tablename__ = "employees"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    user_id = Column(String, ForeignKey("users.id"), nullable=False)
    external_employee_id = Column(String, nullable=True)
    display_name = Column(String, nullable=True)
    status = Column(String, default="active")
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    __table_args__ = (
        Index("ix_employees_user_id", "user_id", unique=True),
        Index("ix_employees_status", "status"),
    )

    user = relationship("User", back_populates="employee")
    employments = relationship("Employment", back_populates="employee")


class Employment(Base):
    __tablename__ = "employments"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    employee_id = Column(String, ForeignKey("employees.id"), nullable=False)
    employer_id = Column(String, ForeignKey("employers.id"), nullable=False)
    employment_type = Column(String, nullable=True)
    status = Column(String, default="active")
    start_date = Column(DateTime, nullable=True)
    end_date = Column(DateTime, nullable=True)
    eligible_from = Column(DateTime, nullable=True)
    eligible_to = Column(DateTime, nullable=True)
    department_id = Column(String, nullable=True, index=True)
    # Typed by this company, seen only by this company.
    display_name = Column(String, nullable=True)
    external_employee_id = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    __table_args__ = (
        # Both columns, so a department of another company is impossible.
        ForeignKeyConstraint(
            ["department_id", "employer_id"], ["departments.id", "departments.employer_id"],
            name="fk_employments_department",
        ),
        Index("ix_employments_employee_id", "employee_id"),
        Index("ix_employments_employer_id", "employer_id"),
        Index("ix_employments_status", "status"),
        CheckConstraint(
            text("(end_date IS NULL OR end_date >= start_date) AND (eligible_to IS NULL OR eligible_to >= eligible_from)"),
            name="ck_employments_dates",
        ),
    )

    employee = relationship("Employee", back_populates="employments")
    employer = relationship("Employer", back_populates="employments")
    salary_profile = relationship("SalaryProfile", back_populates="employment", uselist=False)


PAY_MONTHLY, PAY_HOURLY = "monthly", "hourly"

# Invitation.status values. "pending" past expires_at counts as expired.
INVITATION_PENDING = "pending"
INVITATION_ACCEPTED = "accepted"
INVITATION_DECLINED = "declined"
INVITATION_WITHDRAWN = "withdrawn"
INVITATION_REPLACED = "replaced"  # a newer one was sent to the same address


class Invitation(Base):
    """An offer of employment sent to an email address.

    The address may or may not have an account: nothing here says which, and
    the company is never told. An Employment appears only when the person accepts.
    """

    __tablename__ = "invitations"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    employer_id = Column(String, ForeignKey("employers.id"), nullable=False)
    email = Column(String, nullable=False)  # lower case
    token_hash = Column(String(64), nullable=False, unique=True)
    status = Column(String, nullable=False, default=INVITATION_PENDING)
    expires_at = Column(DateTime, nullable=False)
    language = Column(String(2), nullable=False)
    invited_by_user_id = Column(String, ForeignKey("users.id"), nullable=False)
    # What the employment will start with.
    display_name = Column(String, nullable=True)
    external_employee_id = Column(String, nullable=True)
    department_id = Column(String, nullable=True)
    monthly_salary_amount_minor = Column(Integer, nullable=False)
    pay_type = Column(String, nullable=False, default=PAY_MONTHLY, server_default=PAY_MONTHLY)
    hourly_rate_minor = Column(Integer, nullable=True)
    currency = Column(String(3), nullable=False)
    pay_schedule = Column(String, nullable=False)
    payday_day = Column(Integer, nullable=True)
    start_date = Column(DateTime, nullable=False)
    employment_id = Column(String, ForeignKey("employments.id"), nullable=True)
    answered_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)

    __table_args__ = (
        ForeignKeyConstraint(
            ["department_id", "employer_id"], ["departments.id", "departments.employer_id"],
            name="fk_invitations_department",
        ),
        Index("ix_invitations_employer_created", "employer_id", "created_at"),
        Index("ix_invitations_email", "email"),
        Index(
            "uq_invitations_one_pending", "employer_id", "email", unique=True,
            sqlite_where=text("status = 'pending'"), postgresql_where=text("status = 'pending'"),
        ),
    )


# EmailOutbox.status values.
EMAIL_PENDING = "pending"
EMAIL_SENDING = "sending"
EMAIL_SENT = "sent"  # accepted by the provider
EMAIL_NOT_SENT = "not_sent"  # no provider is connected
EMAIL_FAILED = "failed"
EMAIL_CANCELLED = "cancelled"  # no longer true by the time it could be sent


class EmailOutbox(Base):
    """Emails waiting to be sent, saved together with the action they report."""

    __tablename__ = "email_outbox"
    __table_args__ = (Index("ix_email_outbox_due", "status", "next_attempt_at"),)

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    # One email per event and person, however often the event is reported.
    dedupe_key = Column(String, nullable=False, unique=True)
    kind = Column(String, nullable=False)
    recipient = Column(String, nullable=False)
    recipient_user_id = Column(String, ForeignKey("users.id"), nullable=True)
    language = Column(String(2), nullable=False)
    # Never a token, a salary or an amount.
    data = Column(JSON, nullable=False)
    status = Column(String, nullable=False, default=EMAIL_PENDING)
    attempts = Column(Integer, nullable=False, default=0)
    first_attempt_at = Column(DateTime, nullable=True)
    next_attempt_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    last_error = Column(String, nullable=True)
    provider_message_id = Column(String, nullable=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    sent_at = Column(DateTime, nullable=True)


class WaitlistEntry(Base):
    """An address left on the Early Access page. No route reads this table."""

    __tablename__ = "waitlist_entries"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    email = Column(String(320), nullable=False, unique=True)  # lower case
    language = Column(String(2), nullable=False)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)


class SalaryProfile(Base):
    __tablename__ = "salary_profiles"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    employment_id = Column(String, ForeignKey("employments.id"), nullable=False)
    currency = Column(String, default="USD")
    monthly_salary_amount_minor = Column(Integer, nullable=False)
    # How the person is paid. Hourly people have a monthly salary of 0.
    pay_type = Column(String, nullable=False, default=PAY_MONTHLY, server_default=PAY_MONTHLY)
    hourly_rate_minor = Column(Integer, nullable=True)
    pay_schedule = Column(String, default="monthly")
    payday_day = Column(Integer, nullable=True)
    effective_from = Column(DateTime, nullable=False)
    effective_to = Column(DateTime, nullable=True)
    status = Column(String, default="active")
    source = Column(String, default="manual")
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    __table_args__ = (
        Index("ix_salary_profiles_employment_id", "employment_id", unique=True),
        Index("ix_salary_profiles_status", "status"),
        CheckConstraint(
            text("(effective_to IS NULL OR effective_to >= effective_from)"),
            name="ck_salary_profiles_effective_dates",
        ),
    )

    employment = relationship("Employment", back_populates="salary_profile")


# WorkShift.status values.
SHIFT_WAITING, SHIFT_APPROVED, SHIFT_REJECTED = "waiting", "approved", "rejected"


class WorkShift(Base):
    """Hours worked on one day by a person paid by the hour. Only an approved shift is earned pay."""

    __tablename__ = "work_shifts"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    employer_id = Column(String, ForeignKey("employers.id"), nullable=False)
    employment_id = Column(String, ForeignKey("employments.id"), nullable=False)
    work_date = Column(Date, nullable=False)
    minutes = Column(Integer, nullable=False)  # paid time
    hourly_rate_minor = Column(Integer, nullable=False)  # as it was when the shift was recorded
    status = Column(String, nullable=False)
    recorded_by_user_id = Column(String, ForeignKey("users.id"), nullable=False)
    decided_by_user_id = Column(String, ForeignKey("users.id"), nullable=True)
    decided_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)

    __table_args__ = (
        CheckConstraint("minutes > 0 AND minutes <= 1440 AND hourly_rate_minor > 0", name="ck_work_shifts_amounts"),
        CheckConstraint("status IN ('waiting', 'approved', 'rejected')", name="ck_work_shifts_status"),
        Index("ix_work_shifts_employment_date", "employment_id", "work_date"),
        Index("ix_work_shifts_employer_date", "employer_id", "work_date"),
    )


class RefreshToken(Base):
    """Persistent refresh token.

    Only a SHA-256 hash of the token is stored. The plaintext token is
    never persisted. Rotation replaces the token: a new row is created
    and the previous row is marked revoked via rotated_from_id + revoked_at.
    """

    __tablename__ = "refresh_tokens"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    user_id = Column(String, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    token_hash = Column(String, nullable=False, unique=True)
    family_id = Column(String, nullable=False)
    rotated_from_id = Column(String, ForeignKey("refresh_tokens.id", ondelete="SET NULL"), nullable=True)
    expires_at = Column(DateTime, nullable=False)
    revoked_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    last_used_at = Column(DateTime, nullable=True)

    __table_args__ = (
        UniqueConstraint("token_hash", name="uq_refresh_tokens_token_hash"),
        Index("ix_refresh_tokens_family_id", "family_id"),
        Index("ix_refresh_tokens_user_id", "user_id"),
        Index("ix_refresh_tokens_revoked_at", "revoked_at"),
    )

    user = relationship("User", back_populates="refresh_tokens")
    rotated_from = relationship("RefreshToken", remote_side=[id], viewonly=True)


class EmployerAdmin(Base):
    """A person's role inside one company.

    The only source of company rights. An owner has the whole company; a
    manager has one department, or the whole company when department_id is NULL.
    super_admin has no rows here and is unrestricted.
    """

    __tablename__ = "employer_admins"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    user_id = Column(String, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    employer_id = Column(String, ForeignKey("employers.id", ondelete="CASCADE"), nullable=False, index=True)
    role = Column(String, nullable=False, server_default=COMPANY_OWNER)
    department_id = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    __table_args__ = (
        ForeignKeyConstraint(
            ["department_id", "employer_id"], ["departments.id", "departments.employer_id"],
            name="fk_employer_admins_department",
        ),
        CheckConstraint(
            "role = 'manager' OR (role = 'owner' AND department_id IS NULL)",
            name="ck_employer_admins_role",
        ),
        UniqueConstraint("user_id", "employer_id", name="uq_employer_admins_user_employer"),
    )

    user = relationship("User", back_populates="employer_admins")
    employer = relationship("Employer", back_populates="employer_admins")


class AuditLog(Base):
    """Immutable audit trail for security and business actions.

    actor_user_id and employer_id are nullable: some events (e.g. failed
    login attempts) may not have a resolved actor or employer scope.
    """

    __tablename__ = "audit_logs"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    actor_user_id = Column(String, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    employer_id = Column(String, ForeignKey("employers.id", ondelete="SET NULL"), nullable=True, index=True)
    action = Column(String, nullable=False, index=True)
    entity_type = Column(String, nullable=True, index=True)
    entity_id = Column(String, nullable=True, index=True)
    request_id = Column(String, nullable=True, index=True)
    details = Column("metadata", JSON, nullable=True)
    before_data = Column(JSON, nullable=True)
    after_data = Column(JSON, nullable=True)
    created_at = Column(DateTime, nullable=False, server_default=text("CURRENT_TIMESTAMP"), index=True)

    __table_args__ = (
        Index("ix_audit_logs_action_created", "action", "created_at"),
        Index("ix_audit_logs_employer_created", "employer_id", "created_at"),
        Index("ix_audit_logs_actor_created", "actor_user_id", "created_at"),
    )

    actor = relationship("User", viewonly=True)
    employer = relationship("Employer", viewonly=True)


@event.listens_for(AuditLog, "before_update")
@event.listens_for(AuditLog, "before_delete")
def _audit_log_is_append_only(_mapper, _connection, _row) -> None:
    raise RuntimeError("Audit log entries cannot be changed or deleted")


class EwaPolicy(Base):
    """Employer-scoped Earned Wage Access policy.

    One active policy per employer. Defines EWA access rules.
    """

    __tablename__ = "ewa_policies"

    id = Column(String, primary_key=True, default=lambda: str(uuid4()))
    employer_id = Column(String, ForeignKey("employers.id", ondelete="CASCADE"), nullable=False, unique=True)
    enabled = Column(Boolean, nullable=False, default=True)
    max_access_percentage = Column(Integer, nullable=False)
    max_withdrawals_per_period = Column(Integer, nullable=True)
    minimum_tenure_days = Column(Integer, nullable=True)
    minimum_remaining_salary_minor = Column(Integer, nullable=True)
    minimum_withdrawal_minor = Column(Integer, nullable=True)
    maximum_withdrawal_minor = Column(Integer, nullable=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)

    __table_args__ = (
        Index("ix_ewa_policies_employer_id", "employer_id", unique=True),
        CheckConstraint("max_access_percentage >= 0 AND max_access_percentage <= 100", name="ck_ewa_policy_percentage"),
        CheckConstraint("max_withdrawals_per_period IS NULL OR max_withdrawals_per_period >= 0", name="ck_ewa_policy_max_withdrawals"),
        CheckConstraint("minimum_tenure_days IS NULL OR minimum_tenure_days >= 0", name="ck_ewa_policy_tenure"),
        CheckConstraint("minimum_remaining_salary_minor IS NULL OR minimum_remaining_salary_minor >= 0", name="ck_ewa_policy_min_remaining"),
        CheckConstraint("minimum_withdrawal_minor IS NULL OR minimum_withdrawal_minor >= 0", name="ck_ewa_policy_min_withdrawal"),
        CheckConstraint("maximum_withdrawal_minor IS NULL OR maximum_withdrawal_minor >= 0", name="ck_ewa_policy_max_withdrawal"),
        CheckConstraint(
            "minimum_withdrawal_minor IS NULL OR maximum_withdrawal_minor IS NULL OR minimum_withdrawal_minor <= maximum_withdrawal_minor",
            name="ck_ewa_policy_withdrawal_bounds",
        ),
    )

    employer = relationship("Employer", back_populates="ewa_policies")
