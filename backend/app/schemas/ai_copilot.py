"""Phase 3.4 AI Financial Copilot schemas.

Trust boundary:

- `CopilotContent` is the AI-owned output. It contains NO authoritative
  financial fields (earned amount, available amount, policy limit, max
  requestable, accessed/reserved amounts, eligibility, withdrawal counts,
  budget totals, remaining budget). The LLM is never asked to calculate,
  determine, or author financial state; only the `json_schema` of
  `CopilotContent` is sent to the provider. `extra="forbid"` means the model
  cannot smuggle in fields the backend has not validated.

- `CopilotAnswer` wraps `CopilotContent` with a SERVER-OWNED disclaimer and
  `CopilotMetadata`. Neither the disclaimer nor the metadata is ever taken
  from provider output: the disclaimer is a server constant and the metadata
  reflects whether the provider actually produced the content or a
  deterministic fallback was used.

- `AuthoritativeCopilotFacts` is assembled server-side from the Phase 3.1
  `FinancialContext` (and, when the question is withdrawal-specific, the
  Phase 3.2 `WithdrawalAnalysis`). Every monetary value is an integer number
  of minor units; `Optional[int]` distinguishes a genuine zero from data that
  was never available.

- `CopilotResponse` is the deterministic envelope returned by POST /ai/chat.
  The legacy `response` and `disclaimer` fields are preserved for API
  compatibility; the structured fields are additive.

No LLM logic lives in this module. This is pure data/domain schema.
"""

from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.financial_context import PurchaseAnalysis, WithdrawalAnalysis


class CopilotFact(BaseModel):
    """A single explanatory fact. Prose only; no numerical authority."""

    model_config = ConfigDict(extra="forbid")
    code: str
    text: str


class CopilotMetadata(BaseModel):
    """Server-owned attribution. The provider never sets this."""

    model_config = ConfigDict(extra="forbid")
    generated: bool
    fallback_used: bool
    provider: Optional[str] = None
    model: Optional[str] = None
    fallback_reason: Optional[str] = None


class CopilotContent(BaseModel):
    """The AI-owned, schema-validated output. No numerical authority lives here.

    Note there is no `disclaimer` field: the disclaimer is server-owned, so a
    model can neither supply nor suppress it.
    """

    model_config = ConfigDict(extra="forbid")

    response: str
    key_facts: list[CopilotFact] = Field(default_factory=list)
    data_limitations: list[str] = Field(default_factory=list)
    suggested_questions: list[str] = Field(default_factory=list)


class CopilotAnswer(BaseModel):
    """Validated explanation: AI content plus server-owned disclaimer/metadata."""

    model_config = ConfigDict(extra="forbid")

    response: str
    key_facts: list[CopilotFact] = Field(default_factory=list)
    data_limitations: list[str] = Field(default_factory=list)
    suggested_questions: list[str] = Field(default_factory=list)
    disclaimer: str
    ai_metadata: CopilotMetadata


class SpendingCategoryFact(BaseModel):
    """Server-aggregated spending category. Aggregates only — never raw rows."""

    model_config = ConfigDict(extra="forbid")
    category: str
    amount_minor: int
    transaction_count: int


class BudgetFact(BaseModel):
    """One budget with its server-calculated spend."""

    model_config = ConfigDict(extra="forbid")
    category: str
    period: str
    limit_minor: int
    spent_minor: int
    remaining_minor: int


class BillFact(BaseModel):
    """One unpaid bill due by the end of the month. The name is for the person only."""

    model_config = ConfigDict(extra="forbid")
    title: str
    amount_minor: int
    due_date: str
    overdue: bool
    payments: int


class GoalFact(BaseModel):
    """One active goal. The name is for the person only."""

    model_config = ConfigDict(extra="forbid")
    title: str
    target_minor: int
    saved_minor: int
    left_to_save_minor: int
    progress_percent: int
    monthly_plan_minor: Optional[int] = None
    saved_this_month_minor: int
    plan_left_this_month_minor: Optional[int] = None


