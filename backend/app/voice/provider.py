from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass
class VoiceTranscript:
    text: str
    language: str
    confidence: float


@dataclass
class VoiceResponse:
    text: str
    language: str
    audio_url: str | None = None


class VoiceProvider(ABC):
    @abstractmethod
    async def speech_to_text(self, audio_bytes: bytes, language: str) -> VoiceTranscript:
        pass

    @abstractmethod
    async def text_to_speech(self, text: str, language: str) -> VoiceResponse:
        pass

    @abstractmethod
    def detect_intent(self, text: str, language: str) -> dict:
        pass
