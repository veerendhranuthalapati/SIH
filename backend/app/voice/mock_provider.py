"""Mock voice provider for development without external APIs."""

import re

from app.voice.provider import VoiceProvider, VoiceResponse, VoiceTranscript

INTENT_PATTERNS = {
    "selling_recommendation": [
        r"where should i sell",
        r"best market",
        r"sell my",
        r"bech",
        r"marata",
        r"ammal",
        r"kahan bechu",
        r"ಎಲ್ಲಿ ಮಾರಬೇಕು",
        r"कहाँ बेचूँ",
        r"कहाँ बेच",
        r"ఎక్కడ అమ్మా",
    ],
    "regional_prices": [
        r"price",
        r"rate",
        r"bhav",
        r"dharalu",
        r"dharagalu",
        r"ಬೆಲೆ",
        r"ದರ",
        r"कीमत",
        r"भाव",
        r"दाम",
        r"ధర",
        r"రేటు",
    ],
    "weather_risk": [
        r"weather",
        r"rain",
        r"storm",
        r"barish",
        r"mausam",
        r"havamana",
        r"varsham",
        r"ಹವಾಮಾನ",
        r"ಮಳೆ",
        r"मौसम",
        r"बारिश",
        r"వాతావరణం",
        r"వర్షం",
    ],
    "b2b_opportunities": [
        r"buyer",
        r"procurement",
        r"bulk",
        r"kharidar",
        r"vyapari",
        r"ಖರೀದಿದಾರ",
        r"व्यापारी",
        r"खरीदार",
        r"కొనుగోలుదారు",
        r"వ్యాపారి",
    ],
    "order_status": [
        r"order status",
        r"track order",
        r"my orders",
        r"ಆರ್ಡರ್",
        r"ऑर्डर",
        r"ఆర్డర్",
    ],
    "logistics_status": [
        r"shipment",
        r"transit",
        r"logistics",
        r"truck",
        r"pickup",
        r"ಸಾರಿಗೆ",
        r"लॉजिस्टिक्स",
        r"రవాణా",
    ],
}


class MockVoiceProvider(VoiceProvider):
    async def speech_to_text(self, audio_bytes: bytes, language: str) -> VoiceTranscript:
        try:
            text = audio_bytes.decode("utf-8").strip()
        except UnicodeDecodeError:
            text = "Where should I sell my tomatoes?"
        return VoiceTranscript(text=text, language=language, confidence=0.95)

    async def text_to_speech(self, text: str, language: str) -> VoiceResponse:
        return VoiceResponse(text=text, language=language, audio_url=None)

    def detect_intent(self, text: str, language: str, user=None) -> dict:
        lower = text.lower()
        for intent, patterns in INTENT_PATTERNS.items():
            for pattern in patterns:
                if re.search(pattern, lower, re.IGNORECASE):
                    crop_match = re.search(
                        r"(tomato|onion|potato|rice|wheat|tomatoes|chili|carrot|ಟೊಮ್ಯಾಟೊ|ಈರುಳ್ಳಿ|ಆಲೂಗಡ್ಡೆ|टमाटर|प्याज|आलू|టమోటా|ఉల్లిపాయ|బంగాళాదుంప)",
                        lower,
                        re.IGNORECASE,
                    )
                    crop = crop_match.group(1) if crop_match else "tomato"
                    return {"intent": intent, "crop": crop, "language": language, "raw_text": text}
        return {"intent": "general", "crop": None, "language": language, "raw_text": text}
