# PrepPilot

**AI-assisted mock interview platform** — configure an interview, answer by
speech or text with live delivery analysis, and get a scored report with
per-answer feedback, adaptive difficulty, and progress tracking.

Full-stack: **FastAPI + SQLAlchemy + PostgreSQL/SQLite** backend,
**React 18 + Vite** frontend, **spaCy** NLP scoring, containerized with
Docker and wired for CI.

## Features

- **Adaptive mock interviews** — pick domain, difficulty, and question count;
  difficulty steps up after strong answers (≥80) and down after weak ones
  (<50), never repeating a question, with every change explained in
  `adaptationHistory`.
- **Speech or text answers** — Web Speech API transcription with a text
  fallback; per-answer delivery metrics (speech rate, pauses, face presence,
  framing) computed in-browser and never uploaded.
- **Real evaluation, no fabricated scores** — spaCy pipeline scores relevance,
  concept coverage, technical depth, clarity, and structure, plus a STAR
  component check for behavioral questions. Where evidence is insufficient the
  score is 0/null and the feedback says so.
- **Performance report** — headline score, skill cards, per-answer breakdown
  with covered/missing concepts, strengths/weaknesses, and recommendations.
- **Auth done properly** — PBKDF2 password hashing, JWT with `token_version`
  revocation (logout kills all sessions), password reset via single-use
  hashed tokens, no account enumeration.
- **Abuse controls** — rate limiting on login (brute force), signup (bulk
  bots), and forgot-password (mail bombing); server-side question timer that
  the client cannot defeat.
- **Operational readiness** — Alembic migrations, `/health` endpoint, Docker
  Compose stack (Postgres + API + nginx), fail-fast production config
  validation, GitHub Actions CI (tests + lint + build).

## Architecture

```
PrepPilot/
├── backend/                    FastAPI + SQLAlchemy (SQLite or PostgreSQL)
│   ├── app/
│   │   ├── main.py             App wiring, CORS, startup migrations, seeding
│   │   ├── config.py           Env config + validate_config() fail-fast
│   │   ├── security.py         PBKDF2 hashing, JWT, token_version revocation
│   │   ├── rate_limit.py       Sliding-window limiter (login/signup/reset)
│   │   ├── routers/            auth, profile, interviews, reports
│   │   └── services/
│   │       ├── nlp_service.py      spaCy scoring (content-word cosine)
│   │       ├── question_generation.py  Bank + optional LLM, domain whitelist
│   │       ├── report_service.py   Report assembly
│   │       └── email_service.py    SMTP password-reset mail
│   ├── migrations/             Alembic (baseline + auth/timer indexes)
│   └── tests/                  77 tests incl. E2E journey + both DBs
├── Frontend/                   React 18 + Vite + react-router + MediaPipe
│   ├── nginx.conf              SPA + /api reverse proxy (production)
│   └── src/
│       ├── main.jsx            Routes + root render (~130 lines)
│       ├── pages/              Landing, Login, Signup, Dashboard, Setup,
│       │                       Interview, Report, Profile, Practice, …
│       ├── components/         Shell, AuthLayout, ui, Icon, ErrorBoundary
│       ├── context/AuthContext.jsx
│       └── lib/api.js          Fetch wrapper + global 401 handling
├── docker-compose.yml          Postgres + backend + nginx, healthchecks
└── .github/workflows/ci.yml    pytest + eslint + vite build
```

## Quick start

### One-command stack (Docker)

```bash
export POSTGRES_PASSWORD=$(python3 -c "import secrets; print(secrets.token_urlsafe(24))")
export JWT_SECRET=$(python3 -c "import secrets; print(secrets.token_urlsafe(48))")
docker compose up --build
```

Open **http://localhost** — nginx serves the SPA and proxies `/api` to the
backend; Postgres stores the data.

- **Local demo without SMTP:** add `APP_ENV=development` — password reset
  then returns a `devResetToken` in the response instead of sending mail.
  Production (`APP_ENV=production`, the default) refuses to start without
  `JWT_SECRET`, `CORS_ORIGINS`, and `SMTP_HOST` by design.
- **With real mail:** set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`,
  `SMTP_PASSWORD`, `SMTP_FROM`, `FRONTEND_BASE_URL` (any STARTTLS provider,
  e.g. `smtp.resend.com:587`).

### Local development

```bash
# Backend → http://127.0.0.1:8000 (docs at /docs)
cd backend
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python -m spacy download en_core_web_md
cp .env.example .env
uvicorn app.main:app --reload --port 8000

