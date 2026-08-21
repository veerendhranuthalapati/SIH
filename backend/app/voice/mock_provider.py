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
        r"ಎಲ್ಲಿ ಮಾರಬೇಕು",
        r"कहाँ बेचूँ",
    ],
    "regional_prices": [
        r"price",
        r"rate",
        r"bhav",
        r"ಬೆಲೆ",
        r"कीमत",
    ],
    "order_status": [
        r"order status",
        r"track order",
        r"ಆರ್ಡರ್",
        r"ऑर्डर",
    ],
}


class MockVoiceProvider(VoiceProvider):
    async def speech_to_text(self, audio_bytes: bytes, language: str) -> VoiceTranscript:
        # In mock mode, treat audio as UTF-8 text if possible
        try:
            text = audio_bytes.decode("utf-8").strip()
        except UnicodeDecodeError:
            text = "Where should I sell my tomatoes?"
        return VoiceTranscript(text=text, language=language, confidence=0.95)

    async def text_to_speech(self, text: str, language: str) -> VoiceResponse:
        return VoiceResponse(text=text, language=language, audio_url=None)

    def detect_intent(self, text: str, language: str) -> dict:
        lower = text.lower()
        for intent, patterns in INTENT_PATTERNS.items():
            for pattern in patterns:
                if re.search(pattern, lower):
                    crop_match = re.search(
                        r"(tomato|onion|potato|rice|wheat|tomatoes|ಟೊಮ್ಯಾಟೊ|टमाटर)",
                        lower,
                    )
                    crop = crop_match.group(1) if crop_match else "tomato"
                    return {"intent": intent, "crop": crop, "language": language, "raw_text": text}
        return {"intent": "general", "crop": None, "language": language, "raw_text": text}
