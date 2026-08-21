"""BHASHINI-compatible voice provider (stub with HTTP integration points)."""

import httpx

from app.config import settings
from app.voice.mock_provider import MockVoiceProvider
from app.voice.provider import VoiceResponse, VoiceTranscript


class BhashiniVoiceProvider(MockVoiceProvider):
    """Extends mock with BHASHINI API calls when credentials are configured."""

    BASE_URL = "https://dhruva-api.bhashini.gov.in/services/inference"

    async def speech_to_text(self, audio_bytes: bytes, language: str) -> VoiceTranscript:
        if not settings.bhashini_api_key:
            return await super().speech_to_text(audio_bytes, language)

        lang_map = {"en": "en", "hi": "hi", "kn": "kn"}
        try:
            async with httpx.AsyncClient(timeout=30) as client:
                resp = await client.post(
                    f"{self.BASE_URL}/asr",
                    headers={"Authorization": settings.bhashini_api_key},
                    json={"audio": audio_bytes.hex(), "language": lang_map.get(language, "en")},
                )
                if resp.status_code == 200:
                    data = resp.json()
                    return VoiceTranscript(
                        text=data.get("text", ""),
                        language=language,
                        confidence=data.get("confidence", 0.8),
                    )
        except Exception:
            pass
        return await super().speech_to_text(audio_bytes, language)

    async def text_to_speech(self, text: str, language: str) -> VoiceResponse:
        if not settings.bhashini_api_key:
            return await super().text_to_speech(text, language)
        return VoiceResponse(text=text, language=language, audio_url=None)
