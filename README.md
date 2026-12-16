# Feed One — Rescue Before Zero

**Tagline:** Every Meal Matters. Every Minute Counts.

An AI-powered campus surplus food rescue platform built on the **MERN stack** (MongoDB, Express.js, React 19, Node.js) with **RescueIQ deterministic intelligence**, **Gemini Flash natural language extraction** (with offline Indian food dictionary fallback), **atomic MongoDB transactions**, **6-digit Rescue Passport verification**, and **Self-Healing Rescue Relay**.

---

## Key Features

- **AI Magic Post (`/ai-post`)**: Donors describe surplus food in **English, Hindi, or Hinglish** (e.g., *"40 veg thalis Hall B mein available hai, 4 pm tak."*). `@google/genai` (configurable model) extracts structured fields with Zod validation and automatic fallback to **Offline Smart Extraction** (regex + Indian food/allergen dictionary). Always requires explicit donor confirmation before publishing.
- **Rescue Radar (`/radar`)**: Live feed sorted by earliest expiry (`Critical < 30m`, `Rescue soon 30–60m`, `Available > 60m`), with search, diet filters (`Veg`, `Vegan`, `Non-Veg`), strict allergen exclusion (unknown allergens are never marked safe), live countdowns, and automatic stock polling.
- **Atomic Smart Claim**: Uses MongoDB Replica-Set / Atlas multi-document **ACID transactions** (`session.withTransaction`) + conditional `remainingQuantity >= quantity` updates and `Idempotency-Key` protection to prevent double-booking and negative stock.
- **Rescue Passport & Pickup Verification (`/reservations`, `/verify`)**: Issues cryptographically random 6-digit pickup codes (stored as HMAC-SHA256 hash + AES-256-GCM encrypted passport representation — never plaintext in DB or audit logs). Donor verification is scoped, single-use, and protected with a 5-attempt lockout.
- **RescueIQ Dashboard (`/rescueiq`)**: Deterministic heuristic **Rescue Risk Score (0–100)**, **Smart Matching** (dietary fit, portion count, allergen safety, campus hub walking estimate), **Rescue Window Intelligence** (`remaining - estimated walk - 5m buffer`), and **Allergen Guardian**.
- **Self-Healing Rescue Relay**: Transactional background scheduler (`server/jobs/rescueRelay.job.js`) that atomically releases overdue unclaimed reservations and restores stock to Rescue Radar when the listing is still valid.
- **Real Impact Wall (`/impact`)**: MongoDB aggregation pipelines tracking verified collected meals, completed rescues, weekly trends, and top donors leaderboard. Starts at zero with no hardcoded/mock data.

---

## Project Structure

```text
├── index.html
├── package.json
├── vite.config.js
├── .env.example
├── server/
│   ├── index.js                 # MongoDB connect + scheduler startup + HTTP server
│   ├── app.js                   # Express app (Helmet, CORS, rate limiting, NoSQL sanitize)
│   ├── config/                  # Environment & Mongoose connection (db: secondserve)
│   ├── models/                  # User, FoodListing, Claim, Notification, AuditLog
│   ├── controllers/             # Auth, User, Listing, Claim, AI, RescueIQ, Dashboard, Notification
│   ├── routes/                  # Modular REST API routes (/api/*)
│   ├── middleware/              # JWT/HttpOnly cookie auth, roles, Zod validation, rate limits
│   ├── services/                # Auth, Listing, Claim (ACID tx), Impact, Audit, Notification
│   │   ├── ai/                  # @google/genai provider, Ollama interface, Offline dictionary
│   │   └── rescueiq/            # Deterministic Risk Score, Smart Matching, Allergen Guardian
│   ├── jobs/                    # Expiry sweep & transactional Rescue Relay scheduler
│   ├── validators/              # Zod request schemas
│   ├── utils/                   # CSPRNG pickup code crypto & NoSQL operator sanitizer
│   └── tests/                   # RescueIQ/AI unit tests + MongoDB ReplSet integration tests
└── src/
    ├── App.jsx                  # React Router setup across all 9 pages
    ├── context/AuthContext.jsx  # Cookie/JWT session state
    ├── services/api.js          # Centralized Axios client
    ├── hooks/                   # Live countdown tick & polling hooks
    ├── utils/                   # Time/urgency formatting & food media fallbacks
    ├── components/              # Navbar, FoodCard, AIInput, ClaimModal, PickupTicket, etc.
    └── pages/                   # Landing, Auth, Donor Hub, AI Post, Radar, Passports, RescueIQ, Verify, Impact
```

