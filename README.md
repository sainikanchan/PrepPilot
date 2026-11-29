# PrepPilot

**AI-assisted mock interview platform** — configure an interview, answer by speech or text with live delivery analysis, and get a scored report with per-answer feedback, adaptive difficulty, and progress tracking.

🌐 **Live demo:** https://getpreppilot.vercel.app

Full-stack: **FastAPI + SQLAlchemy + PostgreSQL** backend, **React 18 + Vite** frontend, **spaCy** NLP scoring, **Neon** serverless Postgres, Auth, AI Gateway, Object Storage, Functions, and Realtime. Containerized with Docker and wired for CI.

---

## What's in this repo

| Area | Path |
|------|------|
| Backend API | `backend/` — FastAPI, SQLAlchemy 2, Alembic, PyJWT, spaCy |
| Frontend SPA | `Frontend/` — React 18, Vite 6, react-router-dom, MediaPipe, Web Speech API |
| Neon functions | `functions/` — `stats.ts` (queries the branch DB) |
| Neon config | `neon.ts` — services declaration (Auth, AI Gateway, Functions, Object Storage, Realtime) |
| Migrations | `backend/migrations/` — Alembic baseline + phase-2 indexes |
| Tests | `backend/tests/` — pytest suite (90 tests: auth, sessions, reports, NLP, rate limits, Neon wiring) |
| CI | `.github/workflows/ci.yml` — pytest + ESLint + Vite build on every push |
| Deployment | `vercel.json` — Vercel Services (backend + frontend in one project), `docker-compose.yml` — local stack |

---

## Features

### Core interview experience
- **Adaptive mock interviews** — pick domain, difficulty, and question count; difficulty steps up after strong answers (≥80) and down after weak ones (<50), never repeating a question, with every change explained in `adaptationHistory`.
- **Speech or text answers** — Web Speech API transcription with a text fallback; per-answer delivery metrics (speech rate, pauses, face presence, framing) computed in-browser and never uploaded.
- **Real evaluation, no fabricated scores** — spaCy pipeline scores relevance, concept coverage, technical depth, clarity, and structure, plus a STAR component check for behavioral questions. Where evidence is insufficient the score is 0/null and the feedback says so.
- **Performance report** — headline score, skill cards, per-answer breakdown with covered/missing concepts, strengths/weaknesses, and recommendations.

### Auth & security
- **Auth done properly** — PBKDF2 password hashing, JWT with `token_version` revocation (logout kills all sessions), password reset via single-use hashed tokens, no account enumeration.
- **Neon Auth fallback** — Managed Better Auth session tokens can also authenticate; local JWT stays authoritative and Neon Auth never replaces it.
- **Abuse controls** — rate limiting on login (brute force), signup (bulk bots), and forgot-password (mail bombing); server-side question timer the client cannot defeat.
- **Production fail-fast** — `validate_config()` refuses to boot without `JWT_SECRET`, `CORS_ORIGINS`, `SMTP_HOST`, and a persistent `DATABASE_URL` when `APP_ENV=production` (SQLite dies on serverless read-only filesystems).

### Neon services (wired end-to-end)
| Service | How PrepPilot uses it |
|---------|----------------------|
| **Postgres** | `DATABASE_URL` (pooled) for all app traffic; `DATABASE_URL_UNPOOLED` for Alembic migrations at startup |
| **Object Storage** | Avatar uploads to the `uploads` bucket via boto3/S3-compatible API; presigned GET URLs served to the browser |
| **Realtime** | `POST /api/realtime/capability` returns a server-sealed live query (Python port of `@neon/realtime` `seal()`: AES-256-GCM compact JWE + SHA-256 fingerprint, 60s TTL) bound to the calling user |
| **Functions** | `GET /api/functions/stats` proxies to a deployed Neon Function that queries the branch DB directly |
| **AI Gateway** | OpenAI-compatible fallback provider for dynamic question generation (credits required on free tier — see below) |
| **Auth** | Neon Auth session-token fallback alongside PrepPilot's own JWT auth |

---

## Tech stack

| Layer | Choices |
|-------|---------|
| Backend | Python 3.12, FastAPI, SQLAlchemy 2, Alembic, PyJWT, gunicorn + uvicorn workers |
| NLP | spaCy `en_core_web_md` (word vectors, noun chunks, NER) with TF-IDF fallback |
| Frontend | React 18, Vite 6, react-router-dom 6, MediaPipe Tasks-Vision, Web Speech API |
| Database | Neon serverless Postgres (production); SQLite (dev default); PostgreSQL via Docker (local) |
| Storage | Neon Object Storage (S3-compatible) for avatar uploads |
| Realtime | Neon Realtime live queries sealed from a Python backend |
| Serverless functions | Neon Functions (`stats.ts`, deployed to the branch) |
| Tests / CI | pytest (90), ESLint (0 errors, 7 intentional warnings), Vite build, GitHub Actions |