# Frontend → http://localhost:5173
cd Frontend
npm install
npm run dev
```

## Tech stack

| Layer | Choices |
|---|---|
| Backend | Python 3.12, FastAPI, SQLAlchemy 2, Alembic, PyJWT, gunicorn + uvicorn workers |
| NLP | spaCy `en_core_web_md` (word vectors, noun chunks, NER) with TF-IDF fallback |
| Frontend | React 18, Vite 6, react-router-dom 6, MediaPipe Tasks-Vision, Web Speech API |
| Database | PostgreSQL (Docker default) or SQLite (dev default), via `DATABASE_URL` |
| Tests / CI | pytest (77), ESLint, Vite build, GitHub Actions |

## Testing

```bash
cd backend && .venv/bin/python -m pytest tests -q    # 77 passed
cd Frontend && npm run lint                          # 0 errors
cd Frontend && npm run build                         # production build
```

The suite covers auth, session lifecycle, adaptive difficulty, report
ownership/isolation, NLP scoring, rate limiting, production config
validation, and two **end-to-end journey tests**: the full
register → interview → answer → complete → report → isolation → logout flow,
and the password-reset flow. Tests never call a real LLM provider.

**Both databases are tested.** SQLite runs by default; the same suite runs
against PostgreSQL with:

```bash
PREPPILOT_TEST_DATABASE_URL="postgresql+psycopg2://user:pass@localhost:5432/preppilot_test" \
  .venv/bin/python -m pytest tests -q
```

CI runs pytest, ESLint, and the frontend build on every push/PR.

## NLP scoring

`backend/app/services/nlp_service.py`:

1. **Preprocessing** — normalization, sentence segmentation, tokenization,
   stop-word filtering, lemmatization, noun phrases, NER.
2. **Concept extraction** — expected concepts matched by lemmatized overlap,
   noun-chunk presence, a curated synonym map, and per-concept vector
   similarity (never exact-string-only).
3. **Semantic similarity** — cosine similarity of **content-word mean
   vectors**: stop words are excluded before averaging, because shared
   English scaffolding ("the", "of", "and") otherwise dominates the document
   centroid and inflates similarity between unrelated fluent answers.
   (Measured before the fix: an off-topic answer scored 77.9 vs 78.0 for an
   on-topic one; after: 60.8 vs 67.8, with wholly unrelated text at 10.0.)
   A transparent TF-IDF fallback covers a missing model; the active method is
   always reported in `evaluationMethod`.
4. **Dimensions** — relevance, concept coverage, technical depth, clarity,
   completeness, structure, each returned with evidence. Technical questions
   include a limited correctness *estimate* (labeled heuristic — similarity
   and concept overlap do not verify truth). Behavioral questions include a
   STAR component check.

The report's **headline score is content-only**: delivery metrics come from
the client and are not independently verified, so they are reported
separately in `confidenceAnalysis` rather than blended into the score.

## Auth and session security

- **Logout revokes everything** — `token_version` claim checked on every
  authenticated request, so one logout invalidates all outstanding tokens.
- **Password reset** — `forgot-password` always returns 202 (no account
  enumeration, rate-limited per IP); the token is single-use, SHA-256-hashed
  at rest, expires in 30 minutes, and consuming it revokes all sessions.
- **Server-side timer** — `session_view` returns the real remaining
  `timerSeconds`; answers after `QUESTION_TIME_LIMIT_SECONDS + grace` are
  rejected with 408 regardless of what the client displays.
- **Rate limits** — login 5 failures / IP+email / 5 min; signup 10 attempts /
  IP / 5 min (counts successes too, so bulk-created valid accounts are
  blocked); forgot-password 10 / IP / 5 min.
- **Production fail-fast** — `validate_config()` refuses to boot without a
  strong `JWT_SECRET`, `CORS_ORIGINS`, and `SMTP_HOST` when
  `APP_ENV=production`.

## Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `APP_ENV` | `development` | `production` enforces secrets/CORS/SMTP and disables `/docs` |
| `DATABASE_URL` | absolute `backend/preppilot.db` | SQLite or `postgresql+psycopg2://…` |
| `JWT_SECRET` | dev fallback | **Required and validated in production** |
| `TOKEN_EXPIRE_MINUTES` | `1440` | JWT lifetime |
| `CORS_ORIGINS` | `http://localhost:5173` | Comma-separated allowed browser origins |
| `LOGIN_RATE_LIMIT` / `LOGIN_RATE_WINDOW_SECONDS` | `5` / `300` | Failed-login lockout per IP+email |
| `REGISTER_RATE_LIMIT` / `REGISTER_RATE_WINDOW_SECONDS` | `10` / `300` | Signup attempts per IP |
| `QUESTION_TIME_LIMIT_SECONDS` / `QUESTION_TIME_GRACE_SECONDS` | `90` / `15` | Server-side per-question deadline (+ grace) |
| `PASSWORD_RESET_TTL_MINUTES` | `30` | Reset-token lifetime |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASSWORD` / `SMTP_FROM` | empty | Password-reset mail (**required in production**) |
| `FRONTEND_BASE_URL` | `http://localhost:5173` | Origin used to build email links |
| `QUESTION_PROVIDER` | `openai` | `gemini` or `openai` for dynamic questions |
| `QUESTION_GEN_DAILY_LIMIT` / `QUESTION_GEN_CACHE_SECONDS` | `50` / `600` | LLM spend controls |
| `WEB_CONCURRENCY` / `GUNICORN_TIMEOUT` / `GUNICORN_MAX_REQUESTS` | `1` / `60` / `1000` | Gunicorn tuning |
| `LOG_LEVEL` | `INFO` | App log level |

See `backend/.env.example` and `Frontend/.env.example` for the full set
including provider keys.

