import { toReadableError } from "./errorMessages";
import { markDemo } from "./demo";
import { loginHref } from "./nextPath";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const BFF_BASE = "/api";

export type DemoRole = "employee" | "manager" | "owner";

/** On accounts of the public demo only. */
export interface UserDemo {
  role: DemoRole | null;
  expires_at: string;
}

export interface User {
  id: string;
  email: string;
  name?: string;
  is_verified: boolean;
  is_active: boolean;
  created_at: string;
  demo?: UserDemo | null;
}

export interface EmployerCreate {
  legal_name: string;
  display_name?: string;
  registration_number?: string;
  country?: string;
}

export interface EmployerRead {
  id: string;
  legal_name: string;
  display_name?: string | null;
  registration_number?: string | null;
  country?: string | null;
  status: string;
  created_at: string;
  updated_at?: string | null;
}

export interface EmployeeRead {
  id: string;
  user_id: string;
  external_employee_id?: string | null;
  display_name?: string | null;
  status: string;
  created_at: string;
  updated_at?: string | null;
}

/** Employer directory row: the person plus this employer's terms. */
export interface EmployerEmployee extends EmployeeRead, PayTerms {
  employment_id: string;
  employment_status: string;
  start_date?: string | null;
  end_date?: string | null;
  department_id?: string | null;
  department_name?: string | null;
  company_role?: CompanyRole | null;
  is_you?: boolean;
  /** null without the right to see salaries. */
  salary_profile_id?: string | null;
  currency?: string | null;
}

export type CompanyRole = "owner" | "manager";
export type CompanyPermission =
  | "company.view" | "company.edit" | "departments.edit" | "members.manage" | "activity.view"
  | "employees.view" | "employees.edit" | "employees.manage" | "salary.view" | "salary.edit"
  | "requests.view" | "requests.decide" | "requests.pay" | "shifts.decide";

/** A monthly salary, or an hourly rate with the monthly amount at 0. */
export interface PayTerms {
  pay_type?: "monthly" | "hourly" | null;
  monthly_salary_amount_minor?: number | null;
  hourly_rate_minor?: number | null;
}

/** What a form sends: one of the two amounts. */
export type PayInput =
  | { pay_type: "monthly"; monthly_salary_amount_minor: number }
  | { pay_type: "hourly"; hourly_rate_minor: number };

/** Time worked by a person paid by the hour. It is earned pay once approved. */
export interface WorkShift {
  id: string;
  work_date: string;
  minutes: number;
  status: "waiting" | "approved" | "rejected";
  created_at: string;
  /** null for a manager, who never sees pay. */
  hourly_rate_minor: number | null;
  amount_minor: number | null;
}

export interface CompanyShift extends WorkShift {
  employment_id: string;
  employee_name: string;
  department_name: string | null;
  is_own: boolean;
}

export interface CompanyShifts {
  items: CompanyShift[];
  /** Whose shifts the viewer may add. */
  people: { employment_id: string; name: string }[];
}

/** A company the signed-in person helps to run. */
export interface CompanyMembership {
  employer: EmployerRead;
  role: CompanyRole;
  department_id: string | null;
  department_name: string | null;
  permissions: CompanyPermission[];
}

export interface CompanyDepartment {
  id: string;
  name: string;
  active_employees: number;
}

export interface CompanyMember {
  id: string;
  name: string;
  role: CompanyRole;
  department_id: string | null;
  department_name: string | null;
  is_you: boolean;
  created_at: string;
}

export interface RequestTotals {
  count: number;
  amount_minor: number;
}

export interface CompanyPayroll {
  amount_minor: number;
  employees: number;
  not_counted: number;
  /** Paid by the hour: no monthly total, only the approved shifts of the month. */
  hourly_employees?: number;
  shifts_amount_minor?: number;
}

export interface CompanyOverview {
  month: string;
  active_employees: number;
  invited_employees: number;
  pending: RequestTotals;
  approved_unpaid: RequestTotals;
  requests_by_status: Record<string, RequestTotals>;
  paid_in_month: RequestTotals;
  employed_in_month: number;
  requested_in_month: number;
  /** null without the right to see salaries. */
  payroll: CompanyPayroll | null;
  departments: {
    /** null: employees without a department. */
    department_id: string | null;
    name: string | null;
    active_employees: number;
    requests: RequestTotals;
    paid: RequestTotals;
    payroll: CompanyPayroll | null;
  }[];
}

export interface CompanyActivity {
  id: string;
  created_at: string;
  action: string;
  actor_name: string | null;
  subject_name: string | null;
  details: Record<string, unknown>;
}

export interface EmploymentEndResult {
  status: string;
  last_day: string;
  cancelled_requests: number;
  unpaid_requests: number;
  unpaid_amount_minor: number;
  access_removed: boolean;
}

/** An employer's offer that the signed-in user has not answered yet. */
export interface EmploymentInvitation extends PayTerms {
  employment_id: string;
  employer_name: string;
  currency?: string | null;
  start_date?: string | null;
}

/** What a company sees of an invitation it sent by email. */
export interface CompanyInvitation extends PayTerms {
  id: string;
  email: string;
  status: InvitationStatus;
  /** "sent" means the email service took it, not that it was read. */
  email_status: "queued" | "sent" | "failed" | "not_sent";
  display_name?: string | null;
  external_employee_id?: string | null;
  department_name?: string | null;
  start_date: string;
  expires_at: string;
}

export type InvitationStatus = "pending" | "expired" | "accepted" | "declined" | "withdrawn" | "replaced";

export interface InvitationTerms extends PayTerms {
  invitation_id: string;
  employer_name: string;
  department_name?: string | null;
  start_date: string;
  expires_at: string;
}

/** Behind an email link. `terms` come only for the signed-in recipient. */
export interface InvitationPreview {
  status: InvitationStatus;
  employer_name: string;
  email_hint: string;
  expires_at: string;
  for_you: boolean | null;
  terms: InvitationTerms | null;
}

export interface EmailPreferences {
  language: "en" | "ru";
  email_new_requests: boolean;
  email_company_updates: boolean;
  decides_requests: boolean;
}

export interface EmploymentRead {
  id: string;
  employee_id: string;
  employer_id: string;
  employment_type?: string | null;
  status: string;
  start_date?: string | null;
  end_date?: string | null;
  eligible_from?: string | null;
  eligible_to?: string | null;
  created_at: string;
  updated_at?: string | null;
}

