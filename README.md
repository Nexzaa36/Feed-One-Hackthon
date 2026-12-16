# Feed One — Rescue Before Zero

**Tagline:** Every Meal Matters. Every Minute Counts.

An AI-powered real-time campus surplus food rescue, pickup, and delivery platform built on the **MERN stack** (MongoDB, Express.js, React 19, Node.js, Tailwind CSS v4) with **Socket.IO**, **Groq AI + Offline Smart Extraction**, **RescueIQ deterministic intelligence**, **atomic MongoDB ACID transactions**, **15-minute Smart Reservation Locks**, **Live Food Photo Capture**, and a **Campus Delivery Partner** workflow.

---

## Core Capabilities

- **AI Magic Post (`/ai-post`)**: Donors describe surplus food in **English, Hindi, or Hinglish** (e.g., *"40 veg thalis Hall B mein available hai, 4 pm tak."*). Structured extraction runs via **Groq AI** (`groq-sdk`, optional **Gemini** fallback) with strict Zod schema validation and automatic deterministic **Offline Smart Extraction** (regex + Indian food/allergen dictionary). Donor review and confirmation are always required.
- **Live Food Photo Upload (`FoodPhotoUpload`)**: Donors attach up to 3 real photos via camera capture, gallery upload, or drag-and-drop (MIME + magic-byte signature validation, Sharp WebP compression, automatic **EXIF/GPS metadata removal**, Cloudinary when configured or local `/uploads` fallback). Legacy listings without photos show *"Photo unavailable"* rather than fake stock photography.
- **Rescue Radar (`/radar`)**: Urgency-sorted surplus food feed (`Critical < 30m`, `Rescue soon 30–60m`, `Available > 60m`) with diet filters, strict verified-allergen filters (unknown allergens are never marked safe), live countdown timers, and Socket.IO/SSE updates.
- **Smart Reservation Lock (15-Minute Pickup)**: Every reservation starts a server-side 15-minute pickup hold (`min(reservedAt + 15m, expiresAt)`) inside an ACID MongoDB transaction with conditional stock decrement and `Idempotency-Key` protection.
- **Donor Call, Extension Requests & Auto-Restock**: Authorized claimers can view shared donor `tel:` contact numbers for active reservations, request `+5 / +10 / +15` minute pickup extensions (max 1 approved extension, capped at food expiry), and donors approve/reject live in Donor Hub (`/donor`). Uncollected reservations are expired atomically by the background **Rescue Relay** (`server/jobs/rescueRelay.job.js`, every 10s), restoring stock to valid listings.
- **Self Pickup & Campus Delivery Partner (`/delivery`)**: Checkout supports **Self Pickup** or first-party **Campus Delivery Partner** dispatch (while Swiggy/Zomato adapters remain honestly disabled without official commercial API credentials). Delivery partners accept requests atomically, verify donor pickup using the 6-digit handoff code (which halts reservation expiry/restock), update delivery states, optionally stream browser GPS via Leaflet, and complete delivery using the recipient's 6-digit confirmation code.
- **Real-Time Order Tracking (`/orders`, `/orders/:orderId/track`)**: Unified Claim + Delivery tracking powered by room-authorized Socket.IO + polling fallback, countdown ring, server-timestamped timeline, verification codes, and Leaflet map (shown only when real courier GPS coordinates exist).
- **RescueIQ Dashboard (`/rescueiq`) & Impact Wall (`/impact`)**: Deterministic heuristic **Rescue Risk Score**, **Smart Matching**, **Rescue Window Intelligence**, **Allergen Guardian**, **Concurrency Lab** (`/concurrency-lab`), and MongoDB-backed impact metrics & CSV export.

---

## Project Structure

