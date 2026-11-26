"""Phase 2 tests: token revocation, password reset, server-side question
timer, and content-only headline scoring."""

from datetime import datetime, timedelta

from app.config import QUESTION_TIME_LIMIT_SECONDS
from app.database import SessionLocal
from app.models import InterviewSession, User
from app.services.report_service import build_report


def _register(client, email, password="secret123"):
    r = client.post("/api/auth/register", json={"name": "Phase Two", "email": email, "password": password})
    assert r.status_code == 201, r.text
    return r.json()


def test_logout_revokes_outstanding_tokens(client):
    first = _register(client, "logout-a@example.com")
    h1 = {"Authorization": f"Bearer {first['token']}"}
    # Second login mints another token for the same user.
    second = client.post("/api/auth/login", json={"email": "logout-a@example.com", "password": "secret123"}).json()
    h2 = {"Authorization": f"Bearer {second['token']}"}
    assert client.get("/api/auth/me", headers=h1).status_code == 200
    assert client.get("/api/auth/me", headers=h2).status_code == 200
    # Logging out from one session revokes ALL outstanding tokens.
    assert client.post("/api/auth/logout", headers=h1).status_code == 200
    assert client.get("/api/auth/me", headers=h1).status_code == 401
    assert client.get("/api/auth/me", headers=h2).status_code == 401
    # A fresh login works and its token stays valid.
    third = client.post("/api/auth/login", json={"email": "logout-a@example.com", "password": "secret123"}).json()
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {third['token']}"}).status_code == 200


def test_forgot_and_reset_password_flow(client):
    _register(client, "reset-user@example.com", "old-pass-1")
    # Request a reset: always 202, dev mode returns the token (no SMTP).
    r = client.post("/api/auth/forgot-password", json={"email": "reset-user@example.com"})
    assert r.status_code == 202, r.text
    token = r.json().get("devResetToken")
    assert token, r.json()
    # Unknown email also returns 202 with no token (no account enumeration).
    r2 = client.post("/api/auth/forgot-password", json={"email": "nobody@example.com"})
    assert r2.status_code == 202
    assert "devResetToken" not in r2.json()
    # Old password still works until the reset completes.
    assert client.post("/api/auth/login", json={"email": "reset-user@example.com", "password": "old-pass-1"}).status_code == 200
    # Reset with the token sets the new password and revokes old tokens.
    old_token = client.post("/api/auth/login", json={"email": "reset-user@example.com", "password": "old-pass-1"}).json()["token"]
    rr = client.post("/api/auth/reset-password", json={"token": token, "password": "brand-new-pass"})
    assert rr.status_code == 200, rr.text
    assert client.post("/api/auth/login", json={"email": "reset-user@example.com", "password": "brand-new-pass"}).status_code == 200
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {old_token}"}).status_code == 401
    # Token is single-use.
    rr2 = client.post("/api/auth/reset-password", json={"token": token, "password": "another-pass"})
    assert rr2.status_code == 400


def test_expired_reset_token_rejected(client):
    _register(client, "reset-exp@example.com")
    token = client.post("/api/auth/forgot-password", json={"email": "reset-exp@example.com"}).json()["devResetToken"]
    # Backdate the expiry.
    db = SessionLocal()
    try:
        from app.models import PasswordResetToken
        import hashlib
        row = db.query(PasswordResetToken).filter_by(
            token_hash=hashlib.sha256(token.encode()).hexdigest()).first()
        row.expires_at = datetime.utcnow() - timedelta(minutes=1)
        db.commit()
    finally:
        db.close()
    r = client.post("/api/auth/reset-password", json={"token": token, "password": "whatever-123"})
    assert r.status_code == 400


def test_answer_rejected_after_server_side_time_limit(client):
    token = _register(client, "timer-user@example.com")["token"]
    h = {"Authorization": f"Bearer {token}"}
    r = client.post("/api/interviews/start", headers=h,
                    json={"domain": "software-engineering", "difficulty": "easy", "questionCount": 3})
    assert r.status_code == 200, r.text
    body = r.json()
    # Timer is computed server-side, not the old hardcoded 90.
    assert body["timeLimitSeconds"] == QUESTION_TIME_LIMIT_SECONDS
    assert 0 < body["timerSeconds"] <= QUESTION_TIME_LIMIT_SECONDS
    # Simulate the deadline passing beyond the grace window.
    db = SessionLocal()
    try:
        uid = db.query(User).filter_by(email="timer-user@example.com").first().id
        session = db.query(InterviewSession).filter_by(user_id=uid, status="active").first()
        session.question_started_at = datetime.utcnow() - timedelta(
            seconds=QUESTION_TIME_LIMIT_SECONDS + 60)
        db.commit()
    finally:
        db.close()
    r = client.post("/api/interviews/answer", headers=h,
                    json={"answer": "A process has its own address space and memory isolation."})
    assert r.status_code == 408, r.text
    # Cleaning up so other tests are not blocked by an active session.
    client.post("/api/interviews/exit", headers=h)


def test_headline_score_is_content_only():
    """Client-supplied confidence must not inflate the report score."""

    class FakeQuestion:
        text = "What is a process?"
        difficulty = "easy"
        category = "technical"

    class FakeAnswer:
        def __init__(self, id, score, confidence):
            self.id = id
            self.score = score
            self.confidence_score = confidence
            self.relevance_score = 80
            self.technical_score = 70
            self.clarity_score = 75
            self.structure_score = 70
            self.concept_coverage = 60
            self.eye_contact_score = 90
            self.speech_pace_score = 90
            self.pause_control_score = 90
            self.face_presence_score = 95
            self.expression_engagement_score = 90
            self.answer = "answer"
            self.missing_concepts = []
            self.matched_concepts = ["process"]
            self.feedback = []
            self.star_analysis = {}
            self.evaluation_status = "evaluated"
            self.question = FakeQuestion()

    class FakeSession:
        id = 1
        domain = "software-engineering"
        difficulty = "easy"
        adaptation_history = []
        answers = [FakeAnswer(1, 50, 95)]

    report = build_report(FakeSession())
    # Content average is 50; near-perfect client confidence must not raise it.
    assert report["score"] == 50, report["score"]
    assert report["confidenceAnalysis"]["available"] is True
    assert "not independently verified" in report["confidenceAnalysis"]["note"]
    # Delivery metrics are still reported, just not blended.
    assert report["confidenceAnalysis"]["confidenceScore"] == 95