export interface SalaryProfileRead {
  id: string;
  employment_id: string;
  currency: string;
  monthly_salary_amount_minor: number;
  pay_schedule: string;
  payday_day?: number | null;
  effective_from: string;
  effective_to?: string | null;
  status: string;
  source: string;
  created_at: string;
  updated_at?: string | null;
}

export interface EwaPolicyRead {
  id: string;
  employer_id: string;
  enabled: boolean;
  max_access_percentage: number;
  max_withdrawals_per_period?: number | null;
  minimum_tenure_days?: number | null;
  minimum_remaining_salary_minor?: number | null;
  minimum_withdrawal_minor?: number | null;
  maximum_withdrawal_minor?: number | null;
  created_at: string;
  updated_at?: string | null;
}

export type WageAccessRequestStatus =
  | "pending"
  | "approved"
  | "paid"
  | "rejected"
  | "cancelled"
  // Legacy rows may still carry "completed"; the backend lifecycle uses
  // pending → approved → paid (plus rejected / cancelled).
  | "completed";

/**
 * Shape of `GET /ewa/requests` (backend `schemas.ewa.WageAccessRequestResponse`).
 * Field-for-field match, including the lifecycle timestamps and the optional
 * pay-period binding, so the History page can report real statuses and dates.
 */
export interface WageAccessRequest {
  id: string;
  user_id: string;
  amount_minor: number;
  status: WageAccessRequestStatus;
  reason?: string | null;
  pay_period_start?: string | null;
  pay_period_end?: string | null;
  approved_at?: string | null;
  rejected_at?: string | null;
  cancelled_at?: string | null;
  paid_at?: string | null;
  rejection_reason?: string | null;
  created_at: string;
  updated_at?: string | null;
}

export interface Transaction {
  id: string;
  user_id: string;
  type: "income" | "expense";
  amount_minor: number;
  category?: string;
  merchant?: string;
  description?: string;
  date?: string;
  created_at?: string;
}

export interface FinanceSummary {
  total_income_minor: number;
  total_expense_minor: number;
  net_balance_minor: number;
  transaction_count: number;
  /** Current calendar month, calculated on the server. */
  month_start: string | null;
  month_end: string | null;
  month_income_minor: number;
  month_expense_minor: number;
  month_net_minor: number;
  carried_over_minor: number;
  bills_unpaid_minor: number;
  budgets_set_aside_minor: number;
  goals_set_aside_minor: number;
  reserve_minor: number | null;
  /** null when no income is recorded this month: unknown, not zero. */
  safe_to_spend_minor: number | null;
  safe_to_spend_per_day_minor: number | null;
  days_left_in_month: number;
}

export type PurchaseOutcome = "fits" | "uses_budgets" | "exceeds_income" | "no_income_recorded";

export type ProtectionKind = "goals" | "reserve" | "budgets" | "bills";

export interface PurchaseAnalysis {
  outcome: PurchaseOutcome;
  /** "uses_*" names the first protection the purchase would take money from. */
  verdict: "covered" | "over_budget" | `uses_${ProtectionKind}` | "already_short" | "exceeds_money_left" | "unknown";
  /** The most that keeps everything covered. null without recorded income. */
  safer_amount_minor: number | null;
  /** Money with a purpose, after the purchase. */
  protections: {
    kind: ProtectionKind;
    needed_minor: number;
    covered_minor: number;
    short_minor: number;
    /** Missing already before the purchase. */
    short_before_minor: number;
  }[];
  reasons: string[];
  missing_data: string[];
  purchase_amount_minor: number;
  category: string | null;
  /** The requested category when no budget exists for it. */
  unbudgeted_category: string | null;
  period_start: string;
  period_end: string;
  income_minor: number;
  carried_over_minor: number;
  expense_minor: number;
  /** Includes money carried over from last month. */
  net_before_minor: number;
  net_after_minor: number;
  set_aside_in_budgets_minor: number;
  safe_to_spend_before_minor: number | null;
  safe_to_spend_after_minor: number | null;
  shortfall_minor: number | null;
  category_budget_remaining_before_minor: number | null;
  category_budget_remaining_after_minor: number | null;
}

export interface FinancialContextEmployment {
  employment_id?: string | null;
  employer_id?: string | null;
  employer_name?: string | null;
  employment_status?: string | null;
}

export interface FinancialContextIncome {
  salary_amount_minor?: number | null;
  currency?: string | null;
  pay_period_start?: string | null;
  pay_period_end?: string | null;
}

export interface FinancialContextEwa {
  earned_amount_minor: number;
  policy_limit_minor: number;
  reserved_amount_minor: number;
  paid_amount_minor: number;
  available_amount_minor: number;
  max_requestable_amount_minor: number;
  pay_period_start?: string | null;
  pay_period_end?: string | null;
  calculation_date?: string | null;
  salary_amount_minor?: number | null;
  eligible: boolean;
  eligibility_reasons: string[];
  minimum_withdrawal_minor?: number | null;
  maximum_withdrawal_minor?: number | null;
  can_request_withdrawal: boolean;
  max_withdrawals_per_period?: number | null;
  withdrawals_this_period: number;
}

