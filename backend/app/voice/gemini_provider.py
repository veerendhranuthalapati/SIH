"""Gemini voice provider with function calling.

Uses Google Gemini as the language brain - it understands user intent,
calls KISANLINK backend functions via tool use, and generates responses.
Gemini handles STT/TTS on the client side via Web Speech API.
"""

import json
import logging
from datetime import datetime, timedelta

from app.voice.provider import VoiceProvider, VoiceResponse, VoiceTranscript

logger = logging.getLogger(__name__)

SYSTEM_INSTRUCTION = (
    "You are KISANLINK AI, an intelligent agricultural assistant for farmers in Karnataka, India.\n"
    "You help farmers with comparing prices across 6 markets (Bengaluru, Mysuru, Hubballi, "
    "Chitradurga, Davanagere, Hyderabad), recommending the best market to sell produce, "
    "explaining selling strategies with net realization calculations, answering questions "
    "about crops (Tomato, Onion, Potato), and explaining market trends, demand, and logistics.\n"
    "Rules:\n"
    "- Respond in the SAME language the user speaks (English, Hindi, Kannada, or Telugu)\n"
    "- Keep responses concise (2-4 sentences for voice)\n"
    "- Use Indian Rupees for all prices\n"
    "- Be helpful but honest - say 'I do not have enough data' when uncertain\n"
    "- Never make up prices or data\n"
    "- When the user asks to sell, use the selling_recommendation tool\n"
    "- When asking about prices, use the get_market_prices tool\n"
    "- Always be warm and respectful to farmers"
)