class LastMonthCategory(BaseModel):
    model_config = ConfigDict(extra="forbid")
    category: str
    last_month_spent_minor: int


class LastMonthFacts(BaseModel):
    """Recorded totals of the previous month. Field names keep them apart from this month's."""

    model_config = ConfigDict(extra="forbid")
    month: str
    last_month_income_minor: int
    last_month_expenses_minor: int
    categories: list[LastMonthCategory] = Field(default_factory=list)


class SpendingChangeFact(BaseModel):
    """Spending over the same days of two months. `change_minor` and `change_percent` have no
    sign: `direction` says which way. "new" means nothing was spent on it before."""

    model_config = ConfigDict(extra="forbid")
    category: str
    current_minor: int
    previous_minor: int
    direction: Literal["more", "less", "same", "new"]
    change_minor: int
    change_percent: Optional[int] = None


class SpendingComparisonFacts(BaseModel):
    """This month so far against the same days of last month, calculated by the server."""

    model_config = ConfigDict(extra="forbid")
    current_start: str
    current_end: str
    previous_start: str
    previous_end: str
    # Set when the person began recording after `previous_start`: the earlier days are unknown.
    records_start: Optional[str] = None
    total: SpendingChangeFact
    categories: list[SpendingChangeFact] = Field(default_factory=list)


class MonthFacts(BaseModel):
    """Sums behind the pictures next to an answer."""

    model_config = ConfigDict(extra="forbid")
    # Recorded income and what was left from last month.
    money_minor: int
    # How much more the month needs than there is. Zero when everything is covered.
    short_minor: int
    # Spending outside the listed top categories, so that the parts add up to the total.
    other_spending_minor: int
    days_left: int


class CopilotDetails(BaseModel):
    """Single records behind the totals."""

    model_config = ConfigDict(extra="forbid")
    month: Optional[MonthFacts] = None
    spending_comparison: Optional[SpendingComparisonFacts] = None
    bills: list[BillFact] = Field(default_factory=list)
    goal_plans: list[GoalFact] = Field(default_factory=list)
    last_month: Optional[LastMonthFacts] = None