export interface FinancialContextRecentWithdrawal {
  id: string;
  amount_minor: number;
  status: string;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface FinancialContextWithdrawalHistory {
  available: boolean;
  total_requests: number;
  pending_count: number;
  approved_count: number;
  paid_count: number;
  rejected_count: number;
  cancelled_count: number;
  requested_amount_minor: number;
  paid_amount_minor: number;
  recent_requests: FinancialContextRecentWithdrawal[];
}

export interface FinancialContextCategory {
  category: string;
  amount_minor: number;
  transaction_count: number;
}

export interface FinancialContextSpending {
  available: boolean;
  total_spending_minor?: number | null;
  transaction_count: number;
  essential_spending_minor?: number | null;
  discretionary_spending_minor?: number | null;
  category_breakdown: FinancialContextCategory[];
}

export interface FinancialContextBudget {
  available: boolean;
  total_budget_minor?: number | null;
  spent_minor?: number | null;
  remaining_minor?: number | null;
}

export interface FinancialContextGoal {
  id: string;
  title: string;
  target_minor: number;
  current_minor: number;
  status: string;
  progress_pct: number;
}

export interface FinancialContextGoals {
  available: boolean;
  active_goals_count?: number | null;
  total_target_minor?: number | null;
  total_saved_minor?: number | null;
  goals: FinancialContextGoal[];
}

export interface FinancialContextDataQuality {
  has_salary_profile: boolean;
  has_ewa_policy: boolean;
  has_transactions: boolean;
  has_budget: boolean;
  has_goals: boolean;
  missing_data: string[];
}

export interface FinancialContext {
  user_id: string;
  generated_at?: string | null;
  calculation_date?: string | null;
  employment: FinancialContextEmployment;
  income: FinancialContextIncome;
  ewa: FinancialContextEwa;
  withdrawal_history: FinancialContextWithdrawalHistory;
  spending: FinancialContextSpending;
  budget: FinancialContextBudget;
  goals: FinancialContextGoals;
  data_quality: FinancialContextDataQuality;
}

export interface EarnedWages {
  id: string;
  user_id: string;
  earned_amount_minor: number;
  accessed_amount_minor: number;
  available_amount_minor: number;
  period_start?: string;
  period_end?: string;
}

export interface EWAResultResponse {
  salary_amount_minor: number;
  earned_amount_minor: number;
  policy_limit_minor: number;
  reserved_amount_minor: number;
  paid_amount_minor: number;
  available_amount_minor: number;
  pay_period_start: string;
  pay_period_end: string;
  calculation_date: string;
  eligible: boolean;
  eligibility_reasons: string[];
  minimum_withdrawal_minor: number | null;
  maximum_withdrawal_minor: number | null;
  can_request_withdrawal: boolean;
  max_withdrawals_per_period: number | null;
  withdrawals_this_period: number;
  max_requestable_amount_minor: number;
  pay_type?: "monthly" | "hourly" | null;
  hourly_rate_minor?: number | null;
  approved_minutes?: number;
  waiting_shifts?: number;
}

/** Employer-scoped listing: also says who is asking, and if it is the viewer. */
export interface WageAccessRequestRead extends WageAccessRequest {
  employee_name?: string | null;
  department_name?: string | null;
  employment_status?: string | null;
  is_own_request?: boolean;
}

export interface Budget {
  id: string;
  user_id: string;
  category: string;
  limit_minor: number;
  spent_minor: number;
  period: string;
  remaining_minor: number;
}

export interface Goal {
  id: string;
  user_id: string;
  title: string;
  target_minor: number;
  current_minor: number;
  deadline?: string;
  status: string;
  progress_pct: number;
  monthly_plan_minor: number | null;
  saved_this_month_minor: number;
}

export interface PlannedBill {
  id: string;
  title: string;
  amount_minor: number;
  category: string | null;
  /** The next unpaid date. */
  due_date: string;
  repeats_monthly: boolean;
  paid_on: string | null;
  status: "due" | "overdue" | "paid";
}

/** How much to keep so that the money lasts until the next pay. */
export interface ReserveAdvice {
  status: "ready" | "too_short" | "no_regular_pay";
  next_pay: string | null;
  usual_pay_minor: number | null;
  need_minor: number | null;
  /** The part that unpaid bills and budgets already hold. */
  covered_minor: number;
  reserve_minor: number | null;
  safe_to_spend_minor: number | null;
}

/** What a bank statement holds, before anything is added. */
export interface StatementPreview {
  first_day: string;
  last_day: string;
  found: number;
  new: number;
  duplicates: number;
  skipped: number;
  income_minor: number;
  expense_minor: number;
  balance_minor: number | null;
  pay_status: ReserveAdvice["status"];
  usual_pay_minor: number | null;
  next_pay: string | null;
  bills: { title: string; amount_minor: number; due_date: string }[];
  newest: { date: string; amount_minor: number; text: string; category: string }[];
  /** In the demo the file takes the place of the made-up records. */
  replaces: boolean;
}

export interface FinancialSettings {
  /** What the person typed. null: never set. */
  reserve_minor: number | null;
  /** ARQAU works the reserve out every day. The one in use is in the summary. */
  reserve_auto?: boolean;
  carried_over_minor: number | null;
  month: string;
}

export interface WithdrawalDecisionResponse {
  requested_amount_minor: number;
  requestable: boolean;
  blocking_reasons: string[];
  current_available_amount_minor: number | null;
  max_requestable_amount_minor: number | null;
  snapshot_only: boolean;
  decision: StructuredDecision;
}

export interface DecisionFact {
  code: string;
  text: string;
}

export interface DecisionConsideration {
  code: string;
  text: string;
}

export interface DecisionOption {
  code: string;
  text: string;
}

export interface AIMetadata {
  generated: boolean;
  fallback_used: boolean;
  provider: string | null;
  model: string | null;
}

export interface StructuredDecision {
  summary: string;
  status_explanation: string;
  key_facts: DecisionFact[];
  considerations: DecisionConsideration[];
  options: DecisionOption[];
  data_limitations: string[];
  disclaimer: string;
  ai_metadata: AIMetadata;
}

/**
 * Authoritative, read-only withdrawal analysis (Phase 3.2).
 *
 * Field-for-field match of the backend `financial_context.WithdrawalAnalysis`
 * schema. There is deliberately NO risk level, recommendation, reserve status
 * or covered-expenses flag: those encoded an AI-side financial calculation the
 * backend architecture prohibits. Every value here is server-owned.
 */
export interface WithdrawalRequestability {
  requestable: boolean;
  blocking_reasons: string[];
  authoritative_eligibility_reasons: string[];
}

export interface WithdrawalCurrentState {
  salary_amount_minor?: number | null;
  earned_amount_minor?: number | null;
  policy_limit_minor?: number | null;
  reserved_amount_minor?: number | null;
  paid_amount_minor?: number | null;
  available_amount_minor?: number | null;
  max_requestable_amount_minor?: number | null;
}

export interface WithdrawalImpact {
  remaining_available_amount_minor?: number | null;
  remaining_max_requestable_amount_minor?: number | null;
  requested_share_of_earned_bps?: number | null;
  requested_share_of_policy_limit_bps?: number | null;
  exposure_before_minor?: number | null;
  exposure_after_minor?: number | null;
  exposure_share_of_earned_before_bps?: number | null;
  exposure_share_of_earned_after_bps?: number | null;
}

export interface WithdrawalFrequency {
  withdrawals_this_period: number;
  max_withdrawals_per_period?: number | null;
  remaining_slots_before?: number | null;
  remaining_slots_after?: number | null;
}

export interface WithdrawalBudgetImpact {
  available: boolean;
  total_budget_minor?: number | null;
  current_spent_minor?: number | null;
  current_remaining_minor?: number | null;
  withdrawal_share_of_budget_bps?: number | null;
}

export interface WithdrawalDataQuality {
  has_transactions: boolean;
  has_budget: boolean;
  has_goals: boolean;
  unavailable_analysis?: string | null;
}

export interface WithdrawalAnalysis {
  requested_amount_minor: number;
  requestability: WithdrawalRequestability;
  current_state: WithdrawalCurrentState;
  impact: WithdrawalImpact;
  withdrawal_frequency: WithdrawalFrequency;
  budget_impact: WithdrawalBudgetImpact;
  data_quality: WithdrawalDataQuality;
  snapshot_only: boolean;
}

export interface CopilotFact {
  code: string;
  text: string;
}

export interface CopilotMetadata {
  generated: boolean;
  fallback_used: boolean;
  provider: string | null;
  model: string | null;
  fallback_reason: string | null;
}

export interface SpendingCategoryFact {
  category: string;
  amount_minor: number;
  transaction_count: number;
}

/** An unpaid bill due by the end of the month, in the order to pay. */
export interface CopilotBill {
  title: string;
  amount_minor: number;
  due_date: string;
  overdue: boolean;
  payments: number;
}

export interface CopilotGoal {
  title: string;
  target_minor: number;
  saved_minor: number;
  left_to_save_minor: number;
  progress_percent: number;
  monthly_plan_minor: number | null;
  saved_this_month_minor: number;
  plan_left_this_month_minor: number | null;
}

/** Spending over the same days of two months. The change has no sign: `direction` says which way. */
export interface SpendingChange {
  category: string;
  current_minor: number;
  previous_minor: number;
  /** "new": nothing was spent on it in those days, so there is no percentage. */
  direction: "more" | "less" | "same" | "new";
  change_minor: number;
  change_percent: number | null;
}

export interface SpendingComparison {
  current_start: string;
  current_end: string;
  previous_start: string;
  previous_end: string;
  /** Set when recording began after `previous_start`. */
  records_start: string | null;
  total: SpendingChange;
  categories: SpendingChange[];
}

export type AnswerVisual = "month_breakdown" | "category_breakdown" | "spending_comparison";

export interface AuthoritativeCopilotFacts {
  income_amount_minor?: number | null;
  upcoming_bills_unpaid_minor?: number | null;
  budgets_set_aside_minor?: number | null;
  goals_set_aside_minor?: number | null;
  reserve_target_minor?: number | null;
  safe_to_spend_minor?: number | null;
  month?: { money_minor: number; short_minor: number; other_spending_minor: number; days_left: number } | null;
  spending_comparison?: SpendingComparison | null;
  bills?: CopilotBill[];
  goal_plans?: CopilotGoal[];
  calculation_date: string | null;
  pay_period_start: string | null;
  pay_period_end: string | null;
  salary_amount_minor: number | null;
  currency: string | null;
  earned_amount_minor: number | null;
  policy_limit_minor: number | null;
  reserved_amount_minor: number | null;
  paid_amount_minor: number | null;
  available_amount_minor: number | null;
  max_requestable_amount_minor: number | null;
  minimum_withdrawal_minor: number | null;
  maximum_withdrawal_minor: number | null;
  eligible: boolean | null;
  eligibility_reasons: string[];
  can_request_withdrawal: boolean | null;
  withdrawals_this_period: number | null;
  max_withdrawals_per_period: number | null;
  total_withdrawal_requests: number | null;
  pending_withdrawal_count: number | null;
  approved_withdrawal_count: number | null;
  paid_withdrawal_count: number | null;
  paid_withdrawal_amount_minor: number | null;
  spending_available: boolean | null;
  total_spending_minor: number | null;
  transaction_count: number | null;
  top_spending_categories: SpendingCategoryFact[];
  budget_available: boolean | null;
  budget_total_minor: number | null;
  budget_spent_minor: number | null;
  budget_remaining_minor: number | null;
  goals_available: boolean | null;
  active_goals_count: number | null;
  total_goal_target_minor: number | null;
  total_goal_saved_minor: number | null;
  has_salary_profile: boolean | null;
  has_ewa_policy: boolean | null;
  has_transactions: boolean | null;
  has_budget: boolean | null;
  has_goals: boolean | null;
  missing_data: string[];
  availability_note: string;
}

export interface CopilotResponse {
  response: string;
  key_facts: CopilotFact[];
  data_limitations: string[];
  suggested_questions: string[];
  disclaimer: string;
  authoritative_facts: AuthoritativeCopilotFacts;
  withdrawal_analysis: WithdrawalAnalysis | null;
  purchase_analysis?: PurchaseAnalysis | null;
  /** Putting an amount aside on top of the plans: the same arithmetic as a purchase. */
  saving_analysis?: PurchaseAnalysis | null;
  /** Records the question is about, to list by name next to the answer. */
  related_records?: ("bills" | "goals")[];
  /** Pictures that belong to the question, chosen by the server and drawn from `authoritative_facts`. */
  visuals?: AnswerVisual[];
  product_search_results: ProductSearchResultItem[] | null;
  conversation_id: string | null;
  conversation_persisted: boolean;
  ai_metadata: CopilotMetadata;
  read_only: boolean;
  snapshot_only: boolean;
}

export interface ProductSearchResultItem {
  source: string;
  product_id: string;
  title: string;
  price_minor: number;
  currency: string;
  seller: string | null;
  url: string | null;
  availability: string | null;
  delivery_info: string | null;
}

class ApiError extends Error {
  status: number;
  retryAfter: number | null;
  constructor(message: string, status: number, retryAfter: number | null = null) {
    super(message);
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

function parseRetryAfter(header: string | null): number | null {
  if (!header) return null;
  const seconds = Number(header.trim());
  if (!Number.isNaN(seconds) && Number.isFinite(seconds)) {
    return Math.max(0, seconds);
  }
  const date = new Date(header);
  if (!Number.isNaN(date.getTime())) {
    const diff = Math.floor((date.getTime() - Date.now()) / 1000);
    return Math.max(0, diff);
  }
  return null;
}

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem("arqau_token");
}

function setToken(token: string) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem("arqau_token", token);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new StorageEvent("storage", { key: "arqau_token", newValue: token }));
  }
}

