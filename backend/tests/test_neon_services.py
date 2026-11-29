"""Neon service wiring tests: Object Storage, Realtime seal, Functions proxy,
and the Neon Auth identity fallback.

No test reaches the network: storage/auth/functions are monkeypatched and
Realtime sealing is local cryptography (conftest provides a fake secret).
"""

import json

import pytest

from app.routers import functions_router
from app.services import neon_auth, object_storage, realtime_seal


def _register(client, email="neon-wiring@example.com"):
    r = client.post(
        "/api/auth/register",
        json={"name": "Neon Wiring", "email": email, "password": "secret123"},
    )
    assert r.status_code == 201, r.text
    return r.json()["token"]


# ---------------------------------------------------------------- Object Storage


def test_avatar_upload_requires_storage(client):
    token = _register(client, "storage-off@example.com")
    r = client.post(
        "/api/profile/avatar",
        headers={"Authorization": f"Bearer {token}"},
        files={"file": ("a.png", b"\x89PNG\r\n\x1a\n", "image/png")},
    )
    # conftest blanks the AWS vars -> storage_configured() is False.
    assert r.status_code == 503


def test_avatar_upload_and_presign(client, monkeypatch):
    token = _register(client, "storage-on@example.com")
    uploaded = {}

    def fake_upload(user_id, data, content_type):
        uploaded.update(user_id=user_id, size=len(data), content_type=content_type)
        return f"avatars/{user_id}/deadbeef.png"

    monkeypatch.setattr(object_storage, "storage_configured", lambda: True)
    monkeypatch.setattr(object_storage, "upload_avatar", fake_upload)
    monkeypatch.setattr(
        object_storage, "presign_get",
        lambda key, expires=3600: f"https://storage.example/{key}?sig=fake",
    )

    headers = {"Authorization": f"Bearer {token}"}
    r = client.post(
        "/api/profile/avatar",
        headers=headers,
        files={"file": ("me.png", b"\x89PNG\r\n\x1a\n0000", "image/png")},
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["avatar_key"] == "avatars/1/deadbeef.png" or body["avatar_key"].startswith("avatars/")
    assert body["url"].startswith("https://storage.example/")
    assert uploaded["size"] == 12

    # The key round-trips through the profile, and GET returns a fresh URL.
    profile = client.get("/api/profile", headers=headers).json()
    assert profile.get("avatar_key") == body["avatar_key"]
    r = client.get("/api/profile/avatar", headers=headers)
    assert r.status_code == 200
    assert r.json()["avatar_key"] == body["avatar_key"]


def test_avatar_rejects_non_images(client, monkeypatch):
    token = _register(client, "storage-type@example.com")
    monkeypatch.setattr(object_storage, "storage_configured", lambda: True)
    r = client.post(
        "/api/profile/avatar",
        headers={"Authorization": f"Bearer {token}"},
        files={"file": ("x.pdf", b"%PDF-1.4", "application/pdf")},
    )
    assert r.status_code == 400


# --------------------------------------------------------------------- Realtime


def test_realtime_capability_seals_user_scoped_query(client):
    token = _register(client, "realtime@example.com")
    r = client.post("/api/realtime/capability", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200, r.text
    body = r.json()

    header = body["capability"].split(".")[0]
    import base64

    padded = header + "=" * (-len(header) % 4)
    assert json.loads(base64.urlsafe_b64decode(padded)) == {
        "alg": "dir", "enc": "A256GCM", "v": 2,
    }
    # 5-part compact JWE with the empty encrypted-key section, as the JS
    # SDK's issuer emits: header..iv.ciphertext.tag
    parts = body["capability"].split(".")
    assert len(parts) == 5 and parts[1] == ""
    assert len(body["queryFingerprint"]) == 64  # SHA-256 hex
    assert body["expiresAt"] > 0
    assert body["url"].startswith("wss://")


def test_realtime_seal_bound_to_calling_user():
    """The sealed SQL carries the caller's id as a bound parameter."""
    sealed = realtime_seal.seal_session_count(42)
    claims = realtime_seal._decode_for_test(sealed["capability"])
    assert claims["aud"] == "realtime-proxy"
    assert claims["database"]  # branch database name from DATABASE_URL
    assert "user_id = $1" in claims["sql"]
    assert claims["parameters"][0]["value"] == "NDI"  # base64url("42"), no padding
    assert claims["exp"] - claims["iat"] == realtime_seal.CAPABILITY_TTL_SECONDS


def test_realtime_rejects_bad_secret(monkeypatch):
    from app.services import realtime_seal as rs

    monkeypatch.setattr(rs, "NEON_REALTIME_SECRET", "not-a-realtime-secret")
    with pytest.raises(ValueError):
        rs.seal("select 1", [])


# --------------------------------------------------------------------- Functions


def test_functions_stats_proxy(client, monkeypatch):
    token = _register(client, "functions@example.com")
    monkeypatch.setattr(functions_router, "NEON_BRANCH_ID", "br-test123")
    monkeypatch.setattr(functions_router, "NEON_FUNCTION_HOST_SUFFIX", ".compute.example")

    class FakeResponse:
        status_code = 200
        def json(self):
            return {"branch": "production", "users": 3, "questions": 97}

    monkeypatch.setattr(functions_router.httpx, "get", lambda url, timeout: FakeResponse())
    r = client.get(
        "/api/functions/stats",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["function"] == "stats"
    assert body["users"] == 3
    assert body["invoked_url"] == "https://br-test123-stats.compute.example"


def test_functions_requires_auth_and_config(client):
    # No auth header -> HTTPBearer returns 403 before reaching the route.
    assert client.get("/api/functions/stats").status_code == 403
    token = _register(client, "functions-off@example.com")
    # conftest blanks NEON_BRANCH_ID -> 503.
    r = client.get(
        "/api/functions/stats",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert r.status_code == 503


# ---------------------------------------------------------------------- Neon Auth


def test_invalid_token_still_401_when_neon_auth_unavailable(client):
    r = client.get("/api/profile", headers={"Authorization": "Bearer garbage.token.here"})
    assert r.status_code == 401


def test_neon_auth_token_links_local_user(client, monkeypatch):
    """A valid Neon Auth session token authenticates and auto-provisions."""
    monkeypatch.setattr(
        neon_auth,
        "validate_session",
        lambda token: {"email": "neon-auth-user@example.com", "name": "Neon Auth User"}
        if token == "neon-auth-session-token"
        else None,
    )
    r = client.get(
        "/api/profile",
        headers={"Authorization": "Bearer neon-auth-session-token"},
    )
    assert r.status_code == 200, r.text
    profile = r.json()
    assert profile["email"] == "neon-auth-user@example.com"
    assert profile["name"] == "Neon Auth User"

    # Second call reuses the provisioned local user (no duplicate row).
    r2 = client.get(
        "/api/profile",
        headers={"Authorization": "Bearer neon-auth-session-token"},
    )
    assert r2.json()["id"] == profile["id"]


def test_neon_auth_failed_validation_returns_401(client, monkeypatch):
    monkeypatch.setattr(neon_auth, "validate_session", lambda token: None)
    r = client.get("/api/profile", headers={"Authorization": "Bearer revoked-token"})
    assert r.status_code == 401


def test_local_jwt_is_not_disturbed_by_neon_auth_fallback(client, monkeypatch):
    """Local auth keeps working even if Neon Auth validation blows up."""
    token = _register(client, "local-jwt@example.com")

    def explode(token):
        raise RuntimeError("neon auth down")

    monkeypatch.setattr(neon_auth, "validate_session", explode)
    r = client.get("/api/profile", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200

    # ...and a non-local token still gets a clean 401, not a 500.
    r2 = client.get("/api/profile", headers={"Authorization": "Bearer not-a-jwt"})
    assert r2.status_code == 401
