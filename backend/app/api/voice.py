from datetime import datetime, timedelta

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.ai.recommendation_engine import generate_recommendation
from app.database import get_db
from app.deps import get_current_user
from app.models import Farm, User, UserRole
from app.schemas import RecommendationOut, VoiceRequest, VoiceResponseOut
from app.voice import get_voice_provider

router = APIRouter(prefix="/voice", tags=["voice"])

RESPONSES = {
    "en": {
        "selling_recommendation": "Based on current prices and transport costs, {city} is expected to provide the highest net realization of ₹{net}/kg.",
        "regional_prices": "Regional prices for {crop} are available on the dashboard. Check Bengaluru, Mysuru, Hubballi, and Hyderabad markets.",
        "order_status": "You can track your orders in the Orders section of your dashboard.",
        "general": "Hello! I am KISANLINK AI. Ask me where to sell your produce, check prices, or track orders.",
    },
    "hi": {
        "selling_recommendation": "वर्तमान कीमतों और परिवहन लागत के आधार पर, {city} में ₹{net}/kg की सर्वोच्च शुद्ध net realization expected hai.",
        "regional_prices": "{crop} ke kshetriya bhav dashboard par uplabdh hain.",
        "order_status": "Apne orders dashboard ke Orders section mein track kar sakte hain.",
        "general": "Namaste! Main KISANLINK AI hoon. Mujhse poochhein kahan bechna hai.",
    },
    "kn": {
        "selling_recommendation": "ಪ್ರಸ್ತುತ ಬೆಲೆ ಮತ್ತು ಸಾರಿಗೆ ವೆಚ್ಚದ ಆಧಾರದ ಮೇಲೆ, {city} ₹{net}/kg ಅತ್ಯುತ್ತಮ net realization ನೀಡಲಿದೆ.",
        "regional_prices": "{crop} ಪ್ರಾದೇಶಿಕ ಬೆಲೆಗಳು ಡ್ಯಾಶ್‌ಬೋರ್ಡ್‌ನಲ್ಲಿ ಲಭ್ಯವಿದೆ.",
        "order_status": "ನಿಮ್ಮ ಆರ್ಡರ್‌ಗಳನ್ನು ಡ್ಯಾಶ್‌ಬೋರ್ಡ್‌ನಲ್ಲಿ ಟ್ರ್ಯಾಕ್ ಮಾಡಿ.",
        "general": "ನಮಸ್ಕಾರ! ನಾನು KISANLINK AI. ಎಲ್ಲಿ ಮಾರಬೇಕು ಎಂದು ಕೇಳಿ.",
    },
}


@router.post("/interact", response_model=VoiceResponseOut)
async def voice_interact(
    payload: VoiceRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    provider = get_voice_provider()
    intent_data = provider.detect_intent(payload.text, payload.language)
    intent = intent_data["intent"]
    lang = payload.language if payload.language in RESPONSES else "en"
    templates = RESPONSES[lang]

    recommendation = None

    # Use Gemini's natural response if available, otherwise use templates
    gemini_response = intent_data.get("gemini_response")
    if gemini_response:
        response_text = gemini_response
    else:
        response_text = templates.get(intent, templates["general"])

    if intent == "selling_recommendation" and current_user.role == UserRole.FARMER:
        farm = db.query(Farm).filter(Farm.owner_id == current_user.id).first()
        lat = farm.latitude if farm else 12.2958
        lon = farm.longitude if farm else 76.6394
        crop = intent_data.get("crop") or "tomato"
        if crop.endswith("es"):
            crop = crop[:-2]
        elif crop.endswith("s"):
            crop = crop[:-1]

        rec = generate_recommendation(
            db, crop, 1500, "A",
            datetime.utcnow() + timedelta(days=5),
            lat, lon, current_user.id,
        )
        recommendation = RecommendationOut(
            recommended_market=rec.recommended_market,
            recommended_market_city=rec.recommended_market_city,
            recommended_channel=rec.recommended_channel,
            recommended_buyer=rec.recommended_buyer,
            selling_window_start=rec.selling_window_start,
            selling_window_end=rec.selling_window_end,
            expected_net_per_kg=rec.expected_net_per_kg,
            expected_net_total=rec.expected_net_total,
            confidence=rec.confidence,
            explanation=rec.explanation,
            alternatives=rec.alternatives,
            demand_forecast=rec.demand_forecast,
            price_forecast=rec.price_forecast,
            net_realization_comparison=rec.net_realization_comparison,
        )
        # Only use template if Gemini didn't produce a response
        if not gemini_response:
            response_text = templates["selling_recommendation"].format(
                city=rec.recommended_market_city,
                net=f"{rec.expected_net_per_kg:.2f}",
            )
    elif intent == "regional_prices":
        crop = intent_data.get("crop") or "tomato"
        if not gemini_response:
            response_text = templates["regional_prices"].format(crop=crop.title())

    return VoiceResponseOut(
        transcript=payload.text,
        intent=intent,
        response_text=response_text,
        language=lang,
        recommendation=recommendation,
    )
