"""Phase 3.1 Financial Context endpoint.

Authenticated GET /financial/context returning the user's FinancialContext.
Identity comes exclusively from the authenticated user. No caller-controlled
user_id / employee_id / employer_id selectors are accepted.
"""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import local_today
from app.database import get_db
from app.models import FinancialSettings, User
from app.schemas.ai_decision import WithdrawalDecisionResponse
from app.schemas.financial_context import (
    FinancialContext,
    FinancialSettingsRead,
    FinancialSettingsUpdate,
    PurchaseAnalysis,
    PurchaseAnalysisRequest,
    WithdrawalAnalysis,
    WithdrawalAnalysisRequest,
)
from app.schemas.types import CalculationDate
from app.services.financial_context_service import (
    analyze_purchase_for_user,
    analyze_withdrawal,
    build_financial_context,
)
from app.services.money_overview import month_key
from app.services.ai_decision import (
    DecisionAIProvider,
    get_decision_provider,
    make_withdrawal_decision,
)
from app.core.rate_limit import enforce_total_ceiling
from app.api.v1.auth import get_current_user

router = APIRouter(prefix="/financial", tags=["financial"])


async def _require_ai_request(current_user: User = Depends(get_current_user)) -> User:
    """Enforce total AI request ceiling (Tier 2)."""
    await enforce_total_ceiling(str(current_user.id))
    return current_user


@router.get("/context", response_model=FinancialContext)
async def get_financial_context(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    calculation_date: Optional[CalculationDate] = None,
) -> FinancialContext:
    """Return the authenticated user's authoritative FinancialContext.

    All EWA values are delegated to the Phase 2 EWA engine.
    """
    if current_user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
        )
    return await build_financial_context(db, current_user, calculation_date)


@router.post("/withdrawal-analysis", response_model=WithdrawalAnalysis)
async def post_withdrawal_analysis(
    data: WithdrawalAnalysisRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    calculation_date: Optional[CalculationDate] = None,
) -> WithdrawalAnalysis:
    """Deterministic, read-only analysis of a hypothetical withdrawal.

    Identity comes exclusively from the authenticated user. The request body
    accepts only a strict positive integer ``amount_minor``; no caller-controlled
    user/employee/employer selectors are accepted. No financial state is mutated
    (no WageAccessRequest is created). Actual withdrawal creation remains the
    responsibility of POST /ewa/request.
    """
    if current_user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
        )
    return await analyze_withdrawal(
        db, current_user, data.amount_minor, calculation_date
    )


@router.post("/purchase-analysis", response_model=PurchaseAnalysis)
async def post_purchase_analysis(
    data: PurchaseAnalysisRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PurchaseAnalysis:
    """What a hypothetical purchase would do to this month's money. Read-only."""
    return await analyze_purchase_for_user(
        db, current_user, data.amount_minor, data.category
    )


@router.post("/withdrawal-decision", response_model=WithdrawalDecisionResponse)
async def withdrawal_decision(
    data: WithdrawalAnalysisRequest,
    current_user: User = Depends(_require_ai_request),
    db: AsyncSession = Depends(get_db),
    provider: DecisionAIProvider = Depends(get_decision_provider),
    calculation_date: Optional[CalculationDate] = None,
) -> WithdrawalDecisionResponse:
    """Phase 3.3 Structured AI Decision endpoint (read-only).

    The deterministic Phase 3.1 + 3.2 pipeline computes every authoritative
    fact. The AI provider only explains those facts and is never trusted to
    compute or override financial state. On any provider problem a
    deterministic, server-owned fallback is returned so the financial
    analysis stays available. No WageAccessRequest is created here.
    """
    if current_user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
        )
    return await make_withdrawal_decision(
        db,
        current_user,
        data.amount_minor,
        calculation_date,
        provider,
    )


def _settings_response(row: Optional[FinancialSettings]) -> FinancialSettingsRead:
    month = month_key(local_today())
    current = row is not None and row.carried_over_month == month
    return FinancialSettingsRead(
        reserve_minor=row.reserve_minor if row else None,
        reserve_auto=bool(row and row.reserve_auto),
        carried_over_minor=row.carried_over_minor if current else None,
        month=month,
    )


@router.get("/settings", response_model=FinancialSettingsRead)
async def get_financial_settings(
    current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
) -> FinancialSettingsRead:
    return _settings_response(await db.get(FinancialSettings, current_user.id))


@router.put("/settings", response_model=FinancialSettingsRead)
async def update_financial_settings(
    data: FinancialSettingsUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> FinancialSettingsRead:
    user_id = current_user.id
    row = await db.get(FinancialSettings, user_id)
    if row is None:
        try:
            async with db.begin_nested():
                db.add(FinancialSettings(user_id=user_id))
        except IntegrityError:
            pass  # A parallel request created it first.
        row = await db.get(FinancialSettings, user_id)
    changes = data.model_dump(exclude_unset=True)
    if "reserve_minor" in changes:  # a typed reserve replaces the automatic one
        changes.setdefault("reserve_auto", False)
    if "carried_over_minor" in changes:
        changes["carried_over_month"] = month_key(local_today())
    for key, value in changes.items():
        setattr(row, key, value)
    await db.commit()
    await db.refresh(row)
    return _settings_response(row)
