from app.config import settings
from app.voice.bhashini_provider import BhashiniVoiceProvider
from app.voice.gemini_provider import GeminiVoiceProvider
from app.voice.mock_provider import MockVoiceProvider
from app.voice.provider import VoiceProvider


def get_voice_provider() -> VoiceProvider:
    if settings.voice_provider == "gemini" and settings.gemini_api_key:
        return GeminiVoiceProvider()
    if settings.voice_provider == "bhashini":
        return BhashiniVoiceProvider()
    return MockVoiceProvider()
