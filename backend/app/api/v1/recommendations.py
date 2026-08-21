from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.ai.selling_strategy import generate_selling_strategy
from app.database import get_db
from app.deps import get_current_user
from app.models import User
from app.schemas import SellingStrategyRequest, SellingStrategyResponse

router = APIRouter(prefix="/v1/recommendations", tags=["recommendations-v1"])


@router.post("/selling-strategy", response_model=SellingStrategyResponse)
def selling_strategy(
    payload: SellingStrategyRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    harvest = payload.expected_harvest_date
    if harvest.tzinfo is not None:
        harvest = harvest.astimezone(timezone.utc).replace(tzinfo=None)
    try:
        strategy = generate_selling_strategy(
            db,
            payload.crop_name,
            payload.quantity_kg,
            payload.quality_grade,
            harvest,
            payload.latitude,
            payload.longitude,
            current_user.id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    return strategy