function clearToken() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem("arqau_token");
  if (typeof window !== "undefined") {
    window.dispatchEvent(new StorageEvent("storage", { key: "arqau_token", newValue: null }));
  }
}

const REFRESH_LOCK_NAME = "arqau_refresh_lock";
const REFRESH_CHANNEL_NAME = "arqau_refresh_channel";
const SESSION_VERSION_KEY = "arqau_session_version";

function getSessionVersion(): number {
  if (typeof window === "undefined") return 0;
  const v = window.localStorage.getItem(SESSION_VERSION_KEY);
  return v ? parseInt(v, 10) : 0;
}

function setSessionVersion(version: number): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(SESSION_VERSION_KEY, String(version));
  window.dispatchEvent(new StorageEvent("storage", { key: SESSION_VERSION_KEY, newValue: String(version) }));
}

// False when the last refresh failed for a temporary reason (network, 5xx), in
// which case the session must be kept.
let refreshRejected = true;
let refreshPromise: Promise<boolean> | null = null;
let broadcastChannel: BroadcastChannel | null = null;

function getBroadcastChannel(): BroadcastChannel | null {
  if (typeof window === "undefined") return null;
  if (!broadcastChannel) {
    try {
      broadcastChannel = new BroadcastChannel(REFRESH_CHANNEL_NAME);
      broadcastChannel.onmessage = (event) => {
        if (event.data === "logout") {
          clearToken();
          refreshPromise = null;
        } else if (event.data === "refresh_success") {
          // Another tab refreshed successfully; invalidate local promise so next call re-checks
          refreshPromise = null;
        }
      };
    } catch {
      broadcastChannel = null;
    }
  }
  return broadcastChannel;
}

