from datetime import datetime, timedelta
from typing import Any

from fastapi import APIRouter, Depends
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.ai.recommendation_engine import generate_recommendation
from app.database import get_db
from app.deps import get_current_user
from app.models import Farm, Market, MarketPrice, Order, ProduceListing, ProcurementRequest, User, UserRole
from app.schemas import RecommendationOut, VoiceRequest, VoiceResponseOut
from app.services.produce_catalog import normalize_produce
from app.services.weather import get_weather_hazard
from app.voice import get_voice_provider

router = APIRouter(prefix="/voice", tags=["voice"])


@router.post("/interact", response_model=VoiceResponseOut)
async def voice_interact(
    payload: VoiceRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    provider = get_voice_provider()
    try:
        intent_data = provider.detect_intent(payload.text, payload.language, user=current_user)
    except TypeError:
        intent_data = provider.detect_intent(payload.text, payload.language)

    intent = intent_data.get("intent") or "general"
    lang = payload.language if payload.language in ("en", "hi", "kn", "te") else "en"

    # Determine default crop if not parsed
    raw_crop = intent_data.get("crop")
    if not raw_crop:
        # Check if farmer has an active produce listing
        first_listing = db.query(ProduceListing).join(Farm).filter(Farm.owner_id == current_user.id).first()
        raw_crop = first_listing.crop_name if first_listing else "Tomato"

    crop = normalize_produce(raw_crop)

    recommendation = None
    prices_data: list[dict] | None = None
    weather_data: dict | None = None
    orders_data: list[dict] | None = None
    buyers_data: list[dict] | None = None
    response_text = ""

    # 1. SELLING RECOMMENDATION
    if intent == "selling_recommendation":
        farm = db.query(Farm).filter(Farm.owner_id == current_user.id).first()
        lat = farm.latitude if farm else 12.2958
        lon = farm.longitude if farm else 76.6394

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

        city = rec.recommended_market_city
        net_kg = f"{rec.expected_net_per_kg:.2f}"
        net_tot = f"{rec.expected_net_total:,.0f}"

        if lang == "hi":
            response_text = f"परिवहन लागत और वर्तमान कीमतों के अनुसार, {city} में बेचना सबसे फायदेमंद रहेगा। यहाँ आपको ₹{net_kg}/kg की शुद्ध आय (कुल लगभग ₹{net_tot}) मिलेगी।"
        elif lang == "kn":
            response_text = f"ಪ್ರಸ್ತುತ ಬೆಲೆ ಮತ್ತು ಸಾರಿಗೆ ವೆಚ್ಚದ ಆಧಾರದ ಮೇಲೆ, {city} ಮಾರುಕಟ್ಟೆ ಅತ್ಯುತ್ತಮವಾಗಿದೆ. ನಿವ್ವಳ ಆದಾಯ ₹{net_kg}/kg (ಒಟ್ಟು ಸುಮಾರು ₹{net_tot}) ಸಿಗಲಿದೆ."
        elif lang == "te":
            response_text = f"రవాణా ఖర్చులు మరియు ధరల ప్రకారం, {city} లో అమ్మడం ఉత్తమం. ఇక్కడ మీకు నికరంగా ₹{net_kg}/కేజీ (మొత్తం సుమారు ₹{net_tot}) లభిస్తుంది."
        else:
            response_text = f"Based on prices and transport costs, selling your {crop} in {city} gives the highest net realization of ₹{net_kg}/kg (estimated ₹{net_tot} total)."

    # 2. REGIONAL MARKET PRICES
    elif intent == "regional_prices":
        raw_prices = (
            db.query(MarketPrice, Market)
            .join(Market, MarketPrice.market_id == Market.id)
            .filter(MarketPrice.crop_name.ilike(f"%{crop}%"))
            .order_by(desc(MarketPrice.recorded_date))
            .limit(30)
            .all()
        )

        city_map: dict[str, dict] = {}
        for mp, m in raw_prices:
            if m.city not in city_map:
                city_map[m.city] = {
                    "city": m.city,
                    "market_name": m.name,
                    "price_per_kg": round(mp.price_per_kg, 2),
                    "price_min": round(mp.price_min, 2),
                    "price_max": round(mp.price_max, 2),
                    "arrivals_tons": mp.arrivals_tons,
                    "grade": mp.quality_grade,
                    "date": mp.recorded_date.strftime("%Y-%m-%d"),
                }

        sorted_prices = sorted(city_map.values(), key=lambda x: x["price_per_kg"], reverse=True)
        prices_data = sorted_prices

        if sorted_prices:
            top_market = sorted_prices[0]
            price_summary = ", ".join([f"{p['city']} ₹{p['price_per_kg']:.2f}/kg" for p in sorted_prices[:4]])

            if lang == "hi":
                response_text = f"आज {crop} के प्रमुख मंडियों के भाव: {price_summary}। सबसे अधिक भाव {top_market['city']} में ₹{top_market['price_per_kg']:.2f}/kg है।"
            elif lang == "kn":
                response_text = f"ಇಂದಿನ {crop} ಮಾರುಕಟ್ಟೆ ದರಗಳು: {price_summary}. ಅತ್ಯಧಿಕ ಬೆಲೆ {top_market['city']} ನಲ್ಲಿ ₹{top_market['price_per_kg']:.2f}/kg ಆಗಿದೆ."
            elif lang == "te":
                response_text = f"ఈరోజు {crop} మార్కెట్ ధరలు: {price_summary}. అత్యధిక ధర {top_market['city']} లో ₹{top_market['price_per_kg']:.2f}/కేజీ ఉంది."
            else:
                response_text = f"Today's {crop} prices across mandis: {price_summary}. The highest price is in {top_market['city']} at ₹{top_market['price_per_kg']:.2f}/kg."
        else:
            response_text = f"No current price records found for {crop}."

    # 3. WEATHER RISK & ADVISORIES
    elif intent == "weather_risk":
        farm = db.query(Farm).filter(Farm.owner_id == current_user.id).first()
        loc = farm.location_name if farm else "Mysuru"
        hazard = get_weather_hazard(loc)
        weather_data = hazard.to_dict()

        if lang == "hi":
            response_text = f"मौसम सलाह ({hazard.location}): {hazard.hazard} ({hazard.severity} जोखिम, {hazard.time_window})। {hazard.advisory}"
        elif lang == "kn":
            response_text = f"ಹವಾಮಾನ ಸಲಹೆ ({hazard.location}): {hazard.hazard} ({hazard.severity} ಅಪಾಯ, {hazard.time_window}). {hazard.advisory}"
        elif lang == "te":
            response_text = f"వాతావరణ సమాచారం ({hazard.location}): {hazard.hazard} ({hazard.severity} ప్రమాదం, {hazard.time_window}). {hazard.advisory}"
        else:
            response_text = f"IMD weather advisory for {hazard.location}: {hazard.hazard} ({hazard.severity} risk, {hazard.time_window}). {hazard.advisory}"

    # 4. B2B BUYER OPPORTUNITIES
    elif intent == "b2b_opportunities":
        open_reqs = (
            db.query(ProcurementRequest)
            .filter(ProcurementRequest.crop_name.ilike(f"%{crop}%"), ProcurementRequest.status == "open")
            .limit(5)
            .all()
        )
        buyers_data = [
            {
                "id": r.id,
                "crop_name": r.crop_name,
                "quantity_kg": r.quantity_kg,
                "max_price": r.max_price_per_kg,
                "region": r.target_region,
                "quality_grade": r.quality_grade,
                "deadline": r.delivery_deadline.strftime("%Y-%m-%d"),
            }
            for r in open_reqs
        ]

        if open_reqs:
            top_b = open_reqs[0]
            if lang == "hi":
                response_text = f"{crop} के लिए {len(open_reqs)} थोक खरीदार उपलब्ध हैं। {top_b.target_region} में {top_b.quantity_kg}kg की मांग है (अधिकतम बजट ₹{top_b.max_price_per_kg}/kg)।"
            elif lang == "kn":
                response_text = f"{crop} ಗಾಗಿ {len(open_reqs)} ಒಟ್ಟು ಖರೀದಿದಾರರು ಲಭ್ಯವಿದ್ದಾರೆ. {top_b.target_region} ನಲ್ಲಿ {top_b.quantity_kg}kg ಬೇಡಿಕೆ ಇದೆ (ದರ ₹{top_b.max_price_per_kg}/kg)."
            elif lang == "te":
                response_text = f"{crop} కోసం {len(open_reqs)} హోల్‌సేల్ కొనుగోలుదారులు ఉన్నారు. {top_b.target_region} లో {top_b.quantity_kg}kg డిమాండ్ ఉంది (ధర ₹{top_b.max_price_per_kg}/కేజీ)."
            else:
                response_text = f"Found {len(open_reqs)} open B2B requirement(s) for {crop}. Top demand in {top_b.target_region} for {top_b.quantity_kg:,.0f}kg offering up to ₹{top_b.max_price_per_kg}/kg."
        else:
            response_text = f"No open bulk requirements found for {crop} right now."

    # 5. ORDER STATUS
    elif intent == "order_status":
        user_orders = (
            db.query(Order)
            .filter((Order.seller_id == current_user.id) | (Order.buyer_id == current_user.id))
            .order_by(Order.created_at.desc())
            .limit(5)
            .all()
        )
        orders_data = [
            {
                "id": o.id,
                "crop": o.crop_name,
                "quantity_kg": o.quantity_kg,
                "status": o.status.value if hasattr(o.status, "value") else str(o.status),
                "total_amount": o.total_amount,
                "created_at": o.created_at.strftime("%Y-%m-%d"),
            }
            for o in user_orders
        ]

        if user_orders:
            latest = user_orders[0]
            st = latest.status.value if hasattr(latest.status, "value") else str(latest.status)
            if lang == "hi":
                response_text = f"आपके कुल {len(user_orders)} ऑर्डर हैं। नवीनतम ऑर्डर #{latest.id} ({latest.quantity_kg}kg {latest.crop_name}) वर्तमान में '{st}' स्थिति में है।"
            elif lang == "kn":
                response_text = f"ನಿಮ್ಮಲ್ಲಿ {len(user_orders)} ಆರ್ಡರ್‌ಗಳಿವೆ. ಇತ್ತೀಚಿನ ಆರ್ಡರ್ #{latest.id} ({latest.quantity_kg}kg {latest.crop_name}) ಸ್ಥಿತಿ '{st}' ಆಗಿದೆ."
            elif lang == "te":
                response_text = f"మీకు మొత్తం {len(user_orders)} ఆర్డర్లు ఉన్నాయి. తాజా ఆర్డర్ #{latest.id} ({latest.quantity_kg}kg {latest.crop_name}) ప్రస్తుత స్థితి '{st}'."
            else:
                response_text = f"You have {len(user_orders)} order(s). Latest order #{latest.id} for {latest.quantity_kg}kg {latest.crop_name} is currently '{st}'."
        else:
            response_text = "You have no active orders placed yet."

    # GENERAL CONVERSATION
    else:
        # If Gemini generated a grounded response, use it
        gemini_response = intent_data.get("gemini_response")
        if gemini_response:
            response_text = gemini_response
        else:
            if lang == "hi":
                response_text = "नमस्ते! मैं FARM FLOW हूँ। मुझसे पूछें कि अपनी फ़सल कहाँ बेचनी है, प्रमुख मंडियों के ताज़ा भाव क्या हैं, या मौसम का क्या जोखिम है।"
            elif lang == "kn":
                response_text = "ನಮಸ್ಕಾರ! ನಾನು FARM FLOW. ಬೆಳೆ ಎಲ್ಲಿ ಮಾರಾಟ ಮಾಡಬೇಕು, ಇಂದಿನ ಮಾರುಕಟ್ಟೆ ದರಗಳು ಅಥವಾ ಹವಾಮಾನ ಎಚ್ಚರಿಕೆಯ ಬಗ್ಗೆ ಕೇಳಿ."
            elif lang == "te":
                response_text = "నమస్కారం! నేను FARM FLOW. మీ పంటను ఎక్కడ అమ్మాలో, మార్కెట్ ధరలు లేదా వాతావరణ సమాచారం గురించి నన్ను అడగండి."
            else:
                response_text = "Hello! I am FARM FLOW. Ask me where to sell your harvest, check live mandi prices across cities, or get weather risk advisories."

    return VoiceResponseOut(
        transcript=payload.text,
        intent=intent,
        response_text=response_text,
        language=lang,
        recommendation=recommendation,
        prices_data=prices_data,
        weather_data=weather_data,
        orders_data=orders_data,
        buyers_data=buyers_data,
    )