---

## Quick start

### Option A: One-command stack (Docker Compose)

```bash
export POSTGRES_PASSWORD=$(python3 -c "import secrets; print(secrets.token_urlsafe(24))")
export JWT_SECRET=$(python3 -c "import secrets; print(secrets.token_urlsafe(48))")
docker compose up --build
```

Open **http://localhost** — nginx serves the SPA and proxies `/api` to the backend; Postgres stores the data.

- **Local demo without SMTP:** add `APP_ENV=development` — password reset returns a `devResetToken` in the response instead of sending mail.
- **With real mail:** set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, `FRONTEND_BASE_URL` (any STARTTLS provider).

### Option B: Local development

```bash
# Backend → http://127.0.0.1:8000 (docs at /docs)
cd backend
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python -m spacy download en_core_web_md
cp .env.example .env   # or set env vars inline
uvicorn app.main:app --reload --port 8000

# Frontend → http://localhost:5173
cd Frontend
npm install
npm run dev
```

---

## Environment variables

### Backend (`backend/.env` or inline)

| Variable | Default | Purpose |
|----------|---------|---------|
| `APP_ENV` | `development` | `production` enforces secrets/CORS/SMTP and disables `/docs` |
| `DATABASE_URL` | absolute `backend/preppilot.db` | Neon pooled URL in production; `postgres://` is normalized to `postgresql://` automatically |
| `DATABASE_URL_UNPOOLED` | same as above | Direct (unpooled) URL for Alembic migrations |
| `JWT_SECRET` | dev fallback | **Required and validated in production** — `openssl rand -hex 32` |
| `TOKEN_EXPIRE_MINUTES` | `1440` | JWT lifetime |
| `CORS_ORIGINS` | `http://localhost:5173` | Comma-separated allowed browser origins |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASSWORD` / `SMTP_FROM` | empty | Password-reset mail (**required in production**; dummy host OK but mail won't send) |
| `FRONTEND_BASE_URL` | `http://localhost:5173` | Origin used to build email links |
| `LOGIN_RATE_LIMIT` / `LOGIN_RATE_WINDOW_SECONDS` | `5` / `300` | Failed-login lockout per IP+email |
| `REGISTER_RATE_LIMIT` / `REGISTER_RATE_WINDOW_SECONDS` | `10` / `300` | Signup attempts per IP |
| `QUESTION_TIME_LIMIT_SECONDS` / `QUESTION_TIME_GRACE_SECONDS` | `90` / `15` | Server-side per-question deadline (+ grace) |
| `PASSWORD_RESET_TTL_MINUTES` | `30` | Reset-token lifetime |
| `QUESTION_PROVIDER` | `openai` | `gemini` or `openai` for dynamic questions |
| `QUESTION_GEN_DAILY_LIMIT` / `QUESTION_GEN_CACHE_SECONDS` | `50` / `600` | LLM spend controls |
| `WEB_CONCURRENCY` / `GUNICORN_TIMEOUT` / `GUNICORN_MAX_REQUESTS` | `1` / `60` / `1000` | Gunicorn tuning |
| `LOG_LEVEL` | `INFO` | App log level |

### Neon-only variables (from `.env.local`, written by `neon deploy`)

| Variable | Purpose |
|----------|---------|
| `NEON_BRANCH` / `NEON_BRANCH_ID` | Neon branch identity |
| `NEON_AUTH_BASE_URL` / `NEON_AUTH_JWKS_URL` | Neon Auth (Managed Better Auth) endpoints |
| `NEON_FUNCTION_HOST_SUFFIX` | Suffix for deployed Function URLs |
| `NEON_REALTIME_URL` / `NEON_REALTIME_SECRET` | Realtime WebSocket endpoint + sealing secret |
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` / `AWS_ENDPOINT_URL_S3` / `AWS_REGION` | Neon Object Storage S3-compatible credentials |
| `NEON_AI_GATEWAY_TOKEN` / `NEON_AI_GATEWAY_BASE_URL` | AI Gateway OpenAI-compatible endpoint |

### Required for the live Vercel deployment (`getpreppilot.vercel.app`)

Set these in **Vercel → Project Settings → Environment Variables → Production**:

| Variable | Value |
|----------|-------|
| `APP_ENV` | `production` |
| `JWT_SECRET` | `openssl rand -hex 32` (generate once) |
| `CORS_ORIGINS` | `https://getpreppilot.vercel.app` |
| `SMTP_HOST` | any non-empty host, e.g. `smtp.example.com` |
| `DATABASE_URL` | `postgresql://neondb_owner:npg_e8qzuroXs0yN@ep-misty-salad-bdzgc51n-pooler.c-8.us-east-2.aws.neon.tech/neondb?channel_binding=require&sslmode=require` |
| `FRONTEND_BASE_URL` | `https://getpreppilot.vercel.app` |