// Test-only: reset cached broadcast channel
export function __test_resetBroadcastChannel(): void {
  broadcastChannel = null;
}

function broadcastRefreshSuccess(): void {
  const ch = getBroadcastChannel();
  if (ch) ch.postMessage("refresh_success");
}

function broadcastLogout(): void {
  const ch = getBroadcastChannel();
  if (ch) ch.postMessage("logout");
}

async function withRefreshLock<T>(operation: () => Promise<T>): Promise<T> {
  if (typeof window === "undefined") {
    return operation();
  }

  if (navigator.locks) {
    // Web Locks API: exclusive lock per origin
    // The lock is held for the duration of the callback and released when it returns
    return await (navigator as any).locks.request(REFRESH_LOCK_NAME, { mode: "exclusive" }, async () => {
      return await operation();
    });
  }

  // Fallback: no lock available, proceed without cross-tab exclusion
  return operation();
}

async function doRefresh(): Promise<boolean> {
  refreshRejected = false;
  try {
    const response = await fetch(`${BFF_BASE}/auth/refresh`, {
      method: "POST",
      credentials: "same-origin",
    });
    if (!response.ok) {
      refreshRejected = !(response.status === 429 || response.status >= 500);
      return false;
    }
    const data = await response.json().catch(() => ({}));
    if (data.access_token) {
      setToken(data.access_token);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

async function refreshOnce(): Promise<boolean> {
  const versionBefore = getSessionVersion();

  // Fast path: if another tab already refreshed, re-check token
  if (refreshPromise) {
    try {
      const result = await refreshPromise;
      if (result && getToken()) return true;
    } catch {
      // Previous refresh failed; proceed to attempt our own
    }
  }

  return withRefreshLock(async () => {
    // Double-check inside lock using session version (reliable cross-tab signal)
    if (getSessionVersion() > versionBefore) {
      // Another tab already refreshed; our token should be valid
      if (getToken()) return true;
    }

    // Check if refreshPromise is still valid (from a previous attempt in this tab)
    if (refreshPromise) {
      try {
        const result = await refreshPromise;
        if (result && getToken()) return true;
      } catch {
        // Previous refresh failed; proceed to attempt our own
      }
    }

    refreshPromise = (async () => {
      try {
        const success = await doRefresh();
        if (success) {
          setSessionVersion(getSessionVersion() + 1);
          broadcastRefreshSuccess();
        }
        return success;
      } finally {
        refreshPromise = null;
      }
    })();

    return await refreshPromise;
  });
}

/** Login and registration answer 401 for bad credentials, not for an expired token. */
function usesSession(path: string): boolean {
  return !path.startsWith("/auth/") || ["/auth/me", "/auth/onboarding", "/auth/preferences"].includes(path);
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  retries = 1
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> || {}),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const method = (options.method || "GET").toUpperCase();
  const isIdempotent = method === "GET" || method === "HEAD" || method === "OPTIONS";

  let lastError: Error | null = null;
  let attemptedRefresh = false;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers,
      });

      if (!response.ok) {
        const retryAfterHeader = response.headers?.get?.("Retry-After") ?? null;
        const retryAfter = parseRetryAfter(retryAfterHeader);

        if (response.status === 401 && !attemptedRefresh && usesSession(path)) {
          attemptedRefresh = true;
          const refreshed = await refreshOnce();
          if (refreshed) {
            const newToken = getToken();
            if (newToken) {
              headers["Authorization"] = `Bearer ${newToken}`;
              continue;
            }
          }
          if (!refreshRejected) {
            throw new ApiError("Service temporarily unavailable. Please try again later.", 503);
          }
          clearToken();
          // The session check runs on public pages too; it must not leave them.
          if (typeof window !== "undefined" && !path.startsWith("/auth/") && !window.location.pathname.startsWith("/login")) {
            window.location.href = loginHref(true);
          }
        }

        if (response.status === 429) {
          const message = retryAfter !== null
            ? `Rate limited. Please try again in ${retryAfter} second${retryAfter === 1 ? "" : "s"}.`
            : "Rate limited. Please try again later.";
          throw new ApiError(message, 429, retryAfter);
        }

        if (response.status === 403) {
          const refusal = await response.json().catch(() => null);
          if (refusal?.detail === DEMO_REFUSAL) throw new ApiError(DEMO_REFUSAL, 403);
          throw new ApiError("Permission denied. You do not have access to this resource.", 403);
        }

        if (response.status >= 500 && response.status < 600) {
          const messages: Record<number, string> = {
            500: "Server error. Please try again later.",
            502: "Service temporarily unavailable. Please try again later.",
            503: "Service unavailable. Please try again later.",
            504: "Gateway timeout. Please try again later.",
          };
          const message = messages[response.status] || "Server error. Please try again later.";
          throw new ApiError(message, response.status);
        }

        const body = await response.json().catch(() => ({}));
        const detail = toReadableError(body?.detail ?? body?.message, `HTTP ${response.status}`);
        throw new ApiError(detail, response.status);
      }

      if (response.status === 204) {
        return undefined as T;
      }

      return response.json();
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));

      // Retry on network errors only for idempotent requests; retry 429 for idempotent
      const shouldRetry = attempt < retries
        && !(lastError instanceof ApiError)
        && isIdempotent
        || (lastError instanceof ApiError
            && lastError.status === 429
            && isIdempotent
            && attempt < retries);

      if (shouldRetry) {
        await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
      } else {
        break;
      }
    }
  }

  throw lastError || new Error("Request failed");
}