def _build_tools():
    """Build KISANLINK tool declarations for Gemini."""
    from google.genai import types

    return [
        types.Tool(
            function_declarations=[
                types.FunctionDeclaration(
                    name="get_market_prices",
                    description="Get current market prices for a specific crop across markets",
                    parameters=types.Schema(
                        type=types.Type.OBJECT,
                        properties={
                            "crop_name": types.Schema(
                                type=types.Type.STRING,
                                description="Name of the crop (tomato, onion, potato)",
                            ),
                        },
                        required=["crop_name"],
                    ),
                ),
                types.FunctionDeclaration(
                    name="get_selling_recommendation",
                    description="Get a personalized recommendation on which market to sell produce, including net realization after logistics",
                    parameters=types.Schema(
                        type=types.Type.OBJECT,
                        properties={
                            "crop_name": types.Schema(
                                type=types.Type.STRING,
                                description="Name of the crop to get recommendation for",
                            ),
                        },
                        required=["crop_name"],
                    ),
                ),
                types.FunctionDeclaration(
                    name="get_market_comparison",
                    description="Compare prices and net realization across all markets for a crop",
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
                    name="get_order_status",
                    description="Check the status of a farmer's orders",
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

    Uses the google-genai SDK v2.x with tool_use support.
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

    def _handle_tool_call(self, function_name, args, db=None):
        """Execute a KISANLINK function and return JSON result."""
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
                return self._get_selling_recommendation(db, args)
            elif function_name == "get_market_comparison":
                return self._get_market_comparison(db, args)
            elif function_name == "get_order_status":
                return self._get_order_status(db)
            else:
                return json.dumps({"error": f"Unknown function: {function_name}"})
        except Exception as exc:
            logger.error("Tool call %s failed: %s", function_name, exc)
            return json.dumps({"error": str(exc)})
        finally:
            if close_db:
                db.close()

    def _get_market_prices(self, db, args):
        from app.models import MarketPrice, Market
        from sqlalchemy import desc

        crop_name = args.get("crop_name", "tomato") if isinstance(args, dict) else str(args)
        prices = (
            db.query(MarketPrice, Market)
            .join(Market, MarketPrice.market_id == Market.id)
            .filter(MarketPrice.crop_name == crop_name.lower())
            .order_by(desc(MarketPrice.recorded_date))
            .limit(30)
            .all()
        )

        result = {}
        for mp, m in prices:
            city = m.city
            if city not in result or mp.recorded_date > datetime.fromisoformat(result[city]["recorded_date"]):
                result[city] = {
                    "latest_price_per_kg": mp.price_per_kg,
                    "price_min": mp.price_min,
                    "price_max": mp.price_max,
                    "arrivals_tons": mp.arrivals_tons,
                    "recorded_date": mp.recorded_date.isoformat(),
                    "quality": mp.quality_grade,
                }

        return json.dumps({"crop": crop_name, "markets": result})

    def _get_selling_recommendation(self, db, args):
        from app.ai.recommendation_engine import generate_recommendation

        crop_name = args.get("crop_name", "tomato") if isinstance(args, dict) else str(args)
        rec = generate_recommendation(
            db, crop_name, 1500, "A",
            datetime.utcnow() + timedelta(days=5),
            12.9716, 77.5946, 1,
        )

        return json.dumps({
            "recommended_market": rec.recommended_market_city,
            "channel": rec.recommended_channel,
            "expected_net_per_kg": rec.expected_net_per_kg,
            "expected_net_total": rec.expected_net_total,
            "explanation": rec.explanation,
            "alternatives": [
                {"city": a.get("city", ""), "net_per_kg": a.get("net_per_kg", 0)}
                for a in rec.alternatives[:3]
            ] if rec.alternatives else [],
        })

    def _get_market_comparison(self, db, args):
        from app.models import MarketPrice, Market
        from sqlalchemy import desc

        crop_name = args.get("crop_name", "tomato") if isinstance(args, dict) else str(args)
        prices = (
            db.query(MarketPrice, Market)
            .join(Market, MarketPrice.market_id == Market.id)
            .filter(MarketPrice.crop_name == crop_name.lower())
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
            "crop": crop_name,
            "comparison": [{"city": c, "price_per_kg": p} for c, p in sorted_markets],
        })

    def _get_order_status(self, db):
        from app.models import Order
        orders = db.query(Order).limit(5).all()
        return json.dumps({
            "recent_orders": [
                {"id": o.id, "status": o.status, "crop": o.crop_name, "quantity_kg": o.quantity_kg}
                for o in orders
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

    def detect_intent(self, text, language):
        """Use Gemini to understand the user's intent and potentially call KISANLINK functions."""
        from app.database import SessionLocal

        if not self.api_key:
            logger.warning("Gemini API key not configured, falling back to regex")
            return self._fallback_intent(text, language)

        try:
            client = self._get_client()
            from google.genai import types

            tools = _build_tools()

            response = client.models.generate_content(
                model="gemini-2.0-flash",
                contents=text,
                config=types.GenerateContentConfig(
                    system_instruction=SYSTEM_INSTRUCTION,
                    tools=tools,
                ),
            )

            # Check if Gemini used a tool
            if response.candidates and response.candidates[0].content:
                for part in response.candidates[0].content.parts:
                    if part.function_call:
                        func_name = part.function_call.name
                        func_args = dict(part.function_call.args) if part.function_call.args else {}

                        # Execute the tool
                        tool_result = self._handle_tool_call(func_name, func_args)

                        # Get Gemini to formulate a natural response
                        followup = client.models.generate_content(
                            model="gemini-2.0-flash",
                            contents=[
                                types.Content(role="user", parts=[types.Part(text=text)]),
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

                        response_text = followup.text or "I got the data but could not formulate a response."

                        intent_map = {
                            "get_market_prices": "regional_prices",
                            "get_selling_recommendation": "selling_recommendation",
                            "get_market_comparison": "regional_prices",
                            "get_order_status": "order_status",
                        }

                        return {
                            "intent": intent_map.get(func_name, "general"),
                            "crop": func_args.get("crop_name"),
                            "language": language,
                            "raw_text": text,
                            "gemini_response": response_text,
                            "tool_used": func_name,
                        }

            # No tool used
            return {
                "intent": "general",
                "crop": None,
                "language": language,
                "raw_text": text,
                "gemini_response": response.text or "I can help you with market prices and selling recommendations.",
            }

        except Exception as exc:
            logger.error("Gemini API call failed: %s, falling back to regex", exc)
            return self._fallback_intent(text, language)

    def _fallback_intent(self, text, language):
        """Regex-based fallback when Gemini is unavailable."""
        import re

        lower = text.lower()
        patterns = {
            "selling_recommendation": [
                r"where should i sell", r"best market", r"sell my",
                r"bech", r"marata",
            ],
            "regional_prices": [
                r"price", r"rate", r"bhav",
            ],
            "order_status": [
                r"order status", r"track order",
            ],
        }

        for intent, pats in patterns.items():
            for pat in pats:
                if re.search(pat, lower):
                    crop_match = re.search(
                        r"(tomato|onion|potato|rice|wheat|tomatoes)",
                        lower,
                    )
                    crop = crop_match.group(1) if crop_match else "tomato"
                    return {"intent": intent, "crop": crop, "language": language, "raw_text": text}

        return {"intent": "general", "crop": None, "language": language, "raw_text": text}
