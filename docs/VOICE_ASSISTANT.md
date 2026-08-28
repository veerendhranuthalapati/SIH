# FARM FLOW — Real Gemini Voice Assistant Architecture

## 1. Grounded Voice Architecture

`
Farmer Audio / Microphone
          │
          ▼ Web Speech API / Audio Stream
Client-side STT / Audio Ingestion
          │
          ▼ POST /api/voice/interact (Authenticated)
FARM FLOW Backend (FastAPI)
          │
          ▼ Server-Side Gemini 2.0 API (GEMINI_API_KEY)
Gemini Intent & Function Calling
          │
   ┌──────┴──────────────────────────┐
   ▼                                 ▼
FARM FLOW Business Tools      Grounded Database Context
- get_market_prices           - MarketPrice records
- get_selling_recommendation  - Farm coordinates & listings
- get_market_comparison       - Open procurement orders
- get_weather_risk            - IMD weather hazards
- find_buyers                 - Logistics shipment state
- get_order_status
   │                                 │
   └──────────────┬──────────────────┘
                  │
                  ▼
Structured Tool Result returned to Gemini
                  │
                  ▼
Gemini Natural Response Generation (2-4 concise sentences)
                  │
                  ▼
JSON Response with Structured Payload & Spoken Text
                  │
                  ▼
Browser TTS (Web Speech API) & Rich Visual Recommendation Card
`

## 2. Gemini Security & Function Calling Rules
1. **Zero Client-Side Key Exposure**:
   GEMINI_API_KEY is strictly managed server-side in backend configuration. It is never exposed via NEXT_PUBLIC_* environment variables.
2. **Authoritative Backend Execution**:
   Gemini does not invent prices or generate ungrounded decisions. All numerical calculations, net realizations, and database reads run directly through FARM FLOW's verified algorithms.
3. **Multilingual Speech Support**:
   English, Hindi, Kannada, and Telugu are natively supported for speech recognition and responses.
4. **Graceful Fallback**:
   If the Gemini API key is not configured or network connectivity drops, the system falls back to regex-based intent classification and standard localized templates without failing.