```text
├── index.html
├── package.json
├── vite.config.js
├── .env.example
├── server/
│   ├── index.js                 # MongoDB connect + Rescue Relay scheduler + HTTP & Socket.IO server
│   ├── app.js                   # Express app (Helmet, CORS, rate limiting, NoSQL sanitization)
│   ├── config/                  # Environment & Mongoose connection
│   ├── realtime/                # Authenticated Socket.IO server & authorized order/listing rooms
│   ├── models/                  # User, FoodListing, Claim, Delivery, ExtensionRequest, FoodUpload, Notification, AuditLog
│   ├── controllers/             # Auth, User, Listing, Claim, Extension, Upload, Delivery, Order, AI, RescueIQ, Dashboard, Notification
│   ├── routes/                  # Modular REST API routes (/api/*)
│   ├── middleware/              # JWT/HttpOnly cookie auth, role checks, Zod validation, rate limits
│   ├── services/                # Transactional claim, extension, delivery, upload, order, impact, audit services
│   │   ├── ai/                  # Groq provider, optional Gemini & Ollama adapters, Offline extraction fallback
│   │   ├── delivery/            # Provider registry: Campus Delivery + disabled Swiggy/Zomato adapters
│   │   └── rescueiq/            # Deterministic Risk Score, Smart Matching, Allergen Guardian
│   ├── jobs/                    # Transactional Rescue Relay expiration, 5m/2m warnings & restock scheduler
│   ├── validators/              # Zod request schemas
│   ├── utils/                   # CSPRNG 6-digit code hashing/encryption & input sanitizers
│   └── tests/                   # AI/RescueIQ tests, MERN ACID tests, & 20-case Platform Upgrade tests
└── src/
    ├── App.jsx                  # React Router routes
    ├── context/AuthContext.jsx  # Authenticated user session
    ├── services/api.js          # Centralized Axios client
    ├── hooks/                   # useSocket (Socket.IO), useRescuePulse, useCountdown
    ├── utils/                   # Time formatting & urgency helpers
    ├── components/              # Navbar, FoodPhotoUpload, FoodCard, AIInput, ClaimModal, PickupTicket, etc.
    └── pages/                   # Landing, Auth, DonorDashboard, AIMagicPost, RescueRadar, MyOrders, OrderTracking, DeliveryPartnerDashboard, RescueIQ, Verify, Impact
```

---

## Prerequisites

- **Node.js** v20+
- **MongoDB Atlas** cluster (M0+) or local **MongoDB Replica Set** (required for multi-document ACID transactions)
- *(Optional)* **Groq API key** (`GROQ_API_KEY`) — deterministic Offline Smart Extraction works automatically if no AI key is configured.
- *(Optional)* **Cloudinary credentials** (`CLOUDINARY_*`) — falls back to EXIF-stripped local WebP storage in `server/uploads/` if omitted.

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
   Edit `.env` and configure `MONGODB_URI`, `JWT_SECRET`, and optionally `GROQ_API_KEY`.

3. **Run automated tests** (40 tests total across 3 suites on an isolated test DB)
   ```powershell
   npm test
   ```

4. **Build frontend for production**
   ```powershell
   npm run build
   ```

5. **Run development servers (Express + Socket.IO `:5000` & Vite `:5173`)**
   ```powershell
   npm run dev
   ```
   Open **http://localhost:5173/** in your browser.

6. **Run production server** (serves built `dist/` + API + Socket.IO on `PORT`)
   ```powershell
   npm start
   ```

---

## Environment Variables (`.env.example`)