class AuthoritativeCopilotFacts(BaseModel):
    """Server-assembled authoritative facts.

    Every value here is copied from the Phase 3.1 `FinancialContext` (whose EWA
    values are delegated to the Phase 2 engine) or from the Phase 3.2
    `WithdrawalAnalysis`. Nothing in this model is produced, inferred, or
    restated by the LLM.

    There is intentionally NO `recommended_amount_minor` field: availability is
    never a recommendation. `availability_note` states that server-side.
    """

    model_config = ConfigDict(extra="forbid")

    calculation_date: Optional[str] = None
    pay_period_start: Optional[str] = None
    pay_period_end: Optional[str] = None

    # None for people paid by the hour: they have no monthly salary.
    salary_amount_minor: Optional[int] = None
    pay_type: Optional[str] = None
    approved_minutes: int = 0
    waiting_shifts: int = 0
    income_amount_minor: Optional[int] = None
    net_amount_minor: Optional[int] = None
    expense_amount_minor: Optional[int] = None
    carried_over_minor: Optional[int] = None
    budgets_set_aside_minor: Optional[int] = None
    goals_set_aside_minor: Optional[int] = None
    safe_to_spend_minor: Optional[int] = None
    safe_to_spend_per_day_minor: Optional[int] = None
    spending_period_start: Optional[str] = None
    spending_period_end: Optional[str] = None
    currency: Optional[str] = None

    earned_amount_minor: Optional[int] = None
    policy_limit_minor: Optional[int] = None
    reserved_amount_minor: Optional[int] = None
    paid_amount_minor: Optional[int] = None
    available_amount_minor: Optional[int] = None
    max_requestable_amount_minor: Optional[int] = None
    minimum_withdrawal_minor: Optional[int] = None
    maximum_withdrawal_minor: Optional[int] = None

    # Period net result and reserve coverage after unpaid bills; not confirmed savings.
    reserve_target_minor: Optional[int] = None
    period_net_surplus_minor: Optional[int] = None
    reserve_available_after_bills_minor: Optional[int] = None
    reserve_shortfall_minor: Optional[int] = None
    reserve_progress_ratio: Optional[float] = None
    upcoming_bills_total_minor: Optional[int] = None
    upcoming_bills_unpaid_minor: Optional[int] = None

    eligible: Optional[bool] = None
    eligibility_reasons: list[str] = Field(default_factory=list)
    can_request_withdrawal: Optional[bool] = None

    withdrawals_this_period: Optional[int] = None
    max_withdrawals_per_period: Optional[int] = None

    total_withdrawal_requests: Optional[int] = None
    pending_withdrawal_count: Optional[int] = None
    approved_withdrawal_count: Optional[int] = None
    paid_withdrawal_count: Optional[int] = None
    rejected_withdrawal_count: Optional[int] = None
    cancelled_withdrawal_count: Optional[int] = None
    latest_request_status: Optional[str] = None
    latest_request_amount_minor: Optional[int] = None
    paid_withdrawal_amount_minor: Optional[int] = None

    spending_available: Optional[bool] = None
    total_spending_minor: Optional[int] = None
    transaction_count: Optional[int] = None
    top_spending_categories: list[SpendingCategoryFact] = Field(default_factory=list)

    budget_available: Optional[bool] = None
    budget_total_minor: Optional[int] = None
    budget_spent_minor: Optional[int] = None
    budget_remaining_minor: Optional[int] = None
    budgets: list[BudgetFact] = Field(default_factory=list)

    bills: list[BillFact] = Field(default_factory=list)
    goal_plans: list[GoalFact] = Field(default_factory=list)
    last_month: Optional[LastMonthFacts] = None
    month: Optional[MonthFacts] = None
    # None: nothing is recorded for the same days of last month, so nothing is compared.
    spending_comparison: Optional[SpendingComparisonFacts] = None

    goals_available: Optional[bool] = None
    active_goals_count: Optional[int] = None
    total_goal_target_minor: Optional[int] = None
    total_goal_saved_minor: Optional[int] = None

    has_salary_profile: Optional[bool] = None
    has_ewa_policy: Optional[bool] = None
    has_transactions: Optional[bool] = None
    has_budget: Optional[bool] = None
    has_goals: Optional[bool] = None
    missing_data: list[str] = Field(default_factory=list)

    availability_note: str


class CopilotResponse(BaseModel):
    """Deterministic envelope returned by POST /ai/chat (read-only).

    `response` and `disclaimer` preserve the legacy /ai/chat contract. The
    remaining fields are additive and authoritative/server-owned.
    """

    model_config = ConfigDict(extra="forbid")

    response: str
    key_facts: list[CopilotFact] = Field(default_factory=list)
    data_limitations: list[str] = Field(default_factory=list)
    suggested_questions: list[str] = Field(default_factory=list)
    disclaimer: str

    authoritative_facts: AuthoritativeCopilotFacts

    withdrawal_analysis: Optional[WithdrawalAnalysis] = None
    purchase_analysis: Optional[PurchaseAnalysis] = None
    # Putting an amount aside on top of the plan: the same arithmetic as a purchase.
    saving_analysis: Optional[PurchaseAnalysis] = None
    # Records the question is about, to list by name next to the answer.
    related_records: list[Literal["bills", "goals"]] = Field(default_factory=list)
    # Pictures that belong to the question. Chosen here and drawn from `authoritative_facts`, never by the AI.
    visuals: list[Literal["month_breakdown", "category_breakdown", "spending_comparison"]] = Field(default_factory=list)

    product_search_results: Optional[list["ProductSearchResultItem"]] = None

    conversation_id: Optional[str] = None
    conversation_persisted: bool = False

    ai_metadata: CopilotMetadata

    read_only: bool = True
    snapshot_only: bool = True


class ProductSearchResultItem(BaseModel):
    """Product search result item returned in AI chat response."""
    source: str
    product_id: str
    title: str
    price_minor: int
    currency: str
    seller: Optional[str] = None
    url: Optional[str] = None
    availability: Optional[str] = None
    delivery_info: Optional[str] = None