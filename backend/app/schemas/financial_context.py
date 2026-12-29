"""Phase 3.1 Financial Context schemas.

A typed, read-only representation of the authenticated user's financial state.
All monetary values are integer minor units. Optional[int] is used wherever a
dataset is genuinely unavailable so that future AI consumers can distinguish
"known zero" from "not provided".

No LLM logic lives here. This module is pure data/domain schema.
"""

from __future__ import annotations

from datetime import date
from typing import Annotated, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.types import NonNegativeAmountMinor, PositiveAmountMinor


# ---------------------------------------------------------------------------
# Employment / income
# ---------------------------------------------------------------------------


class EmploymentContext(BaseModel):
    employment_id: Optional[str] = None
    employer_id: Optional[str] = None
    employer_name: Optional[str] = None
    employment_status: Optional[str] = None


class IncomeContext(BaseModel):
    salary_amount_minor: Optional[int] = None
    currency: Optional[str] = None
    pay_period_start: Optional[date] = None
    pay_period_end: Optional[date] = None


# ---------------------------------------------------------------------------
# EWA (authoritative - mirrors calculate_ewa() exactly)
# ---------------------------------------------------------------------------


class EwaContext(BaseModel):
    earned_amount_minor: int
    policy_limit_minor: int
    reserved_amount_minor: int
    paid_amount_minor: int
    available_amount_minor: int
    max_requestable_amount_minor: int

    pay_period_start: Optional[date] = None
    pay_period_end: Optional[date] = None
    calculation_date: Optional[date] = None

    salary_amount_minor: Optional[int] = None
    pay_type: Optional[str] = None
    approved_minutes: int = 0
    waiting_shifts: int = 0

    eligible: bool
    eligibility_reasons: list[str] = Field(default_factory=list)

    minimum_withdrawal_minor: Optional[int] = None
    maximum_withdrawal_minor: Optional[int] = None

    can_request_withdrawal: bool = False
    max_withdrawals_per_period: Optional[int] = None
    withdrawals_this_period: int = 0


# ---------------------------------------------------------------------------
# Withdrawal history
# ---------------------------------------------------------------------------


class RecentWithdrawal(BaseModel):
    id: str
    amount_minor: int
    status: str
    created_at: Optional[str] = None
    updated_at: Optional[str] = None


class WithdrawalHistoryContext(BaseModel):
    available: bool = True

    total_requests: int = 0
    pending_count: int = 0
    approved_count: int = 0
    paid_count: int = 0
    rejected_count: int = 0
    cancelled_count: int = 0

    requested_amount_minor: int = 0
    paid_amount_minor: int = 0

    recent_requests: list[RecentWithdrawal] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Spending / transactions
# ---------------------------------------------------------------------------


class CategoryBreakdown(BaseModel):
    category: str
    amount_minor: int
    transaction_count: int = 0


class SpendingContext(BaseModel):
    available: bool

    # Calendar month containing the calculation date. All amounts below are for
    # this period only.
    period_start: Optional[date] = None
    period_end: Optional[date] = None
    income_minor: Optional[int] = None
    net_minor: Optional[int] = None
    carried_over_minor: Optional[int] = None
    bills_unpaid_minor: Optional[int] = None  # None: no bills are listed
    budgets_set_aside_minor: Optional[int] = None
    goals_set_aside_minor: Optional[int] = None
    reserve_minor: Optional[int] = None  # None: never set
    # None when no income is recorded this month: unknown, not zero.
    safe_to_spend_minor: Optional[int] = None
    safe_to_spend_per_day_minor: Optional[int] = None

    total_spending_minor: Optional[int] = None
    transaction_count: int = 0

    essential_spending_minor: Optional[int] = None
    discretionary_spending_minor: Optional[int] = None

    category_breakdown: list[CategoryBreakdown] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Budget
# ---------------------------------------------------------------------------


class BudgetItemContext(BaseModel):
    category: str
    period: str
    limit_minor: int
    spent_minor: int
    remaining_minor: int


class BudgetContext(BaseModel):
    available: bool
    items: list[BudgetItemContext] = Field(default_factory=list)

    total_budget_minor: Optional[int] = None
    spent_minor: Optional[int] = None
    remaining_minor: Optional[int] = None


# ---------------------------------------------------------------------------
# Goals
# ---------------------------------------------------------------------------


class FinancialGoalContext(BaseModel):
    id: str
    title: str
    target_minor: int
    current_minor: int
    status: str
    progress_pct: int


class GoalsContext(BaseModel):
    available: bool

    active_goals_count: Optional[int] = None
    total_target_minor: Optional[int] = None
    total_saved_minor: Optional[int] = None

    goals: list[FinancialGoalContext] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Data quality
# ---------------------------------------------------------------------------


class DataQualityContext(BaseModel):
    has_salary_profile: bool
    has_ewa_policy: bool
    has_transactions: bool
    has_budget: bool
    has_goals: bool

    missing_data: list[str] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Top-level FinancialContext
# ---------------------------------------------------------------------------


class FinancialContext(BaseModel):
    user_id: str

    generated_at: Optional[str] = None
    calculation_date: Optional[date] = None

    employment: EmploymentContext = Field(default_factory=EmploymentContext)
    income: IncomeContext = Field(default_factory=IncomeContext)

    ewa: EwaContext

    withdrawal_history: WithdrawalHistoryContext = Field(default_factory=WithdrawalHistoryContext)
    spending: SpendingContext
    budget: BudgetContext
    goals: GoalsContext

    data_quality: DataQualityContext