| Variable | Description | Default |
|---|---|---|
| `PORT` | Express + Socket.IO port | `5000` |
| `NODE_ENV` | `development` or `production` | `development` |
| `MONGODB_URI` | MongoDB Atlas / replica-set URI | *(required)* |
| `MONGODB_DB_NAME` | Target database name | `secondserve` |
| `JWT_SECRET` | Secret for JWT auth & Rescue Passport encryption | *(required)* |
| `JWT_EXPIRES_IN` | Token lifetime | `1d` |
| `CLIENT_URL` | Allowed CORS & Socket.IO origin(s) | `http://localhost:5173` |
| `VITE_API_URL` | Frontend API base URL | `/api` |
| `AI_PROVIDER` | Primary AI provider (`groq`, `gemini`, `ollama`) | `groq` |
| `GROQ_API_KEY` | Groq API key (backend-only) | `""` |
| `GROQ_MODEL` | Groq JSON-capable chat model | `openai/gpt-oss-20b` |
| `GEMINI_ENABLED` | Enable Gemini fallback (`true`/`false`) | `false` |
| `GEMINI_API_KEY` | Optional Gemini API key | `""` |
| `GEMINI_MODEL` | Optional Gemini model | `gemini-2.5-flash` |
| `AI_TIMEOUT_MS` | AI request timeout in ms | `8000` |
| `AI_FALLBACK_ENABLED` | Enable offline regex/dictionary extraction fallback | `true` |
| `ENABLE_DEMO_SEED` | Seed toggle (kept `false`) | `false` |
| `PICKUP_HOLD_MINUTES` | Smart Reservation Lock window (minutes) | `15` |
| `MAX_EXTENSION_MINUTES` | Max single pickup extension (minutes) | `15` |
| `MAX_EXTENSIONS_PER_CLAIM` | Max approved extensions per claim | `1` |
| `RESCUE_RELAY_INTERVAL_MS` | Rescue Relay background sweep interval (ms) | `10000` |
| `CLOUDINARY_CLOUD_NAME` | Optional Cloudinary cloud name | `""` |
| `CLOUDINARY_API_KEY` | Optional Cloudinary API key | `""` |
| `CLOUDINARY_API_SECRET` | Optional Cloudinary API secret | `""` |
| `MAX_IMAGE_SIZE_MB` | Max upload size per food photo | `5` |
| `ENABLE_CAMPUS_DELIVERY` | Enable Campus Delivery Partner fulfillment | `true` |
| `ENABLE_SWIGGY_DELIVERY` | External Swiggy courier adapter | `false` |
| `ENABLE_ZOMATO_DELIVERY` | External Zomato courier adapter | `false` |

---

## API Reference

| Group | Endpoints |
|---|---|
| **Health** | `GET /api/health` |
| **Auth** | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` |
| **Users & Partners** | `GET /api/users/me`, `PATCH /api/users/me`, `POST /api/users/delivery-partners`, `PATCH /api/users/:id/delivery-approval` |
| **Uploads** | `POST /api/uploads/food`, `DELETE /api/uploads/food/:id` |
| **Listings** | `POST /api/listings/parse`, `GET /api/listings`, `GET /api/listings/mine`, `GET /api/listings/:id`, `POST /api/listings`, `PATCH /api/listings/:id`, `DELETE /api/listings/:id` |
| **Claims** | `POST /api/claims`, `POST /api/claims/bulk`, `GET /api/claims/mine`, `GET /api/claims/:id`, `GET /api/claims/:id/contact`, `POST /api/claims/:id/extension`, `POST /api/claims/verify`, `POST /api/claims/:id/cancel` |
| **Extensions** | `GET /api/extensions/mine`, `PATCH /api/extensions/:id/approve`, `PATCH /api/extensions/:id/reject` |
| **Deliveries** | `GET /api/delivery/providers`, `POST /api/deliveries`, `GET /api/deliveries/available`, `GET /api/deliveries/:id`, `POST /api/deliveries/:id/accept`, `PATCH /api/deliveries/:id/status`, `POST /api/deliveries/:id/pickup`, `POST /api/deliveries/:id/complete`, `PATCH /api/deliveries/:id/location` |
| **Orders & Tracking** | `GET /api/orders`, `GET /api/orders/:id`, `GET /api/orders/:id/tracking` |
| **AI & RescueIQ** | `POST /api/ai/extract`, `GET /api/ai/health`, `GET /api/rescueiq`, `POST /api/rescueiq/pickup-check` |
| **Realtime (SSE & Socket.IO)** | `GET /api/events/stream`, Socket.IO rooms (`subscribe:order`, `subscribe:listing`) |
| **Dashboard & Notifications** | `GET /api/dashboard`, `GET /api/dashboard/export`, `GET /api/dashboard/donor`, `GET /api/notifications`, `PATCH /api/notifications/:id/read` |
