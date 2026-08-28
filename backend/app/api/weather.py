"""Weather API endpoints for farmer advisory, logistics risk, and marketplace intelligence."""

from fastapi import APIRouter, Depends, Query

from app.deps import get_current_user
from app.models import User
from app.services.weather import (
    WeatherHazard,
    assess_weather_risk_for_harvest,
    get_weather_hazard,
    list_regional_hazards,
)

router = APIRouter(prefix="/weather", tags=["weather"])


@router.get("/hazards", response_model=list[dict])
def get_hazards(region: str | None = Query(None)):
    if region:
        return [get_weather_hazard(region).to_dict()]
    return [h.to_dict() for h in list_regional_hazards()]


@router.get("/risk")
def get_risk(
    location: str = Query("Mysuru"),
    crop: str = Query("Tomato"),
    harvest_days: int = Query(0, ge=0),
    current_user: User = Depends(get_current_user),
):
    return assess_weather_risk_for_harvest(location, crop, harvest_days)
