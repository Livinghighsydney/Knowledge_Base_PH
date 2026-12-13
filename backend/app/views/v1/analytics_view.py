"""Analytics endpoints — view recording and dashboard summary."""
from fastapi import APIRouter, Depends, status

from app.controllers import analytics_controller
from app.dependencies.auth import get_current_user, require_admin
from app.models.user import User
from app.schemas.analytics import AnalyticsSummary, RecordViewIn

router = APIRouter(tags=["analytics"])


@router.post("/view", status_code=status.HTTP_204_NO_CONTENT)
async def record_view(
    payload: RecordViewIn,
    user: User = Depends(get_current_user),
) -> None:
    """Record a page view. Fire-and-forget from the client on page open."""
    await analytics_controller.record_view(user, payload)


@router.get("/summary", response_model=AnalyticsSummary)
async def get_summary(
    range: int = 7,
    _: User = Depends(require_admin),
) -> AnalyticsSummary:
    """Full analytics summary for the given day range (1, 7, or 30)."""
    r = max(1, min(range, 30))
    return await analytics_controller.get_summary(r)
