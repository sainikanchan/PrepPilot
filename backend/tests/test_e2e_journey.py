"""End-to-end journey test: the complete user story in one pass.

register -> login -> start interview -> answer every question ->
complete -> report -> history -> latest -> cross-user isolation.

This is the flow a real user performs; it exercises the API contract
end-to-end (auth, session lifecycle, NLP evaluation, report building)
exactly as the frontend drives it. Runs against SQLite by default and
against Postgres via PREPPILOT_TEST_DATABASE_URL.
"""

from conftest import auth_headers, register


def _strong_answer(i: int) -> str:
    """Substantive, on-topic answer text (varied so repeats don't collide)."""
    return (
        f"A solid answer covers the core idea directly. Answer {i}: "
        "a stack is LIFO with push and pop operations, while a queue is FIFO "
        "with enqueue and dequeue. Hash maps resolve collisions with chaining "
        "or open addressing, trading memory for constant-time lookup on average."
    )


def test_full_journey_register_to_report(client):
    # --- 1. Signup -----------------------------------------------------
    email = "journey-user@example.com"
    r = client.post(
        "/api/auth/register",
        json={"name": "Journey User", "email": email, "password": "journey-pass-1"},
    )
    assert r.status_code == 201, r.text
    token = r.json()["token"]
    h = auth_headers(token)
    assert r.json()["user"]["email"] == email

    # Duplicate signup is refused.
    r = client.post(
        "/api/auth/register",
        json={"name": "Journey User", "email": email, "password": "journey-pass-1"},
    )
    assert r.status_code == 409

    # --- 2. Fresh login works with the same credentials ---------------
    r = client.post(
        "/api/auth/login", json={"email": email, "password": "journey-pass-1"}
    )
    assert r.status_code == 200, r.text
    h = auth_headers(r.json()["token"])

    # Wrong password is refused.
    r = client.post(
        "/api/auth/login", json={"email": email, "password": "wrong-password"}
    )
    assert r.status_code == 401

    # --- 3. Start an interview ----------------------------------------
    r = client.post(
        "/api/interviews/start",
        headers=h,
        json={"domain": "software-engineering", "difficulty": "easy", "questionCount": 3},
    )
    assert r.status_code == 200, r.text
    session = r.json()
    session_id = session["sessionId"]
    assert len(session["questions"]) == 3

    # A second concurrent session is refused.
    r = client.post(
        "/api/interviews/start",
        headers=h,
        json={"domain": "data-science", "difficulty": "easy", "questionCount": 3},
    )
    assert r.status_code == 409

    # --- 4. Answer every question, advancing between them --------------
    for i in range(3):
        r = client.post(
            "/api/interviews/answer",
            headers=h,
            json={"answer": _strong_answer(i), "durationSeconds": 42, "wordCount": 40},
        )
        assert r.status_code == 200, r.text
        analysis = r.json()["analysis"]
        assert analysis["evaluationStatus"] == "evaluated"
        assert 0 <= analysis["score"] <= 100
        # The scoring fix: a substantive on-topic answer must not be
        # graded as insufficient.
        assert analysis["score"] > 20, analysis["score"]

        if i < 2:
            r = client.post("/api/interviews/next", headers=h)
            assert r.status_code == 200, r.text
            assert r.json()["session"]["sessionId"] == session_id

    # --- 5. Complete -> report ----------------------------------------
    r = client.post("/api/interviews/complete", headers=h)
    assert r.status_code == 200, r.text
    report = r.json()
    assert report["sessionId"] == session_id
    assert 0 <= report["score"] <= 100
    assert report["score"] > 20, report["score"]  # honest, not inflated to 0
    assert report["answerAnalysis"]["answersEvaluated"] == 3
    assert len(report["answerAnalysis"]["details"]) == 3
    for detail in report["answerAnalysis"]["details"]:
        assert 0 <= detail["score"] <= 100
        assert detail["feedback"], "every answer must carry feedback"

    # The completed session is gone from the active slot (/current returns
    # a null session rather than 404 by contract).
    r = client.get("/api/interviews/current", headers=h)
    assert r.status_code == 200
    assert r.json()["session"] is None

    # --- 6. Report by id, latest, and history -------------------------
    r = client.get(f"/api/reports/{session_id}", headers=h)
    assert r.status_code == 200
    assert r.json()["sessionId"] == session_id

    r = client.get("/api/reports/latest", headers=h)
    assert r.status_code == 200
    assert r.json()["sessionId"] == session_id

    r = client.get("/api/reports/history", headers=h)
    assert r.status_code == 200
    history = r.json()
    assert history["completedInterviews"] >= 1
    assert any(item["sessionId"] == session_id for item in history["all"])

    # --- 7. Cross-user isolation --------------------------------------
    other = register(client, "Journey Other", "journey-other@example.com")
    oh = auth_headers(other["token"])

    # Other user cannot read this report...
    r = client.get(f"/api/reports/{session_id}", headers=oh)
    assert r.status_code == 404
    # ...and their history does not contain it.
    r = client.get("/api/reports/history", headers=oh)
    assert r.status_code == 200
    assert not any(item["sessionId"] == session_id for item in r.json()["all"])
    # ...and they have no "latest" report at all.
    r = client.get("/api/reports/latest", headers=oh)
    assert r.status_code == 404

    # --- 8. Logout revokes the token ----------------------------------
    r = client.post("/api/auth/logout", headers=h)
    assert r.status_code == 200
    r = client.get("/api/reports/latest", headers=h)
    assert r.status_code == 401


def test_password_reset_journey(client):
    """forgot -> reset token -> reset -> login with new password."""
    email = "reset-journey@example.com"
    register(client, "Reset Journey", email, "original-pass-1")

    r = client.post("/api/auth/forgot-password", json={"email": email})
    assert r.status_code == 202, r.text
    body = r.json()
    assert body["status"] == "accepted"
    # The token is stored hashed; in dev (no SMTP) the endpoint returns it
    # directly. validate_config() forbids that fallback in production, and
    # tests never configure SMTP, so this path is the supported test route.
    assert "devResetToken" in body, "expected dev-only token echo without SMTP"
    token = body["devResetToken"]
    assert len(token) >= 32, "reset token must be high-entropy"

    # Response must not leak whether the account exists (always 202).
    r = client.post("/api/auth/forgot-password", json={"email": "nobody@example.com"})
    assert r.status_code == 202
    assert "devResetToken" not in r.json()

    r = client.post(
        "/api/auth/reset-password", json={"token": token, "password": "brand-new-pass-2"}
    )
    assert r.status_code == 200, r.text

    # Old password no longer works; new one does.
    r = client.post("/api/auth/login", json={"email": email, "password": "original-pass-1"})
    assert r.status_code == 401
    r = client.post("/api/auth/login", json={"email": email, "password": "brand-new-pass-2"})
    assert r.status_code == 200

    # Token is single-use: replaying it fails.
    r = client.post(
        "/api/auth/reset-password", json={"token": token, "password": "third-pass-3"}
    )
    assert r.status_code in (400, 401, 404, 410)
