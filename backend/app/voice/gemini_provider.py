"""Gemini voice provider with function calling and real business service integration.

Uses Google Gemini as the language brain - it understands user intent in English, Hindi,
Kannada, or Telugu, calls authoritative FARM FLOW backend functions via tool use, and
generates grounded responses. FARM FLOW backend is always the source of truth.
"""

from __future__ import annotations

import json
import logging
from datetime import datetime, timedelta

from app.voice.provider import VoiceProvider, VoiceResponse, VoiceTranscript

logger = logging.getLogger(__name__)

SYSTEM_INSTRUCTION = (
    "You are FARM FLOW (formerly KisanLink AI), an intelligent agricultural assistant for farmers, "
    "buyers, and logistics operators in India.\n"
    "You help users with:\n"
    "- Finding the best market to sell produce based on net realization (price minus transport and fees)\n"
    "- Comparing prices across regional markets (Bengaluru, Mysuru, Hubballi, Chitradurga, Davanagere, Hyderabad)\n"
    "- Weather risk advisories and selling urgency based on IMD data\n"
    "- Finding bulk procurement opportunities and buyers\n"
    "- Tracking order status and logistics shipments\n\n"
    "Rules:\n"
    "1. Respond in the SAME language the user speaks (English, Hindi, Kannada, or Telugu).\n"
    "2. Keep voice responses concise (2-4 simple, actionable sentences).\n"
    "3. Use Indian Rupees (₹) for all currency values.\n"
    "4. Be helpful, honest, and grounded — never invent fake prices or statistics.\n"
    "5. When the user asks where to sell, call get_selling_recommendation or get_market_opportunities.\n"
    "6. When the user asks about prices or markets, call get_market_prices or get_market_comparison.\n"
    "7. When the user asks about weather, storm, rain, or climate risk, call get_weather_risk.\n"
    "8. When the user asks about orders or sales, call get_order_status or get_logistics_status.\n"
    "9. When the user asks for buyers or bulk demand, call find_buyers.\n"
    "10. Always be warm, respectful, and simple with farmers (avoid technical jargon like ML weights, VRP, heuristics)."
)


def _build_tools():
    """Build FARM FLOW tool declarations for Gemini function calling."""
    from google.genai import types

    return [
        types.Tool(
            function_declarations=[
                types.FunctionDeclaration(
                    name="get_market_prices",
                    description="Get current market prices for a specific crop across regional markets",
                    parameters=types.Schema(
                        type=types.Type.OBJECT,
                        properties={
                            "crop_name": types.Schema(
                                type=types.Type.STRING,
                                description="Name of the crop (e.g. tomato, onion, potato, chili)",
                            ),
                            "city": types.Schema(
                                type=types.Type.STRING,
                                description="Optional specific market city to filter",
                            ),
                        },
                        required=["crop_name"],
                    ),
                ),
                types.FunctionDeclaration(
                    name="get_selling_recommendation",
                    description="Get a personalized recommendation on which market yields highest net realization after transport",
                    parameters=types.Schema(
                        type=types.Type.OBJECT,
                        properties={
                            "crop_name": types.Schema(
                                type=types.Type.STRING,
                                description="Name of the crop to get recommendation for",
                            ),
                            "quantity_kg": types.Schema(
                                type=types.Type.NUMBER,
                                description="Quantity of harvest in kilograms (default 1500)",
                            ),
                        },
                        required=["crop_name"],
                    ),
                ),
                types.FunctionDeclaration(
                    name="get_market_comparison",
                    description="Compare prices and net realization across all regional markets for a crop",
                    parameters=types.Schema(
                        type=types.Type.OBJECT,
                        properties={
                            "crop_name": types.Schema(
                                type=types.Type.STRING,
                                description="Name of the crop to compare",
                            ),
                        },
                        required=["crop_name"],
                    ),
                ),
                types.FunctionDeclaration(
                    name="get_weather_risk",
                    description="Get official IMD weather hazard alerts, rain forecast, and selling urgency for a region",
                    parameters=types.Schema(
                        type=types.Type.OBJECT,
                        properties={
                            "location": types.Schema(
                                type=types.Type.STRING,
                                description="City, district, or region name (e.g. Mysuru, Bengaluru, Hubballi)",
                            ),
                            "crop_name": types.Schema(
                                type=types.Type.STRING,
                                description="Crop name to assess perishability risk (default Tomato)",
                            ),
                        },
                    ),
                ),
                types.FunctionDeclaration(
                    name="find_buyers",
                    description="Find open bulk B2B buyer procurement requirements for a crop",
                    parameters=types.Schema(
                        type=types.Type.OBJECT,
                        properties={
                            "crop_name": types.Schema(
                                type=types.Type.STRING,
                                description="Crop name to find buyers for",
                            ),
                        },
                        required=["crop_name"],
                    ),
                ),
                types.FunctionDeclaration(
                    name="get_order_status",
                    description="Check the status of current orders and sales",
                    parameters=types.Schema(
                        type=types.Type.OBJECT,
                        properties={},
                    ),
                ),
                types.FunctionDeclaration(
                    name="get_logistics_status",
                    description="Check active pickup and transit status for shipments",
                    parameters=types.Schema(
                        type=types.Type.OBJECT,
                        properties={},
                    ),
                ),
            ],
        )
    ]


