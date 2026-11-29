import logging
import os
import sys
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import inspect, text
from alembic import command
from alembic.config import Config as AlembicConfig

from .config import CORS_ORIGINS, IS_PRODUCTION, validate_config
from .database import Base, engine, SessionLocal
from .models import Question
from .services.question_bank import QUESTIONS
from .routers import auth, interviews, reports, profile, feedback, practice, realtime, functions_router

logger = logging.getLogger("preppilot")

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _alembic_config() -> AlembicConfig:
    return AlembicConfig(os.path.join(BACKEND_DIR, "alembic.ini"))


def _legacy_column_patches():
    """One-time adoption path for databases created before Alembic.

    Only runs when tables exist but no alembic_version record is present:
    brings the schema up to the baseline (idempotent column checks), then
    stamps the baseline so future changes go through real migrations.
    """
    from sqlalchemy import inspect as sa_inspect

    def has_columns(table: str) -> set:
        return {c["name"] for c in sa_inspect(engine).get_columns(table)}

    with engine.begin() as connection:
        if "adaptation_history" not in has_columns("interview_sessions"):
            connection.execute(text("ALTER TABLE interview_sessions ADD COLUMN adaptation_history JSON NOT NULL DEFAULT '[]'"))
        if "profile_data" not in has_columns("users"):
            connection.execute(text("ALTER TABLE users ADD COLUMN profile_data JSON NOT NULL DEFAULT '{}'"))
        if "monitoring_events" not in has_columns("interview_sessions"):
            connection.execute(text("ALTER TABLE interview_sessions ADD COLUMN monitoring_events JSON NOT NULL DEFAULT '[]'"))
        if "source" not in has_columns("questions"):
            connection.execute(text("ALTER TABLE questions ADD COLUMN source VARCHAR(30) NOT NULL DEFAULT 'question_bank'"))
        if "evaluation_status" not in has_columns("interview_answers"):
            connection.execute(text("ALTER TABLE interview_answers ADD COLUMN evaluation_status VARCHAR(30) NOT NULL DEFAULT 'evaluated'"))


def init_schema():
    """Create or upgrade the database schema.

    - Fresh database  -> alembic upgrade head (baseline migration).
    - Pre-Alembic DB  -> legacy column patches, then stamp baseline.
    - Otherwise       -> alembic upgrade head (applies pending migrations).
    """
    insp = inspect(engine)
    tables_exist = insp.has_table("users")
    versioned = insp.has_table("alembic_version")
    cfg = _alembic_config()
    if tables_exist and not versioned:
        logger.info("Adopting pre-Alembic database into migration baseline")
        Base.metadata.create_all(bind=engine)
        _legacy_column_patches()
        command.stamp(cfg, "head")
    else:
        command.upgrade(cfg, "head")


def seed_questions():
    """Idempotent seed: only add questions whose text is not already present.

    Existing questions and interview history are never deleted.
    """
    db = SessionLocal()
    try:
        existing = {q.text for q in db.query(Question.text).all()}
        additions = [Question(**q) for q in QUESTIONS if q["text"] not in existing]
        if additions:
            db.add_all(additions)
            db.commit()
    finally:
        db.close()


logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO"),
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
    stream=sys.stdout,
)

validate_config()
init_schema()
seed_questions()

app = FastAPI(
    title="PrepPilot API",
    version="2.0.0",
    description="AI-driven interactive interview training platform",
    docs_url=None if IS_PRODUCTION else "/docs",
    redoc_url=None if IS_PRODUCTION else "/redoc",
    openapi_url=None if IS_PRODUCTION else "/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    """Log unexpected errors with context and return a safe JSON envelope."""
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(status_code=500, content={"detail": "Internal server error"})


app.include_router(auth.router, prefix="/api/auth", tags=["Auth"])
app.include_router(interviews.router, prefix="/api/interviews", tags=["Interviews"])
app.include_router(reports.router, prefix="/api/reports", tags=["Reports"])
app.include_router(profile.router, prefix="/api/profile", tags=["Profile"])
app.include_router(feedback.router, prefix="/api/feedback", tags=["Feedback"])
app.include_router(practice.router, prefix="/api/practice", tags=["Practice"])
app.include_router(realtime.router, prefix="/api/realtime", tags=["Realtime"])
app.include_router(functions_router.router, prefix="/api/functions", tags=["Functions"])


@app.get("/health")
def health():
    """Liveness + database reachability check."""
    db_status = "ok"
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
    except Exception:
        logger.exception("Health check: database unreachable")
        db_status = "error"
    status = "ok" if db_status == "ok" else "degraded"
    payload = {"status": status, "database": db_status, "version": app.version}
    return JSONResponse(status_code=200 if status == "ok" else 503, content=payload)


@app.get("/")
def root():
    return {
        "name": "PrepPilot API",
        "status": "ok",
        "docs": None if IS_PRODUCTION else "/docs",
        "features": [
            "question bank",
            "adaptive difficulty",
            "NLP answer analysis",
            "voice analysis",
            "visual delivery analysis",
            "reports",
        ],
    }
