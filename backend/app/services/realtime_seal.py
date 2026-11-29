"""Neon Realtime: seal live-query capabilities in Python.

Ports the JS SDK's server-side issuer (@neon/realtime/server `seal()`):

  * secret      `nrt_live_1<base64url(32-byte key)>` (NEON_REALTIME_SECRET)
  * claims      {v:2, aud:"realtime-proxy", database, error_details, issuer,
                 query_fingerprint, sql, parameters[], iat, exp(+60s)}
  * fingerprint SHA-256("neon-live-query-fingerprint-v1\\0" +
                 utf8(JSON({sql, parameters:[{type_oid, value}]})))  hex
  * capability  Compact JWE: header {"alg":"dir","enc":"A256GCM","v":2},
                 AES-256-GCM with the raw key, AAD = encoded header,
                 empty encrypted-key part:
                 header..iv.ciphertext.tag  (base64url, no padding)

Anything holding the capability can run *exactly* that query until it expires,
so caller-specific restrictions must be baked into the SQL/parameters here —
this module is the only place that builds them.
"""

import base64
import hashlib
import json
import time
from urllib.parse import urlparse

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from ..config import DATABASE_URL, NEON_REALTIME_SECRET

SECRET_PREFIX = "nrt_live_1"
KEY_BYTES = 32
IV_BYTES = 12
TAG_BYTES = 16
CAPABILITY_TTL_SECONDS = 60
FINGERPRINT_DOMAIN = b"neon-live-query-fingerprint-v1\x00"


def _b64u(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64u_decode(value: str) -> bytes:
    pad = "=" * (-len(value) % 4)
    return base64.urlsafe_b64decode(value + pad)


def _utf8_b64u(value) -> str:
    return _b64u(str(value).encode("utf-8"))


def parse_secret(secret: str) -> bytes:
    if not secret or not secret.startswith(SECRET_PREFIX):
        raise ValueError("Invalid Realtime secret")
    key = _b64u_decode(secret[len(SECRET_PREFIX):])
    if len(key) != KEY_BYTES or _b64u(key) != secret[len(SECRET_PREFIX):]:
        raise ValueError("Invalid Realtime secret")
    return key


def database_name() -> str:
    """Database embedded in each capability (URL path of DATABASE_URL)."""
    name = urlparse(DATABASE_URL).path.lstrip("/")
    return name or "neondb"


def query_fingerprint(sql: str, parameters: list) -> str:
    canonical = {
        "sql": sql,
        "parameters": [
            {
                "type_oid": int(p.get("type_oid", 0)),
                "value": None if p.get("value") is None else _utf8_b64u(p["value"]),
            }
            for p in parameters
        ],
    }
    payload = FINGERPRINT_DOMAIN + json.dumps(
        canonical, separators=(",", ":")
    ).encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


def seal(sql: str, parameters: list, source: str = "raw_sql") -> dict:
    """Encrypt a read-only SQL query into a short-lived bearer capability."""
    if not NEON_REALTIME_SECRET:
        raise RuntimeError("NEON_REALTIME_SECRET is not configured")
    key = parse_secret(NEON_REALTIME_SECRET)
    now = int(time.time())
    claims = {
        "v": 2,
        "aud": "realtime-proxy",
        "database": database_name(),
        "error_details": "safe",
        "issuer": {"sdk": "javascript", "release_line": "0.2", "query_source": source},
        "query_fingerprint": query_fingerprint(sql, parameters),
        "sql": sql,
        "parameters": [
            {
                "type_oid": int(p.get("type_oid", 0)),
                "value": None if p.get("value") is None else _utf8_b64u(p["value"]),
            }
            for p in parameters
        ],
        "iat": now,
        "exp": now + CAPABILITY_TTL_SECONDS,
    }
    header = {"alg": "dir", "enc": "A256GCM", "v": 2}
    encoded_header = _b64u(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    iv = _random_bytes(IV_BYTES)
    ciphertext = AESGCM(key).encrypt(
        iv,
        json.dumps(claims, separators=(",", ":")).encode("utf-8"),
        encoded_header.encode("ascii"),
    )
    ct, tag = ciphertext[:-TAG_BYTES], ciphertext[-TAG_BYTES:]
    capability = ".".join([encoded_header, "", _b64u(iv), _b64u(ct), _b64u(tag)])
    return {
        "capability": capability,
        "queryFingerprint": claims["query_fingerprint"],
        "expiresAt": claims["exp"] * 1000,
    }


def _random_bytes(n: int) -> bytes:
    import os

    return os.urandom(n)


def seal_session_count(user_id: int) -> dict:
    """Seal the caller's *own* live interview-session count.

    The user id is passed as a bound parameter so a sealed capability can only
    ever read this user's rows — the SQL is built server-side after auth.
    """
    return seal(
        "select count(*) as session_count from interview_sessions where user_id = $1",
        [{"type_oid": 0, "value": str(int(user_id))}],
    )


def _decode_for_test(capability: str) -> dict:
    """Decrypt a capability and return its claims (verification helper).

    Uses the same AES-256-GCM/AAD construction as `seal`; tests use it to
    assert the claims bound into an issued capability.
    """
    key = parse_secret(NEON_REALTIME_SECRET)
    header_b64, _, iv_b64, ct_b64, tag_b64 = capability.split(".")
    iv = _b64u_decode(iv_b64)
    ct = _b64u_decode(ct_b64)
    tag = _b64u_decode(tag_b64)
    plaintext = AESGCM(key).decrypt(iv, ct + tag, header_b64.encode("ascii"))
    return json.loads(plaintext.decode("utf-8"))
