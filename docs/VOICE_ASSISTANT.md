# Voice Assistant Documentation

## Architecture

The KISANLINK AI voice assistant uses **Gemini** as the language brain with **function calling** to query the KISANLINK backend. The client uses the **Web Speech API** for STT/TTS.

```
[Farmer speaks] → Web Speech API (browser STT) → text
     ↓
[POST /voice/interact] → Gemini (function calling) → tool result → Gemini response
     ↓
[Response text] → Web Speech API (browser TTS) → audio
```

## How It Works

1. **Client**: Browser's Web Speech API converts speech to text
2. **Backend**: Gemini receives the text + system instruction + KISANLINK tools
3. **Gemini**: Decides whether to call a KISANLINK function (prices, recommendation, etc.)
4. **Tool execution**: Backend executes the function against the database
5. **Gemini**: Formulates a natural language response using the tool result
6. **Client**: Browser's Web Speech API converts response text to speech

## Supported Languages

| Language | Code | Gemini Support | Notes |
|---|---|---|---|
| English | `en` | Full | Primary language |
| Hindi | `hi` | Full | Gemini responds in Hindi |
| Kannada | `kn` | Full | Gemini responds in Kannada |
| Telugu | `te` | Full | Gemini responds in Telugu |

Gemini natively understands all four languages. The system instruction tells it to respond in the same language the user speaks.

## Available Tools (Function Calling)

| Tool | Description | Parameters |
|---|---|---|
| `get_market_prices` | Get prices for a crop across markets | `crop_name` |
| `get_selling_recommendation` | Get personalized market recommendation | `crop_name` |
| `get_market_comparison` | Compare prices across all markets | `crop_name` |
| `get_order_status` | Check recent order statuses | (none) |

## Security

- **Read-only tools only** — no state-changing operations via voice
- **Authentication required** — all voice API calls require a valid JWT
- **RBAC enforced** — farmer-specific tools check the caller's role
- **Gemini is language interface** — all business logic runs on KISANLINK backend
- **No secrets in prompts** — API key stored in `.env`, never sent to Gemini

## Configuration

### Environment Variables

```bash
# .env
VOICE_PROVIDER=gemini
GEMINI_API_KEY=your-gemini-api-key-here
```

### Fallback Behavior

| Condition | Behavior |
|---|---|
| `VOICE_PROVIDER=gemini` + valid API key | Gemini function calling |
| `VOICE_PROVIDER=gemini` + no API key | Falls back to regex intent detection |
| `VOICE_PROVIDER=mock` | Regex intent + template responses |
| `VOICE_PROVIDER=bhashini` | Bhashini HTTP calls |
| Gemini API error | Falls back to regex intent detection |

## API Endpoint

### POST /voice/interact

**Request:**
```json
{
  "text": "Where should I sell my tomatoes?",
  "language": "en"
}
```

**Response:**
```json
{
  "transcript": "Where should I sell my tomatoes?",
  "intent": "selling_recommendation",
  "response_text": "Based on current prices, Bengaluru offers the best net realization of ₹18.50/kg for tomatoes after logistics costs.",
  "language": "en",
  "recommendation": {
    "recommended_market": "KR Market",
    "recommended_market_city": "Bengaluru",
    "expected_net_per_kg": 18.50,
    ...
  }
}
```

## Provider Selection

In `backend/app/voice/__init__.py`:

```python
def get_voice_provider() -> VoiceProvider:
    if settings.voice_provider == "gemini" and settings.gemini_api_key:
        return GeminiVoiceProvider()
    if settings.voice_provider == "bhashini":
        return BhashiniVoiceProvider()
    return MockVoiceProvider()
```

## Example Conversations

### English
- **Farmer**: "What are tomato prices in Bengaluru?"
- **KISANLINK**: "Tomato prices in Bengaluru are currently ₹18.50 per kg, trending upward over the last 7 days."

### Hindi
- **Farmer**: "टमाटर का भाव क्या है?"
- **KISANLINK**: "बेंगलुरु में टमाटर का भाव ₹18.50 प्रति किलो है, पिछले 7 दिनों में बढ़ रहा है।"

### Kannada
- **Farmer**: "ಟೊಮ್ಯಾಟೊ ಬೆಲೆ ಎಷ್ಟು?"
- **KISANLINK**: "ಬೆಂಗಳೂರಿನಲ್ಲಿ ಟೊಮ್ಯಾಟೊ ಬೆಲೆ ₹18.50 ಪ್ರತಿ ಕೆಜಿ, ಕಳೆದ 7 ದಿನಗಳಲ್ಲಿ ಹೆಚ್ಚುತ್ತಿದೆ."

## Limitations

- **Demo data only**: 45 days of synthetic prices — production needs real AGMARKNET feed
- **Default farm location**: Without farmer's GPS, uses Bengaluru coordinates
- **No Live API**: Uses Gemini generate_content, not WebSocket-based Gemini Live
- **Client TTS quality**: Browser TTS varies by device/OS
- **Rate limits**: Subject to Gemini API quotas

## Files

| File | Purpose |
|---|---|
| `backend/app/voice/gemini_provider.py` | Gemini provider with function calling |
| `backend/app/voice/mock_provider.py` | Regex-based fallback provider |
| `backend/app/voice/provider.py` | VoiceProvider ABC |
| `backend/app/voice/__init__.py` | Provider factory |
| `backend/app/api/voice.py` | Voice API endpoint |
| `frontend/src/app/dashboard/farmer/voice/page.tsx` | Voice UI |
| `frontend/src/lib/speech.ts` | Web Speech API wrapper |