Add the Neon-only variables above too if you want Object Storage, Realtime, Functions, and AI Gateway active on the live site.

---

## Testing

```bash
cd backend && .venv/bin/python -m pytest tests -q    # 90 passed
cd Frontend && npm run lint                          # 0 errors, 7 intentional warnings
cd Frontend && npm run build                         # production build ✓
```

The suite covers auth, session lifecycle, adaptive difficulty, report ownership/isolation, NLP scoring, rate limiting, production config validation, and two **end-to-end journey tests**: the full register → interview → answer → complete → report → isolation → logout flow, and the password-reset flow. Tests never call a real LLM provider or real Neon services (provider keys and Neon creds are blanked in `conftest.py`).

**Both databases are tested.** SQLite runs by default; the same suite runs against PostgreSQL with:

```bash
PREPPILOT_TEST_DATABASE_URL="postgresql+psycopg2://user:pass@localhost:5432/preppilot_test" \
  .venv/bin/python -m pytest tests -q
```

CI runs pytest, ESLint, and the frontend build on every push/PR.

---

## Database and migrations

Schema is managed by **Alembic** (`backend/migrations/`); the app upgrades to the latest revision automatically at startup, and pre-Alembic databases are adopted into the baseline with data preserved.

```bash
cd backend
.venv/bin/alembic upgrade head                                  # apply
.venv/bin/alembic revision --autogenerate -m "describe change"   # new migration
```

Seeding is **idempotent** — it inserts only seed questions whose text is not already present and never deletes anything.

**Backups (PostgreSQL, Docker):**

```bash
docker compose exec db pg_dump -U preppilot -Fc preppilot > backup_$(date +%F).dump
# restore
docker compose exec -T db pg_restore -U preppilot -d preppilot --clean < backup_2026-01-01.dump
```

---

## Dynamic question generation (optional)

Interview start and Practice Mode use a hybrid selector: randomized bank selection always works; when a provider is configured, generated questions are validated and preferred, with automatic fallback to the bank on missing key, timeout, or invalid output. Only whitelisted domains reach the prompt (blocks prompt injection via arbitrary client-supplied domains).

```bash
QUESTION_PROVIDER=gemini            # or openai
GEMINI_API_KEY=your-key             # OPENAI_API_KEY for openai
GEMINI_MODEL=gemini-3-flash-preview
GEMINI_BASE_URL=https://generativelanguage.googleapis.com/v1beta
```

Generated questions are stored with `source='generated'`; bank questions keep `source='question_bank'`. Keys belong only in `backend/.env` (git-ignored) — never in frontend code or tracked files.

**Neon AI Gateway:** when no provider key is set and `NEON_AI_GATEWAY_TOKEN`/`NEON_AI_GATEWAY_BASE_URL` are present, the "openai" provider routes through the gateway. On the Neon free tier this requires AI Gateway credits (a card purchase) before models are available — if credits aren't added, generation silently falls back to the question bank, so the app never breaks.

---

## Production deployment

### Vercel (one project, two services) — live at `https://getpreppilot.vercel.app`

