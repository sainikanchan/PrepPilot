import os

from dotenv import load_dotenv

# Load backend/.env when present; real environment variables take precedence.
load_dotenv(os.path.join(os.path.dirname(__file__), "..", ".env"))

# Also load the repo-root .env.local written by `neon pull` / `neon deploy`
# (pooled/unpooled DATABASE_URL, AI Gateway, Auth, Realtime, storage creds).
# Loaded second with override=False so real environment variables and
# backend/.env still win; .env.local only fills what is not already set.
load_dotenv(
    os.path.join(
        os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
        ".env.local",
    )
)

APP_ENV = os.getenv("APP_ENV", "development").strip().lower()
IS_PRODUCTION = APP_ENV == "production"

# Absolute SQLite path (backend/preppilot.db) so the database does not
# depend on the process working directory. Postgres URLs pass through with
# only the legacy scheme normalized (see _normalize_db_url).
_DEFAULT_SQLITE = "sqlite:///" + os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "preppilot.db"
)


def _normalize_db_url(url: str) -> str:
    """Normalize legacy ``postgres://`` URLs to SQLAlchemy 2's dialect.

    Some managed Postgres providers still emit the deprecated scheme, which
    SQLAlchemy 2.x rejects with an opaque NoSuchModuleError at startup.
    """
    if url.startswith("postgres://"):
        return "postgresql://" + url[len("postgres://"):]
    return url


DATABASE_URL = _normalize_db_url(os.getenv("DATABASE_URL", _DEFAULT_SQLITE))
JWT_SECRET = os.getenv("JWT_SECRET", "preppilot-dev-secret-change-me")
JWT_ALGORITHM = "HS256"
TOKEN_EXPIRE_MINUTES = int(os.getenv("TOKEN_EXPIRE_MINUTES", "1440"))

# Comma-separated list of allowed browser origins for CORS.
DEFAULT_CORS_ORIGINS = "http://localhost:5173,http://127.0.0.1:5173"
CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", DEFAULT_CORS_ORIGINS).split(",")
    if origin.strip()
]

# Login brute-force protection: failed attempts allowed per email+IP window.
LOGIN_RATE_LIMIT = int(os.getenv("LOGIN_RATE_LIMIT", "5"))
LOGIN_RATE_WINDOW_SECONDS = int(os.getenv("LOGIN_RATE_WINDOW_SECONDS", "300"))

# Bulk signup protection: registration attempts allowed per IP window.
REGISTER_RATE_LIMIT = int(os.getenv("REGISTER_RATE_LIMIT", "10"))
REGISTER_RATE_WINDOW_SECONDS = int(os.getenv("REGISTER_RATE_WINDOW_SECONDS", "300"))

# Per-question time limit enforced server-side (seconds) plus a small grace
# window for network latency before late answers are rejected.
QUESTION_TIME_LIMIT_SECONDS = int(os.getenv("QUESTION_TIME_LIMIT_SECONDS", "90"))
QUESTION_TIME_GRACE_SECONDS = int(os.getenv("QUESTION_TIME_GRACE_SECONDS", "15"))

# Password reset tokens (minutes until expiry).
PASSWORD_RESET_TTL_MINUTES = int(os.getenv("PASSWORD_RESET_TTL_MINUTES", "30"))

# Outbound SMTP for password-reset mail. Empty host disables sending; in
# development the reset token is returned in the response instead (never in
# production — validate_config() requires SMTP there).
SMTP_HOST = os.getenv("SMTP_HOST", "")
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SMTP_USER = os.getenv("SMTP_USER", "")
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "")
SMTP_FROM = os.getenv("SMTP_FROM", "PrepPilot <no-reply@preppilot.example>")
# Public frontend origin used to build links in outgoing email.
FRONTEND_BASE_URL = os.getenv("FRONTEND_BASE_URL", "http://localhost:5173")

# LLM spend controls for dynamic question generation.
QUESTION_GEN_DAILY_LIMIT = int(os.getenv("QUESTION_GEN_DAILY_LIMIT", "50"))
QUESTION_GEN_CACHE_SECONDS = int(os.getenv("QUESTION_GEN_CACHE_SECONDS", "600"))


def validate_config():
    """Fail fast on unsafe configuration instead of serving forgeable tokens."""
    problems = []
    if IS_PRODUCTION:
        if not JWT_SECRET or JWT_SECRET == "preppilot-dev-secret-change-me":
            problems.append(
                "JWT_SECRET must be set to a strong random value when APP_ENV=production"
            )
        if not CORS_ORIGINS:
            problems.append("CORS_ORIGINS must be set when APP_ENV=production")
        if not SMTP_HOST:
            problems.append(
                "SMTP_HOST must be set when APP_ENV=production (password reset requires email)"
            )
        if DATABASE_URL.startswith("sqlite"):
            # Serverless hosts (e.g. Vercel) have read-only filesystems, so the
            # SQLite fallback dies with an opaque "unable to open database file"
            # during startup. Require a real database up front instead.
            problems.append(
                "DATABASE_URL must be a postgresql:// URL when APP_ENV=production "
                "(SQLite cannot persist on serverless hosts)"
            )
    if problems:
        raise RuntimeError("Invalid configuration: " + "; ".join(problems))

# Optional LLM provider for dynamic question generation. Leave the key empty
# to run purely from the built-in question bank.
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")
OPENAI_MODEL = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
OPENAI_BASE_URL = os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1")
QUESTION_GEN_TIMEOUT_SECONDS = float(os.getenv("QUESTION_GEN_TIMEOUT_SECONDS", "15"))

# Neon AI Gateway (OpenAI-compatible). When no provider key is configured,
# route the "openai" provider through the gateway credential pulled by
# `neon pull` — one Neon token instead of a separate OpenAI account/key.
NEON_AI_GATEWAY_BASE_URL = os.getenv("NEON_AI_GATEWAY_BASE_URL", "").rstrip("/")
NEON_AI_GATEWAY_TOKEN = os.getenv("NEON_AI_GATEWAY_TOKEN", "")
if not OPENAI_API_KEY and NEON_AI_GATEWAY_TOKEN and NEON_AI_GATEWAY_BASE_URL:
    OPENAI_API_KEY = NEON_AI_GATEWAY_TOKEN
    if os.getenv("OPENAI_BASE_URL") is None:
        OPENAI_BASE_URL = NEON_AI_GATEWAY_BASE_URL + "/v1"

# Neon Auth (Managed Better Auth). PrepPilot keeps its own JWT auth; the
# Neon Auth endpoint is accepted as an *additional* verified identity
# source (see services/neon_auth.py) — it never replaces the local one.
NEON_AUTH_BASE_URL = os.getenv("NEON_AUTH_BASE_URL", "").rstrip("/")

# Neon Functions: deployed functions resolve to
# https://<branch_id>-<function_name><suffix>/
NEON_BRANCH_ID = os.getenv("NEON_BRANCH_ID", "")
NEON_FUNCTION_HOST_SUFFIX = os.getenv("NEON_FUNCTION_HOST_SUFFIX", "")

# Neon Realtime: WebSocket endpoint plus the server-only sealing secret.
NEON_REALTIME_URL = os.getenv("NEON_REALTIME_URL", "")
NEON_REALTIME_SECRET = os.getenv("NEON_REALTIME_SECRET", "")

# Provider selection for dynamic question generation.
QUESTION_PROVIDER = os.getenv("QUESTION_PROVIDER", "openai").strip().lower()
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.0-flash")
GEMINI_BASE_URL = os.getenv("GEMINI_BASE_URL", "https://generativelanguage.googleapis.com/v1beta")