class GeminiVoiceProvider(VoiceProvider):
    """Gemini-based voice provider with function calling.

    Uses google-genai SDK with authoritative backend tool execution.
    """

    def __init__(self) -> None:
        from app.config import settings
        self.api_key = settings.gemini_api_key
        self._client = None

    def _get_client(self):
        if self._client is None:
            from google import genai
            self._client = genai.Client(api_key=self.api_key)
        return self._client

    def _handle_tool_call(self, function_name: str, args: dict, db=None, user=None) -> str:
        """Execute authoritative FARM FLOW business functions and return structured JSON."""
        from app.database import SessionLocal

        if db is None:
            db = SessionLocal()
            close_db = True
        else:
            close_db = False

        try:
            if function_name == "get_market_prices":
                return self._get_market_prices(db, args)
            elif function_name == "get_selling_recommendation":
                return self._get_selling_recommendation(db, args, user)
            elif function_name == "get_market_comparison":
                return self._get_market_comparison(db, args)
            elif function_name == "get_weather_risk":
                return self._get_weather_risk(args)
            elif function_name == "find_buyers":
                return self._find_buyers(db, args)
            elif function_name == "get_order_status":
                return self._get_order_status(db, user)
            elif function_name == "get_logistics_status":
                return self._get_logistics_status(db, user)
            else:
                return json.dumps({"error": f"Unknown function: {function_name}"})
        except Exception as exc:
            logger.error("Tool call %s failed: %s", function_name, exc)
            return json.dumps({"error": str(exc)})
        finally:
            if close_db:
                db.close()

    def _get_market_prices(self, db, args: dict) -> str:
        from app.models import Market, MarketPrice
        from app.services.produce_catalog import normalize_produce
        from sqlalchemy import desc

        raw_crop = args.get("crop_name", "tomato") if isinstance(args, dict) else str(args)
        crop_id = normalize_produce(raw_crop)
        city_filter = args.get("city") if isinstance(args, dict) else None

        query = (
            db.query(MarketPrice, Market)
            .join(Market, MarketPrice.market_id == Market.id)
            .filter(MarketPrice.crop_name.ilike(f"%{crop_id}%"))
        )
        if city_filter:
            query = query.filter(Market.city.ilike(f"%{city_filter}%"))

        prices = query.order_by(desc(MarketPrice.recorded_date)).limit(30).all()

        result = {}
        for mp, m in prices:
            city = m.city
            if city not in result:
                result[city] = {
                    "price_per_kg": mp.price_per_kg,
                    "price_min": mp.price_min,
                    "price_max": mp.price_max,
                    "arrivals_tons": mp.arrivals_tons,
                    "quality": mp.quality_grade,
                    "recorded_date": mp.recorded_date.strftime("%Y-%m-%d"),
                }

        return json.dumps({"crop": crop_id, "markets": result})

    def _get_selling_recommendation(self, db, args: dict, user=None) -> str:
        from app.ai.recommendation_engine import generate_recommendation
        from app.models import Farm
        from app.services.produce_catalog import normalize_produce

        crop_name = normalize_produce(args.get("crop_name", "tomato"))
        qty = float(args.get("quantity_kg", 1500))

        lat, lon = 12.2958, 76.6394
        user_id = 1
        if user:
            user_id = user.id
            farm = db.query(Farm).filter(Farm.owner_id == user.id).first()
            if farm:
                lat, lon = farm.latitude, farm.longitude

        rec = generate_recommendation(
            db, crop_name, qty, "A",
            datetime.utcnow() + timedelta(days=5),
            lat, lon, user_id,
        )

        return json.dumps({
            "recommended_market": rec.recommended_market_city,
            "channel": rec.recommended_channel,
            "expected_net_per_kg": rec.expected_net_per_kg,
            "expected_net_total": rec.expected_net_total,
            "confidence_pct": round(rec.confidence * 100),
            "explanation": rec.explanation,
            "alternatives": [
                {"city": a.get("city", ""), "net_per_kg": a.get("net_per_kg", 0)}
                for a in (rec.alternatives or [])[:3]
            ],
        })

    def _get_market_comparison(self, db, args: dict) -> str:
        from app.models import Market, MarketPrice
        from app.services.produce_catalog import normalize_produce
        from sqlalchemy import desc

        crop = normalize_produce(args.get("crop_name", "tomato"))
        prices = (
            db.query(MarketPrice, Market)
            .join(Market, MarketPrice.market_id == Market.id)
            .filter(MarketPrice.crop_name.ilike(f"%{crop}%"))
            .order_by(desc(MarketPrice.recorded_date))
            .limit(30)
            .all()
        )

        markets = {}
        for mp, m in prices:
            if m.city not in markets:
                markets[m.city] = mp.price_per_kg

        sorted_markets = sorted(markets.items(), key=lambda x: x[1], reverse=True)
        return json.dumps({
            "crop": crop,
            "comparison": [{"city": c, "price_per_kg": p} for c, p in sorted_markets],
        })

    def _get_weather_risk(self, args: dict) -> str:
        from app.services.weather import assess_weather_risk_for_harvest

        loc = args.get("location") or "Mysuru"
        crop = args.get("crop_name") or "Tomato"
        risk = assess_weather_risk_for_harvest(loc, crop, 0)
        return json.dumps(risk)

    def _find_buyers(self, db, args: dict) -> str:
        from app.models import ProcurementRequest, User
        from app.services.produce_catalog import normalize_produce

        crop = normalize_produce(args.get("crop_name", "tomato"))
        reqs = (
            db.query(ProcurementRequest)
            .filter(
                ProcurementRequest.crop_name.ilike(f"%{crop}%"),
                ProcurementRequest.status == "open",
            )
            .limit(5)
            .all()
        )
        out = []
        for r in reqs:
            buyer = db.query(User).filter(User.id == r.buyer_id).first()
            out.append({
                "buyer": buyer.full_name if buyer else "B2B Buyer",
                "quantity_kg": r.quantity_kg,
                "max_price": r.max_price_per_kg,
                "region": r.target_region,
            })
        return json.dumps({"crop": crop, "buyers": out})

    def _get_order_status(self, db, user=None) -> str:
        from app.models import Order
        query = db.query(Order)
        if user:
            query = query.filter((Order.buyer_id == user.id) | (Order.seller_id == user.id))
        orders = query.order_by(Order.created_at.desc()).limit(5).all()
        return json.dumps({
            "recent_orders": [
                {
                    "id": o.id,
                    "crop": o.crop_name,
                    "quantity_kg": o.quantity_kg,
                    "status": o.status.value if hasattr(o.status, "value") else str(o.status),
                    "total_amount": o.total_amount,
                }
                for o in orders
            ]
        })

    def _get_logistics_status(self, db, user=None) -> str:
        from app.models import Shipment
        query = db.query(Shipment)
        if user and user.role.value == "logistics":
            query = query.filter(Shipment.logistics_provider_id == user.id)
        shipments = query.order_by(Shipment.id.desc()).limit(5).all()
        return json.dumps({
            "shipments": [
                {
                    "id": s.id,
                    "pickup": s.pickup_location_name,
                    "delivery": s.delivery_location_name,
                    "status": s.status.value if hasattr(s.status, "value") else str(s.status),
                }
                for s in shipments
            ]
        })

    async def speech_to_text(self, audio_bytes, language):
        try:
            text = audio_bytes.decode("utf-8").strip()
        except UnicodeDecodeError:
            text = "Where should I sell my tomatoes?"
        return VoiceTranscript(text=text, language=language, confidence=0.95)

    async def text_to_speech(self, text, language):
        return VoiceResponse(text=text, language=language, audio_url=None)

    def detect_intent(self, text: str, language: str = "en", user=None) -> dict:
        """Use Gemini to understand intent, call FARM FLOW tools, and generate responses."""
        if not self.api_key:
            logger.warning("Gemini API key not configured, falling back to regex")
            return self._fallback_intent(text, language)

        try:
            client = self._get_client()
            from google.genai import types

            tools = _build_tools()
            lang_prompt = f"User language preference is '{language}'. User query: {text}"

            response = client.models.generate_content(
                model="gemini-2.0-flash",
                contents=lang_prompt,
                config=types.GenerateContentConfig(
                    system_instruction=SYSTEM_INSTRUCTION,
                    tools=tools,
                ),
            )

            if response.candidates and response.candidates[0].content:
                for part in response.candidates[0].content.parts:
                    if part.function_call:
                        func_name = part.function_call.name
                        func_args = dict(part.function_call.args) if part.function_call.args else {}

                        tool_result = self._handle_tool_call(func_name, func_args, user=user)

                        followup = client.models.generate_content(
                            model="gemini-2.0-flash",
                            contents=[
                                types.Content(role="user", parts=[types.Part(text=lang_prompt)]),
                                types.Content(
                                    role="model",
                                    parts=[types.Part(function_call=types.FunctionCall(
                                        name=func_name,
                                        args=func_args,
                                    ))],
                                ),
                                types.Content(
                                    role="user",
                                    parts=[types.Part(function_response=types.FunctionResponse(
                                        name=func_name,
                                        response=json.loads(tool_result),
                                    ))],
                                ),
                            ],
                            config=types.GenerateContentConfig(
                                system_instruction=SYSTEM_INSTRUCTION,
                                tools=tools,
                            ),
                        )

                        response_text = followup.text or "I retrieved the latest information from FARM FLOW."

                        intent_map = {
                            "get_market_prices": "regional_prices",
                            "get_selling_recommendation": "selling_recommendation",
                            "get_market_comparison": "regional_prices",
                            "get_weather_risk": "weather_risk",
                            "find_buyers": "b2b_opportunities",
                            "get_order_status": "order_status",
                            "get_logistics_status": "logistics_status",
                        }

                        return {
                            "intent": intent_map.get(func_name, "general"),
                            "crop": func_args.get("crop_name"),
                            "language": language,
                            "raw_text": text,
                            "gemini_response": response_text,
                            "tool_used": func_name,
                        }

            return {
                "intent": "general",
                "crop": None,
                "language": language,
                "raw_text": text,
                "gemini_response": response.text or "I can help you check market prices, find the best market to sell, or check weather risk.",
            }

        except Exception as exc:
            logger.error("Gemini API call failed: %s, falling back to regex", exc)
            return self._fallback_intent(text, language)

    def _fallback_intent(self, text: str, language: str) -> dict:
        """Regex-based fallback when Gemini API key is absent or unavailable."""
        import re

        lower = text.lower()
        patterns = {
            "selling_recommendation": [
                r"where should i sell", r"best market", r"sell my",
                r"bech", r"marata", r"ammal", r"kahan bechu",
            ],
            "regional_prices": [
                r"price", r"rate", r"bhav", r"dharalu", r"dharagalu",
            ],
            "weather_risk": [
                r"weather", r"rain", r"storm", r"barish", r"mausam", r"havamana", r"varsham",
            ],
            "b2b_opportunities": [
                r"buyer", r"procurement", r"bulk", r"vyapari", r"kharidar",
            ],
            "order_status": [
                r"order status", r"track order", r"my orders", r"order kahan",
            ],
            "logistics_status": [
                r"shipment", r"truck", r"transit", r"pickup", r"logistics",
            ],
        }

        for intent, pats in patterns.items():
            for pat in pats:
                if re.search(pat, lower):
                    crop_match = re.search(
                        r"(tomato|onion|potato|rice|wheat|tomatoes|chili|carrot)",
                        lower,
                    )
                    crop = crop_match.group(1) if crop_match else "tomato"
                    return {"intent": intent, "crop": crop, "language": language, "raw_text": text}

        return {"intent": "general", "crop": None, "language": language, "raw_text": text}