/** What the server says when an action would reach people outside the demo. */
export const DEMO_REFUSAL = "Not available in the demo";

/** The free backend sleeps when nobody uses it. Asking early shortens the wait. */
export function wakeServer() {
  void fetch(`${API_BASE}/health`).catch(() => {});
}

function openDemo(role: DemoRole, language: string, reset: boolean, token: string | null) {
  return fetch(`${BFF_BASE}/auth/demo`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ role, language, reset }),
    credentials: "same-origin",
  });
}

export const api = {
  waitlist: {
    /** Resolves only when the server has saved the address. */
    join: async (email: string, language: string) => {
      const response = await fetch(`${BFF_BASE}/waitlist`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, language }),
        credentials: "same-origin",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data?.status !== "received") {
        throw new ApiError("The request was not saved", response.ok ? 502 : response.status, parseRetryAfter(response.headers?.get?.("Retry-After") ?? null));
      }
    },
  },

  auth: {
    register: async (email: string, password: string, name: string | undefined, invitation: string) => {
      const response = await fetch(`${BFF_BASE}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, name, invitation }),
        credentials: "same-origin",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const detail = toReadableError(data?.error ?? data?.detail ?? data?.message, "Registration failed");
        throw new ApiError(detail, response.status, parseRetryAfter(response.headers?.get?.("Retry-After") ?? null));
      }
      markDemo(false);
      if (data.access_token) setToken(data.access_token);
      return data;
    },
    login: async (email: string, password: string) => {
      const response = await fetch(`${BFF_BASE}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
        credentials: "same-origin",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const detail = toReadableError(data?.error ?? data?.detail ?? data?.message, "Login failed");
        throw new ApiError(detail, response.status, parseRetryAfter(response.headers?.get?.("Retry-After") ?? null));
      }
      markDemo(false);
      if (data.access_token) setToken(data.access_token);
      return data;
    },
    /** `inside`: called from a demo account, so the role changes in the same copy. */
    demo: async (role: DemoRole, language: string, { reset = false, inside = false } = {}) => {
      let response = await openDemo(role, language, reset && inside, inside ? getToken() : null);
      if (response.status === 401 && inside) {
        // The access token is short-lived. If the demo itself is over, a new one opens.
        const renewed = await refreshOnce();
        if (!renewed && !refreshRejected) throw new ApiError("Service temporarily unavailable. Please try again later.", 503);
        response = await openDemo(role, language, reset && renewed, renewed ? getToken() : null);
      }
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const detail = toReadableError(data?.error, "The demo did not open");
        throw new ApiError(detail, response.status, parseRetryAfter(response.headers?.get?.("Retry-After") ?? null));
      }
      markDemo(true);
      setToken(data.access_token);
      return data;
    },
    logout: async () => {
      try {
        await fetch(`${BFF_BASE}/auth/logout`, {
          method: "POST",
          credentials: "same-origin",
        });
      } catch {
        // Ignore network errors; logout is best-effort
      } finally {
        markDemo(false);
        clearToken();
        setSessionVersion(0);
        broadcastLogout();
      }
    },
    refresh: async () => {
      const response = await fetch(`${BFF_BASE}/auth/refresh`, {
        method: "POST",
        credentials: "same-origin",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const detail = data?.error || data?.detail || data?.message || "Token refresh failed";
        throw new ApiError(detail, response.status);
      }
      if (data.access_token) setToken(data.access_token);
      // BFF strips refresh_token from JSON response; return only access_token and rest
      const { refresh_token, ...rest } = data;
      return rest;
    },
    me: () => request<User>("/auth/me"),
    preferences: () => request<EmailPreferences>("/auth/preferences"),
    savePreferences: (data: Partial<EmailPreferences>) =>
      request<EmailPreferences>("/auth/preferences", { method: "PATCH", body: JSON.stringify(data) }),
  },

  employers: {
    // Creates a company for the authenticated user, who becomes its
    // employer_admin. Requires a valid access token (attached by `request`).
    create: (data: EmployerCreate) =>
      request<EmployerRead>("/employers/", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    /** Only for the caller's own email. Everyone else gets an invitation. */
    onboardEmployee: (
      employerId: string,
      data: {
        email: string;
        display_name?: string;
        external_employee_id?: string;
        department_id?: string;
        currency?: string;
        pay_schedule?: "monthly" | "biweekly" | "weekly" | "other";
        payday_day?: number;
        start_date?: string;
        eligible_from?: string;
        effective_from?: string;
      } & PayInput,
    ) =>
      request<{
        employee: EmployeeRead;
        employment: EmploymentRead;
        salary_profile: SalaryProfileRead;
      }>(`/employers/${encodeURIComponent(employerId)}/employees/onboard`, {
        method: "POST",
        body: JSON.stringify(data),
      }),
    getPolicy: (employerId: string) =>
      request<EwaPolicyRead>(`/employers/${encodeURIComponent(employerId)}/ewa/policy`),
    savePolicy: (employerId: string, data: Omit<EwaPolicyRead, "id" | "employer_id" | "created_at" | "updated_at">) =>
      request<EwaPolicyRead>(`/employers/${encodeURIComponent(employerId)}/ewa/policy`, {
        method: "PUT",
        body: JSON.stringify(data),
      }),
    listRequests: (employerId: string, status?: string) => {
      const query = status ? `?status_filter=${encodeURIComponent(status)}` : "";
      return request<WageAccessRequestRead[]>(
        `/ewa/employers/${encodeURIComponent(employerId)}/requests${query}`,
      );
    },
    approveRequest: (employerId: string, requestId: string) =>
      request<WageAccessRequestRead>(`/ewa/employers/${encodeURIComponent(employerId)}/requests/${encodeURIComponent(requestId)}/approve`, { method: "POST" }),
    rejectRequest: (employerId: string, requestId: string, reason?: string) =>
      request<WageAccessRequestRead>(`/ewa/employers/${encodeURIComponent(employerId)}/requests/${encodeURIComponent(requestId)}/reject${reason ? `?reason=${encodeURIComponent(reason)}` : ""}`, { method: "POST" }),
    recordExternalPayout: (employerId: string, requestId: string) =>
      request<WageAccessRequestRead>(`/ewa/employers/${encodeURIComponent(employerId)}/requests/${encodeURIComponent(requestId)}/pay`, { method: "POST" }),
  },

  company: {
    memberships: () => request<CompanyMembership[]>("/employers/memberships"),
    update: (id: string, data: { legal_name?: string; display_name?: string; registration_number?: string }) =>
      request<EmployerRead>(`/employers/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    overview: (id: string, month: string) =>
      request<CompanyOverview>(`/employers/${id}/overview${month ? `?month=${month}` : ""}`),
    departments: (id: string) => request<CompanyDepartment[]>(`/employers/${id}/departments`),
    createDepartment: (id: string, name: string) =>
      request<CompanyDepartment>(`/employers/${id}/departments`, { method: "POST", body: JSON.stringify({ name }) }),
    renameDepartment: (id: string, departmentId: string, name: string) =>
      request<CompanyDepartment>(`/employers/${id}/departments/${departmentId}`, { method: "PATCH", body: JSON.stringify({ name }) }),
    removeDepartment: (id: string, departmentId: string) =>
      request<void>(`/employers/${id}/departments/${departmentId}`, { method: "DELETE" }),
    members: (id: string) => request<CompanyMember[]>(`/employers/${id}/members`),
    addMember: (id: string, data: { employment_id: string; role: CompanyRole; department_id: string | null }) =>
      request<CompanyMember>(`/employers/${id}/members`, { method: "POST", body: JSON.stringify(data) }),
    updateMember: (id: string, memberId: string, data: { role: CompanyRole; department_id: string | null }) =>
      request<CompanyMember>(`/employers/${id}/members/${memberId}`, { method: "PATCH", body: JSON.stringify(data) }),
    removeMember: (id: string, memberId: string) =>
      request<void>(`/employers/${id}/members/${memberId}`, { method: "DELETE" }),
    invitations: (id: string) => request<CompanyInvitation[]>(`/employers/${id}/invitations`),
    invite: (id: string, data: {
      email: string; display_name?: string; external_employee_id?: string; department_id?: string;
      start_date?: string; language: "en" | "ru";
    } & PayInput) => request<CompanyInvitation>(`/employers/${id}/invitations`, { method: "POST", body: JSON.stringify(data) }),
    resendInvitation: (id: string, invitationId: string) =>
      request<CompanyInvitation>(`/employers/${id}/invitations/${invitationId}/resend`, { method: "POST" }),
    withdrawInvitation: (id: string, invitationId: string) =>
      request<CompanyInvitation>(`/employers/${id}/invitations/${invitationId}/withdraw`, { method: "POST" }),
    activity: (id: string, offset = 0) =>
      request<{ items: CompanyActivity[]; next_offset: number | null }>(`/employers/${id}/activity?offset=${offset}`),
  },

  employees: {
    // Creates an Employee record for an existing ARQAU user. The caller must
    // have employer scope (EmployerAdmin membership); the service rejects
    // unknown users and duplicate profiles.
    create: (data: {
      user_id?: string;
      email?: string;
      display_name?: string;
      external_employee_id?: string;
      status?: string;
    }) =>
      request<EmployeeRead>("/employees/", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    list: (employerId: string) =>
      request<EmployerEmployee[]>(`/employers/${encodeURIComponent(employerId)}/employees`),
  },

  employments: {
    // Links an Employee to the caller's employer. employer_id is derived
    // re-validated server-side against the caller's company rights.
    create: (data: {
      employee_id: string;
      employer_id: string;
      employment_type?: string;
      status?: string;
      start_date?: string;
      end_date?: string;
      eligible_from?: string;
      eligible_to?: string;
    }) =>
      request<EmploymentRead>("/employments/", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    edit: (id: string, data: { display_name?: string; external_employee_id?: string; department_id?: string | null }) =>
      request<EmploymentRead>(`/employments/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    /** Ends it now. Nothing is deleted. */
    end: (id: string, data: { last_day: string; keep_owner_access?: boolean }) =>
      request<EmploymentEndResult>(`/employments/${id}/end`, { method: "POST", body: JSON.stringify(data) }),
    withdraw: (id: string) =>
      request<EmploymentRead>(`/employments/${id}/withdraw`, { method: "POST" }),
    invitations: () => request<EmploymentInvitation[]>("/employments/invitations"),
    accept: (employmentId: string) =>
      request<EmploymentRead>(`/employments/${encodeURIComponent(employmentId)}/accept`, { method: "POST" }),
    decline: (employmentId: string) =>
      request<EmploymentRead>(`/employments/${encodeURIComponent(employmentId)}/decline`, { method: "POST" }),
  },

  invitations: {
    /** Only those sent to an address this person has already confirmed. */
    mine: () => request<InvitationTerms[]>("/invitations/mine"),
    // POST keeps the token out of addresses and server logs.
    preview: (token: string) =>
      request<InvitationPreview>("/invitations/preview", { method: "POST", body: JSON.stringify({ token }) }),
    accept: (data: { token: string } | { invitation_id: string }) =>
      request<{ employer_name: string }>("/invitations/accept", { method: "POST", body: JSON.stringify(data) }),
    decline: (data: { token: string } | { invitation_id: string }) =>
      request<void>("/invitations/decline", { method: "POST", body: JSON.stringify(data) }),
  },

  shifts: {
    mine: () => request<WorkShift[]>("/shifts/mine"),
    addMine: (data: { work_date: string; minutes: number }) =>
      request<WorkShift>("/shifts/mine", { method: "POST", body: JSON.stringify(data) }),
    list: (employerId: string) => request<CompanyShifts>(`/shifts/employers/${encodeURIComponent(employerId)}`),
    add: (employerId: string, data: { employment_id: string; work_date: string; minutes: number }) =>
      request<WorkShift>(`/shifts/employers/${encodeURIComponent(employerId)}`, { method: "POST", body: JSON.stringify(data) }),
    approve: (id: string) => request<WorkShift>(`/shifts/${encodeURIComponent(id)}/approve`, { method: "POST" }),
    reject: (id: string) => request<WorkShift>(`/shifts/${encodeURIComponent(id)}/reject`, { method: "POST" }),
  },

  salary: {
    updatePay: (salaryProfileId: string, pay: PayInput) =>
      request<SalaryProfileRead>(`/salary-profiles/${encodeURIComponent(salaryProfileId)}`, {
        method: "PUT",
        body: JSON.stringify(pay),
      }),
    // One salary profile per employment. employment must be in scope.
    create: (data: {
      employment_id: string;
      currency: string;
      monthly_salary_amount_minor: number;
      pay_schedule: string;
      payday_day?: number;
      effective_from: string;
      effective_to?: string;
    }) =>
      request<SalaryProfileRead>("/salary-profiles/", {
        method: "POST",
        body: JSON.stringify(data),
      }),
  },

  finance: {
    getSummary: () => request<FinanceSummary>("/finance/summary"),
    getReserveAdvice: () => request<ReserveAdvice>("/finance/reserve-advice"),
    getStatementExample: (language: "en" | "ru") => request<{ content: string }>(`/finance/statement/example?language=${language}`),
    previewStatement: (content: string) =>
      request<StatementPreview>("/finance/statement/preview", { method: "POST", body: JSON.stringify({ content }) }),
    importStatement: (data: { content: string; bills: number[]; use_balance: boolean }) =>
      request<{ added: number; duplicates: number; bills: number }>("/finance/statement/import", { method: "POST", body: JSON.stringify(data) }),
    getTransactions: (limit = 100, offset = 0) =>
      request<Transaction[]>(`/transactions?limit=${limit}&offset=${offset}`),
    createTransaction: (data: { type: string; amount_minor: number; category?: string; merchant?: string; description?: string; date?: string }) =>
      request<Transaction>("/transactions", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    updateTransaction: (id: string, data: Partial<Transaction>) =>
      request<Transaction>(`/transactions/${id}`, {
        method: "PUT",
        body: JSON.stringify(data),
      }),
    deleteTransaction: (id: string) =>
      request<void>(`/transactions/${id}`, { method: "DELETE" }),
    getBudgets: () => request<Budget[]>("/budgets"),
    createBudget: (data: { category: string; limit_minor: number; period?: string }) =>
      request<Budget>("/budgets", { method: "POST", body: JSON.stringify(data) }),
    updateBudget: (id: string, data: { category?: string; limit_minor?: number }) =>
      request<Budget>(`/budgets/${id}`, { method: "PUT", body: JSON.stringify(data) }),
    deleteBudget: (id: string) =>
      request<void>(`/budgets/${id}`, { method: "DELETE" }),
    getGoals: () => request<Goal[]>("/goals"),
    createGoal: (data: { title: string; target_minor: number; current_minor?: number; monthly_plan_minor?: number; deadline?: string }) =>
      request<Goal>("/goals", { method: "POST", body: JSON.stringify(data) }),
    updateGoal: (id: string, data: { title?: string; target_minor?: number; add_minor?: number; monthly_plan_minor?: number | null }) =>
      request<Goal>(`/goals/${id}`, { method: "PUT", body: JSON.stringify(data) }),
    deleteGoal: (id: string) =>
      request<void>(`/goals/${id}`, { method: "DELETE" }),
    getBills: () => request<PlannedBill[]>("/planned-bills"),
    createBill: (data: { title: string; amount_minor: number; due_date: string; repeats_monthly: boolean; category?: string }) =>
      request<PlannedBill>("/planned-bills", { method: "POST", body: JSON.stringify(data) }),
    /** Records that a bill was paid. No money is moved. */
    payBill: (id: string, data: { due_date: string; record_expense: boolean }) =>
      request<PlannedBill>(`/planned-bills/${id}/pay`, { method: "POST", body: JSON.stringify(data) }),
    updateBill: (id: string, data: { title?: string; amount_minor?: number; due_date?: string; repeats_monthly?: boolean; category?: string | null }) =>
      request<PlannedBill>(`/planned-bills/${id}`, { method: "PUT", body: JSON.stringify(data) }),
    deleteBill: (id: string) =>
      request<void>(`/planned-bills/${id}`, { method: "DELETE" }),
  },

  ewa: {
    getEarned: () => request<EarnedWages>("/ewa/earned"),
    updateEarned: (data: { earned_amount_minor: number }) =>
      request<EarnedWages>("/ewa/earned", { method: "PUT", body: JSON.stringify(data) }),
    getAvailable: () => request<{ available_amount_minor: number }>("/ewa/available"),
    getCalculation: () => request<EWAResultResponse>("/ewa/calculation"),
    createRequest: (data: { amount_minor: number; reason?: string; idempotencyKey?: string }) =>
      request<WageAccessRequest>("/ewa/request", {
        method: "POST",
        body: JSON.stringify({
          amount_minor: data.amount_minor,
          reason: data.reason,
          idempotency_key: data.idempotencyKey,
        }),
      }),
    getRequests: () => request<WageAccessRequest[]>("/ewa/requests"),
    cancelRequest: (id: string) =>
      request<WageAccessRequest>(`/ewa/requests/${encodeURIComponent(id)}/cancel`, { method: "POST" }),
  },

  financial: {
    // Authoritative, read-only financial context for the authenticated user.
    // Identity comes exclusively from the access token; no caller-controlled
    // user_id / employee_id / employer_id selectors are sent.
    getContext: () => request<FinancialContext>("/financial/context"),

    // Deterministic, read-only analysis of a hypothetical withdrawal amount.
    // Strictly amount_minor, server-resolved identity. Never creates, reserves
    // or mutates anything: actual withdrawals require POST /ewa/request.
    analyzeScenario: (amount_minor: number) =>
      request<WithdrawalAnalysis>("/financial/withdrawal-analysis", {
        method: "POST",
        body: JSON.stringify({ amount_minor }),
      }),

    getSettings: () => request<FinancialSettings>("/financial/settings"),
    updateSettings: (data: { reserve_minor?: number | null; reserve_auto?: boolean; carried_over_minor?: number | null }) =>
      request<FinancialSettings>("/financial/settings", { method: "PUT", body: JSON.stringify(data) }),

    // What a purchase would do to this month's money. Read-only.
    analyzePurchase: (amount_minor: number, category?: string) =>
      request<PurchaseAnalysis>("/financial/purchase-analysis", {
        method: "POST",
        body: JSON.stringify({ amount_minor, category }),
      }),
  },

  ai: {
    analyzeWithdrawal: (amount_tenge: number) =>
      request<WithdrawalDecisionResponse>("/financial/withdrawal-decision", {
        method: "POST",
        body: JSON.stringify({ amount_minor: Math.round(amount_tenge * 100) }),
      }),
    /** `previous_questions`: the person's own last questions, so a short follow-up is understood. */
    chat: (message: string, previous_questions: string[] = [], signal?: AbortSignal) =>
      request<CopilotResponse>("/ai/chat", {
        method: "POST",
        body: JSON.stringify({ message, previous_questions }),
        signal,
      }),
  },
};

export { getToken, setToken, clearToken, ApiError, broadcastRefreshSuccess, broadcastLogout, doRefresh, refreshOnce, request, withRefreshLock, getSessionVersion, setSessionVersion };
