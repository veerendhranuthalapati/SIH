# I18N Audit — English / हिन्दी / ಕನ್ನಡ / తెలుగు

## System
- Centralized dictionary system: `frontend/src/lib/i18n.tsx` (React context + `useI18n().t`).
- No translations hardcoded in components; one source-of-truth `en` dict plus `hi`, `kn`, `te`.
- Persistence: `localStorage('kisanlink_lang')`; survives route changes, refresh, login/logout; instant switching without reload; `<html lang>` updated.

## Coverage (approximate counts)
| Area | User-facing strings | Translated (all 4 languages) |
|---|---|---|
| Global nav + groups | 20 | 20 |
| Farmer cockpit (decision, why, actions) | ~35 | ~33 |
| Market intelligence core | ~18 | ~15 |
| Orders timeline stages | 7 | 7 |
| Listing form labels | 6 | 6 |
| Common states (loading/error/retry/saved…) | ~12 | ~12 |
| Voice page | ~10 | ~8 |
| Secondary body strings (B2B, logistics, consumer marketplace internals, admin) | ~120 | intentionally English |

## Fallback behavior
`t(key)` → selected language → **English** → raw key. Missing keys never crash or show blanks.

## Voice ↔ language integration
Selected language drives STT locale (`en-IN/hi-IN/kn-IN/te-IN`) and TTS voice via `lib/speech.ts`; backend `/api/voice/interact` receives the same code and answers with language-matched response templates (verified live for all four).

## Known gaps (remaining untranslated)
1. Long-form dynamic content from the backend (recommendation `explanation`, `reasons[]`, aggregation `explanation`) is generated server-side in English (+ separate hi/kn response templates for voice only).
2. B2B buyer, logistics and consumer-facing secondary pages still contain English strings.
3. Simulator control labels partially translated.
Priority follow-up: extend dictionaries to those pages; add backend explanation templates for kn/te.