`vercel.json` at the repo root declares [Vercel Services](https://vercel.com/docs/services) (beta):

- **`backend`** → `backend/` (FastAPI; Vercel auto-detects the `app` instance in `app/main.py`). Its build command installs the spaCy `en_core_web_md` model so production scoring keeps vector similarity instead of degrading to the TF-IDF fallback.
- **`frontend`** → `Frontend/` (Vite), with a service-level rewrite to `index.html` so client-side routes deep-link correctly.

Top-level rewrites own public traffic: `/api` and `/api/*` (plus `/health`) reach the backend with their original paths intact — the FastAPI routers are already prefixed `/api/…` — and everything else serves the frontend. No service bindings are required: the browser calls the API through the public `/api` rewrite on the same origin.

Required project environment variables (Production **and** Preview):

| Variable | Value |
|----------|-------|
| `APP_ENV` | `production` (otherwise password-reset responses leak a dev token) |
| `JWT_SECRET` | `openssl rand -hex 32` |
| `CORS_ORIGINS` | `https://getpreppilot.vercel.app` |
| `SMTP_HOST` | any non-empty host, e.g. `smtp.example.com` |
| `DATABASE_URL` | persistent Neon pooled Postgres URL |
| `FRONTEND_BASE_URL` | `https://getpreppilot.vercel.app` |

Migrations and the question seed run at cold start (`init_schema()` / `seed_questions()`), so `DATABASE_URL` must be reachable from the function. Rate-limit windows are per process and reset when an instance recycles.

### Docker Compose (self-hosted)

```bash
export POSTGRES_PASSWORD=… JWT_SECRET=…
export CORS_ORIGINS=https://app.example.com FRONTEND_BASE_URL=https://app.example.com
export SMTP_HOST=smtp.example.com SMTP_USER=… SMTP_PASSWORD=…
docker compose up --build -d
```

The backend applies migrations on start, refuses unsafe configuration, and exits with a clear error if anything required is missing. All three services have `restart: always` and healthchecks; the frontend waits for a healthy backend.

Without Docker:

```bash
cd backend && APP_ENV=production JWT_SECRET=… CORS_ORIGINS=… SMTP_HOST=… \
  gunicorn -c gunicorn_conf.py app.main:app
```

`gunicorn_conf.py` uses `uvicorn.workers.UvicornWorker` (FastAPI is ASGI).

---

## NLP scoring

`backend/app/services/nlp_service.py`:

1. **Preprocessing** — normalization, sentence segmentation, tokenization, stop-word filtering, lemmatization, noun phrases, NER.
2. **Concept extraction** — expected concepts matched by lemmatized overlap, noun-chunk presence, a curated synonym map, and per-concept vector similarity (never exact-string-only).
3. **Semantic similarity** — cosine similarity of **content-word mean vectors**: stop words are excluded before averaging, because shared English scaffolding ("the", "of", "and") otherwise dominates the document centroid and inflates similarity between unrelated fluent answers. (Measured before the fix: an off-topic answer scored 77.9 vs 78.0 for an on-topic one; after: 60.8 vs 67.8, with wholly unrelated text at 10.0.) A transparent TF-IDF fallback covers a missing model; the active method is always reported in `evaluationMethod`.
4. **Dimensions** — relevance, concept coverage, technical depth, clarity, completeness, structure, each returned with evidence. Technical questions include a limited correctness *estimate* (labeled heuristic — similarity and concept overlap do not verify truth). Behavioral questions include a STAR component check.

The report's **headline score is content-only**: delivery metrics come from the client and are not independently verified, so they are reported separately in `confidenceAnalysis` rather than blended into the score.

---

## Auth and session security

- **Logout revokes everything** — `token_version` claim checked on every authenticated request, so one logout invalidates all outstanding tokens.
- **Password reset** — `forgot-password` always returns 202 (no account enumeration, rate-limited per IP); the token is single-use, SHA-256-hashed at rest, expires in 30 minutes, and consuming it revokes all sessions.
- **Server-side timer** — `session_view` returns the real remaining `timerSeconds`; answers after `QUESTION_TIME_LIMIT_SECONDS + grace` are rejected with 408 regardless of what the client displays.
- **Rate limits** — login 5 failures / IP+email / 5 min; signup 10 attempts / IP / 5 min (counts successes too, so bulk-created valid accounts are blocked); forgot-password 10 / IP / 5 min.
- **Production fail-fast** — `validate_config()` refuses to boot without a strong `JWT_SECRET`, `CORS_ORIGINS`, `SMTP_HOST`, and a persistent `DATABASE_URL` when `APP_ENV=production`.

---

## Browser limitations

- Speech recognition uses the browser Web Speech API (Chrome/Edge best); unsupported browsers get a clear message and a text fallback.
- Recording uses `MediaRecorder` with MIME support checks; recordings stay in memory and are never persisted.
- Camera/microphone delivery metrics are estimates — they cannot prove confidence, honesty, or competence, and are labeled as such in the report.

---

## Demo walkthrough

1. Open https://getpreppilot.vercel.app (or start the stack locally).
2. Register → Dashboard shows zeroed stats until the first completion.
3. Interview Setup: domain, difficulty, question count → Start.
4. Grant camera/mic (optional — text answers work without them).
5. Answer by speech or text → see evaluation feedback, STAR analysis on behavioral questions, and the difficulty adaptation reason.
6. Finish → report with per-answer analysis, skill cards, delivery summary.
7. Sign out → landing page; sign in as a second account to see strict data isolation (reports, history, and profile are per-account).
8. Forgot password → reset link (or `devResetToken` in dev) → auto-login.

---

## License

MIT — build something great with it.