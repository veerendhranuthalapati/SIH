import logging

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.auth import create_access_token, get_password_hash, verify_password
from app.database import get_db
from app.deps import get_current_user, require_roles
from app.services.lbro import client_ip, service, user_context
from app.models import Farm, ProduceListing, User, UserRole
from app.schemas import FarmCreate, FarmOut, ListingCreate, ListingOut, Token, UserCreate, UserOut

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=UserOut)
def register(payload: UserCreate, db: Session = Depends(get_db)):
    if db.query(User).filter(User.email == payload.email).first():
        raise HTTPException(status_code=400, detail="Email already registered")
    
    # Format full name or company name if buyer
    display_name = payload.full_name
    if payload.role == UserRole.B2B_BUYER and payload.company_name:
        display_name = f"{payload.company_name} ({payload.full_name})" if payload.full_name else payload.company_name

    user = User(
        email=payload.email,
        hashed_password=get_password_hash(payload.password),
        full_name=display_name,
        phone=payload.phone,
        role=payload.role,
        preferred_language=payload.preferred_language,
        is_verified=payload.role == UserRole.CONSUMER,
    )

    if payload.role == UserRole.LOGISTICS:
        user.vehicle_type = payload.vehicle_type or "Medium Truck"
        user.vehicle_capacity_kg = payload.vehicle_capacity_kg or 3000.0
        user.service_region = payload.service_area or "Karnataka Region"
        user.rating = 4.8

    db.add(user)
    db.flush()

    if payload.role == UserRole.FARMER:
        farm_name = payload.farm_name or f"{payload.full_name}'s Farm"
        loc_name = payload.farm_location or "Mysuru Rural"
        farm = Farm(
            owner_id=user.id,
            name=farm_name,
            location_name=loc_name,
            district=payload.district or "Mysuru",
            state=payload.state or "Karnataka",
            latitude=12.2958,
            longitude=76.6394,
            acreage=payload.acreage if payload.acreage is not None and payload.acreage > 0 else 5.0,
            description=f"Primary produce: {payload.primary_produce}" if payload.primary_produce else None,
        )
        db.add(farm)

    db.commit()
    db.refresh(user)
    logger.info("Registered user %s as %s", user.email, user.role)
    return user


@router.post("/login", response_model=Token)
def login(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db), request: Request = None):
    user = db.query(User).filter(User.email == form_data.username).first()
    if not user or not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")
    service.record_security_event(
        "AUTH_LOGIN_SUCCESS", "info", f"User {user.email} logged in",
        **user_context(user), source_ip=client_ip(request) if request else None, request_path=request.url.path if request else None,
    )
    token = create_access_token({"sub": user.email, "role": user.role.value})
    return Token(access_token=token)


@router.get("/me", response_model=UserOut)
def me(current_user: User = Depends(get_current_user)):
    return current_user


class LanguagePreference(BaseModel):
    preferred_language: str


@router.patch("/me/lang", response_model=UserOut)
def update_language(
    payload: LanguagePreference,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    current_user.preferred_language = payload.preferred_language
    db.commit()
    db.refresh(current_user)
    logger.info("Updated language for %s to %s", current_user.email, payload.preferred_language)
    return current_user
