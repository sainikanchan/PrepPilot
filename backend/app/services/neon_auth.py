"""Neon Auth (Managed Better Auth) as an *additional* verified identity source.

PrepPilot keeps its own JWT auth — Neon Auth does not replace it. This module
lets a Neon Auth session token (issued by NEON_AUTH_BASE_URL) authenticate to
existing endpoints: the token is validated against Neon Auth's session
endpoint, and the verified email is linked to a local user (auto-provisioned
on first use).

Failures are non-fatal by design: any error here returns None so the caller
falls through to the normal 401 path without leaking Neon Auth details.
"""

import hashlib
import logging
import time

import httpx

from ..config import NEON_AUTH_BASE_URL

logger = logging.getLogger("preppilot")

# (token_sha256, expires_at) -> user dict from Neon Auth; small TTL keeps the
# hot path off the network without letting a revoked session live long.
_CACHE_TTL_SECONDS = 30
_cache: dict[str, tuple[float, dict]] = {}
_CACHE_MAX = 256


def configured() -> bool:
    return bool(NEON_AUTH_BASE_URL)


def validate_session(token: str) -> dict | None:
    """Return Neon Auth's user record for `token`, or None if invalid.

    Neon Auth is Better Auth based: `Authorization: Bearer <token>` against
    `<base>/get-session` returns {session, user} or null.
    """
    if not configured() or not token:
        return None
    cache_key = hashlib.sha256(token.encode()).hexdigest()
    now = time.monotonic()
    hit = _cache.get(cache_key)
    if hit and hit[0] > now:
        return hit[1]
    try:
        response = httpx.get(
            f"{NEON_AUTH_BASE_URL}/get-session",
            headers={"Authorization": f"Bearer {token}"},
            timeout=5.0,
        )
        if response.status_code != 200:
            return None
        payload = response.json() or {}
        user = payload.get("user") if isinstance(payload, dict) else None
        if not isinstance(user, dict) or not user.get("email"):
            return None
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning("Neon Auth session validation failed: %s", type(exc).__name__)
        return None
    if len(_cache) >= _CACHE_MAX:
        _cache.clear()
    _cache[cache_key] = (now + _CACHE_TTL_SECONDS, user)
    return user


def link_local_user(db, neon_user: dict):
    """Find (or auto-provision) the local user for a Neon Auth identity."""
    from ..models import User
    import secrets

    email = neon_user["email"].strip().lower()
    user = db.query(User).filter(User.email == email).first()
    if user is None:
        user = User(
            email=email,
            name=(neon_user.get("name") or email.split("@")[0])[:120],
            # The user never uses this password locally (Neon Auth owns the
            # credentials); random 64-hex makes it unguessable.
            password_hash=secrets.token_hex(32),
            token_version=0,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    return user