---

## Prerequisites

- **Node.js** v20+ (tested on Node v24)
- **MongoDB Atlas** cluster (M0+) or local **MongoDB Replica Set** (required for multi-document ACID transactions)
- *(Optional)* **Google Gemini API key** from [Google AI Studio](https://aistudio.google.com/apikey) — offline extraction works even without an API key.

---

## Setup & Run (PowerShell)

1. **Clone & install dependencies**
   ```powershell
   git clone https://github.com/lokeshjain15/feed-one.git
   cd feed-one
   npm install
   ```

2. **Configure environment variables**
   ```powershell
   Copy-Item .env.example .env
   ```
   Edit `.env` and set `MONGODB_URI` and a strong `JWT_SECRET` (and optionally `GEMINI_API_KEY` + `GEMINI_MODEL=gemini-2.5-flash`).

3. **Run automated tests**
   ```powershell
   npm test
   ```

4. **Build frontend for production**
   ```powershell
   npm run build
   ```

5. **Run development servers (Backend API `:5000` + Vite Frontend `:5173`)**
   ```powershell
   npm run dev
   ```
   Open **http://localhost:5173/** in your browser.

6. **Run in production mode** (serves built `dist/` from Express on `PORT`)
   ```powershell
   npm start
   ```

---

## Environment Variables (`.env.example`)

| Variable | Description | Default |
|---|---|---|
| `PORT` | Express API port | `5000` |
| `NODE_ENV` | `development` or `production` | `development` |
| `MONGODB_URI` | MongoDB Atlas / replica-set connection string | *(required)* |
| `MONGODB_DB_NAME` | Target database name | `secondserve` |
| `JWT_SECRET` | Secret for signing JWTs & encrypting Rescue Passports | *(required)* |
| `JWT_EXPIRES_IN` | Token lifetime | `1d` |
| `CLIENT_URL` | Allowed CORS frontend origin(s) | `http://localhost:5173` |
| `VITE_API_URL` | Frontend API base URL | `/api` |
| `AI_PROVIDER` | Primary AI provider: `groq` (default), `gemini`, or `ollama` | `groq` |
| `GROQ_API_KEY` | Groq API key from console.groq.com (backend-only) | `""` |
| `GROQ_MODEL` | Active Groq JSON-capable chat model | `openai/gpt-oss-20b` |
| `GEMINI_ENABLED` | Enable Gemini as optional secondary fallback (`true`/`false`) | `false` |
| `GEMINI_API_KEY` | Optional Google AI Studio key (backend-only) | `""` |
| `GEMINI_MODEL` | Optional Gemini Flash model | `gemini-2.5-flash` |
| `AI_TIMEOUT_MS` | AI extraction timeout in milliseconds | `8000` |
| `AI_FALLBACK_ENABLED` | Enable deterministic offline extraction fallback | `true` |
| `ENABLE_DEMO_SEED` | Seed toggle (kept `false` in production) | `false` |
| `PICKUP_HOLD_MINUTES` | Max reservation hold before Rescue Relay releases stock | `20` |
| `RESCUE_RELAY_INTERVAL_MS` | Rescue Relay background check interval | `30000` |

---

## API Reference

| Group | Endpoints |
|---|---|
| **Health** | `GET /api/health` |
| **Auth** | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` |
| **Users** | `GET /api/users/me`, `PATCH /api/users/me` |
| **Listings** | `POST /api/listings/parse`, `GET /api/listings`, `GET /api/listings/mine`, `GET /api/listings/:id`, `POST /api/listings`, `PATCH /api/listings/:id`, `DELETE /api/listings/:id` |
| **Claims** | `POST /api/claims`, `POST /api/claims/bulk`, `GET /api/claims/mine`, `GET /api/claims/:id`, `POST /api/claims/verify`, `POST /api/claims/:id/cancel` |
| **AI** | `POST /api/ai/extract`, `GET /api/ai/health` |
| **RescueIQ** | `GET /api/rescueiq`, `POST /api/rescueiq/pickup-check` |
| **Events (SSE)** | `GET /api/events/stream` |
| **Dashboard** | `GET /api/dashboard`, `GET /api/dashboard/export`, `GET /api/dashboard/donor` |
| **Notifications** | `GET /api/notifications`, `PATCH /api/notifications/:id/read` |