# ---------------------------------------------------------------------------
# Phase 3.2  Deterministic Withdrawal Analysis
# ---------------------------------------------------------------------------
# Analyzed for an authenticated user given a single hypothetical withdrawal
# amount. The analysis is strictly read-only: it never creates a withdrawal,
# reserves capacity, mutates budgets/goals/transactions, or increments the
# withdrawal count. All monetary values are integer minor units; ratios are
# integer basis points (10000 bps == 100%). No LLM / AI logic here.
# ---------------------------------------------------------------------------


class WithdrawalAnalysisRequest(BaseModel):
    """Input for a withdrawal analysis. Strict positive integer only.

    Rejects 0, negatives, floats, and booleans; no caller-controlled
    user/employee/employer selectors are accepted.
    """

    amount_minor: PositiveAmountMinor


class PurchaseAnalysisRequest(BaseModel):
    """A hypothetical purchase, optionally in one of the budgeted categories."""

    amount_minor: PositiveAmountMinor
    category: Optional[Annotated[str, Field(max_length=80)]] = None


class FinancialSettingsUpdate(BaseModel):
    """Only the fields sent are changed; null clears one."""

    model_config = ConfigDict(extra="forbid")

    reserve_minor: Optional[NonNegativeAmountMinor] = None
    reserve_auto: bool = False
    carried_over_minor: Optional[NonNegativeAmountMinor] = None


class FinancialSettingsRead(BaseModel):
    # What the person typed. With reserve_auto the summary has the one in use.
    reserve_minor: Optional[int] = None
    reserve_auto: bool = False
    # Left from last month, entered for the current month.
    carried_over_minor: Optional[int] = None
    month: str


class PurchaseProtection(BaseModel):
    """Money with a purpose, after the purchase."""

    kind: Literal["goals", "reserve", "budgets", "bills"]
    needed_minor: int
    covered_minor: int
    short_minor: int
    # Missing already before the purchase.
    short_before_minor: int


class PurchaseAnalysis(BaseModel):
    """Read-only result; see money_overview.analyze_purchase.

    `outcome` is the coarse result ("uses_budgets": any set-aside money is
    needed). `verdict` names the first protection the purchase would use.
    """

    outcome: Literal["fits", "uses_budgets", "exceeds_income", "no_income_recorded"]
    verdict: Literal[
        "covered", "over_budget", "uses_goals", "uses_reserve", "uses_budgets", "uses_bills",
        "already_short", "exceeds_money_left", "unknown",
    ]
    safer_amount_minor: Optional[int] = None
    protections: list[PurchaseProtection] = Field(default_factory=list)
    reasons: list[str] = Field(default_factory=list)
    missing_data: list[str] = Field(default_factory=list)
    purchase_amount_minor: int
    category: Optional[str] = None
    unbudgeted_category: Optional[str] = None
    period_start: date
    period_end: date
    income_minor: int
    carried_over_minor: int = 0
    expense_minor: int
    # Income plus money carried over, minus expenses.
    net_before_minor: int
    net_after_minor: int
    set_aside_in_budgets_minor: int
    safe_to_spend_before_minor: Optional[int] = None
    safe_to_spend_after_minor: Optional[int] = None
    shortfall_minor: Optional[int] = None
    category_budget_remaining_before_minor: Optional[int] = None
    category_budget_remaining_after_minor: Optional[int] = None


class Requestability(BaseModel):
    requestable: bool
    blocking_reasons: list[str] = Field(default_factory=list)
    authoritative_eligibility_reasons: list[str] = Field(default_factory=list)


class CurrentState(BaseModel):
    salary_amount_minor: Optional[int] = None
    earned_amount_minor: Optional[int] = None
    policy_limit_minor: Optional[int] = None
    reserved_amount_minor: Optional[int] = None
    paid_amount_minor: Optional[int] = None
    available_amount_minor: Optional[int] = None
    max_requestable_amount_minor: Optional[int] = None


class Impact(BaseModel):
    remaining_available_amount_minor: Optional[int] = None
    remaining_max_requestable_amount_minor: Optional[int] = None
    requested_share_of_earned_bps: Optional[int] = None
    requested_share_of_policy_limit_bps: Optional[int] = None
    exposure_before_minor: Optional[int] = None
    exposure_after_minor: Optional[int] = None
    exposure_share_of_earned_before_bps: Optional[int] = None
    exposure_share_of_earned_after_bps: Optional[int] = None


class WithdrawalFrequency(BaseModel):
    withdrawals_this_period: int = 0
    max_withdrawals_per_period: Optional[int] = None
    remaining_slots_before: Optional[int] = None
    remaining_slots_after: Optional[int] = None


class BudgetImpact(BaseModel):
    available: bool = False
    total_budget_minor: Optional[int] = None
    current_spent_minor: Optional[int] = None
    current_remaining_minor: Optional[int] = None
    withdrawal_share_of_budget_bps: Optional[int] = None


class DataQualityAnalysis(BaseModel):
    has_transactions: bool = False
    has_budget: bool = False
    has_goals: bool = False
    unavailable_analysis: Optional[str] = None


class WithdrawalAnalysis(BaseModel):
    requested_amount_minor: int
    requestability: Requestability
    current_state: CurrentState
    impact: Impact
    withdrawal_frequency: WithdrawalFrequency
    budget_impact: BudgetImpact
    data_quality: DataQualityAnalysis
    snapshot_only: bool = True