## Database and migrations

Schema is managed by **Alembic** (`backend/migrations/`); the app upgrades to
the latest revision automatically at startup, and pre-Alembic databases are
adopted into the baseline with data preserved.

```bash
cd backend
.venv/bin/alembic upgrade head                                  # apply
.venv/bin/alembic revision --autogenerate -m "describe change"   # new migration
```

Seeding is **idempotent** — it inserts only seed questions whose text is not
already present and never deletes anything.

**Backups (PostgreSQL, Docker):**

```bash
docker compose exec db pg_dump -U preppilot -Fc preppilot > backup_$(date +%F).dump
# restore
docker compose exec -T db pg_restore -U preppilot -d preppilot --clean < backup_2026-01-01.dump
```

## Dynamic question generation (optional)

Interview start and Practice Mode use a hybrid selector: randomized bank
selection always works; when a provider is configured, generated questions are
validated and preferred, with automatic fallback to the bank on missing key,
timeout, or invalid output. Only whitelisted domains reach the prompt (blocks
prompt injection via arbitrary client-supplied domains).

```
QUESTION_PROVIDER=gemini            # or openai
GEMINI_API_KEY=your-key             # OPENAI_API_KEY for openai
GEMINI_MODEL=gemini-3-flash-preview
GEMINI_BASE_URL=https://generativelanguage.googleapis.com/v1beta
```

Generated questions are stored with `source='generated'`; bank questions keep
`source='question_bank'`. Keys belong only in `backend/.env` (git-ignored) —
never in frontend code or tracked files.

## Production deployment

```bash
export POSTGRES_PASSWORD=… JWT_SECRET=…
export CORS_ORIGINS=https://app.example.com FRONTEND_BASE_URL=https://app.example.com
export SMTP_HOST=smtp.example.com SMTP_USER=… SMTP_PASSWORD=…
docker compose up --build -d
```

The backend applies migrations on start, refuses unsafe configuration, and
exits with a clear error if anything required is missing. All three services
have `restart: always` and healthchecks; the frontend waits for a healthy
backend.

Without Docker:

```bash
cd backend && APP_ENV=production JWT_SECRET=… CORS_ORIGINS=… SMTP_HOST=… \
  gunicorn -c gunicorn_conf.py app.main:app
```

`gunicorn_conf.py` uses `uvicorn.workers.UvicornWorker` (FastAPI is ASGI).

### Vercel (one project, two services)

`vercel.json` at the repo root declares [Vercel
Services](https://vercel.com/docs/services) (beta):

- **`backend`** → `backend/` (FastAPI; Vercel auto-detects the `app` instance
  in `app/main.py`). Its build command installs the spaCy `en_core_web_md`
  model so production scoring keeps vector similarity instead of degrading to
  the TF-IDF fallback.
- **`frontend`** → `Frontend/` (Vite), with a service-level rewrite to
  `index.html` so client-side routes deep-link correctly.

Top-level rewrites own public traffic: `/api` and `/api/*` (plus `/health`)
reach the backend with their original paths intact — the FastAPI routers are
already prefixed `/api/…` — and everything else serves the frontend. No
service bindings are required: the browser calls the API through the public
`/api` rewrite on the same origin.

Required project environment variables (Production **and** Preview):

| Variable | Value |
| --- | --- |
| `APP_ENV` | `production` (otherwise password-reset responses leak a dev token) |
| `JWT_SECRET` | `openssl rand -hex 32` |
| `CORS_ORIGINS` | `https://<project>.vercel.app` |
| `SMTP_HOST` | any non-empty host, e.g. `smtp.example.com` (reset mail is not delivered without real SMTP) |
| `DATABASE_URL` | a persistent Postgres URL — `postgres://` is normalized to `postgresql://` automatically; SQLite would be an ephemeral per-instance file |
| `FRONTEND_BASE_URL` | `https://<project>.vercel.app` |

Migrations and the question seed run at cold start (`init_schema()` /
`seed_questions()`), so `DATABASE_URL` must be reachable from the function.
Rate-limit windows are per process and reset when an instance recycles.

## Browser limitations

- Speech recognition uses the browser Web Speech API (Chrome/Edge best);
  unsupported browsers get a clear message and a text fallback.
- Recording uses `MediaRecorder` with MIME support checks; recordings stay in
  memory and are never persisted.
- Camera/microphone delivery metrics are estimates — they cannot prove
  confidence, honesty, or competence, and are labeled as such in the report.

## Demo walkthrough

1. Start the stack (Docker or dev servers) → open the app.
2. Register → Dashboard shows zeroed stats until the first completion.
3. Interview Setup: domain, difficulty, question count → Start.
4. Grant camera/mic (optional — text answers work without them).
5. Answer by speech or text → see evaluation feedback, STAR analysis on
   behavioral questions, and the difficulty adaptation reason.
6. Finish → report with per-answer analysis, skill cards, delivery summary.
7. Sign out → landing page; sign in as a second account to see strict
   data isolation (reports, history, and profile are per-account).
8. Forgot password → reset link (or `devResetToken` in dev) → auto-login.
