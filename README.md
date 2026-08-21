# KISANLINK AI — SIH 2026 (IHSIH009)

AI-powered B2C + B2B farm-to-market **decision intelligence** platform. Not just a marketplace — the AI engine answers WHAT, WHERE, WHEN, WHO, and HOW to sell, maximizing **expected net realization**.

## Quick Start (Local Development)

### Prerequisites
- Python 3.12+
- Node.js 20+
- (Optional) Docker & Docker Compose for PostgreSQL

### Backend

```bash
cd backend
python -m venv venv
# Windows: venv\Scripts\activate
# Linux/Mac: source venv/bin/activate
pip install -r requirements.txt
copy .env.example .env   # or cp on Linux/Mac
python -m uvicorn app.main:app --reload --port 8000
```

Uses SQLite by default (`USE_SQLITE=true`). Demo data seeds automatically on startup.

API docs: http://localhost:8000/docs

### Frontend

```bash
cd frontend
npm install
copy .env.local.example .env.local
npm run dev
```

Open http://localhost:3000

### Docker (PostgreSQL + PostGIS)

```bash
docker compose up --build
```

## Demo Accounts (password: `demo123`)

| Role | Email |
|------|-------|
| Farmer (Ravi) | ravi@kisanlink.demo |
| Farmer A/B/C | farmer_a/b/c@kisanlink.demo |
| Consumer | consumer@kisanlink.demo |
| B2B Buyer | buyer@kisanlink.demo |
| Logistics | logistics@kisanlink.demo |
| Admin | admin@kisanlink.demo |

## Golden Path Demo

1. **Login as Ravi** → AI Recommendation for 1,500 kg tomatoes from Mysuru
2. System compares Bengaluru, Mysuru, Hubballi, Hyderabad (price − logistics − fees = net)
3. **Login as B2B Buyer** → Aggregate 5,000 kg from Farmers A, B, C
4. **Optimize pickup route** with OR-Tools
5. **Login as Logistics** → View assigned shipments
6. **Login as Consumer** → Browse and purchase produce
7. **Login as Admin** → Analytics and AI recommendation logs
8. **Voice** (Farmer dashboard) → Ask "Where should I sell my tomatoes?" in EN/HI/KN

## Architecture

```
backend/          FastAPI modular monolith
  app/ai/         7 AI modules (demand, price, matching, net realization, window, aggregation, logistics)
  app/voice/      BHASHINI-compatible provider abstraction (mock default)
  app/api/        REST endpoints with JWT + RBAC
frontend/         Next.js 14 + TypeScript + Tailwind PWA
```

## AI Modules

| Module | Description |
|--------|-------------|
| Demand Forecasting | Moving average + arrivals trend |
| Price Forecasting | Baseline + MA + linear trend |
| Buyer Matching | Ranked matches on crop, qty, quality, distance |
| Net Realization | Price − logistics − platform fee |
| Selling Window | Price × demand with harvest freshness penalty |
| Supply Aggregation | Greedy multi-farmer fulfillment |
| Logistics Optimization | Google OR-Tools VRP |

Every recommendation includes **confidence**, **explanation**, and **market comparison**.

## Tests

```bash
cd backend
pytest tests/ -v
```

## Environment Variables

See `backend/.env.example` and `frontend/.env.local.example`.

- `SECRET_KEY` — JWT signing key
- `USE_SQLITE` — `true` for local dev without Postgres
- `VOICE_PROVIDER` — `mock` or `bhashini`
- `BHASHINI_API_KEY` — optional for real voice integration

## License

Built for SIH 2026 demonstration purposes.
