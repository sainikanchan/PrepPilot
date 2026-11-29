from datetime import datetime, timedelta, timezone
import hashlib, hmac, secrets
import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from .config import JWT_SECRET, JWT_ALGORITHM, TOKEN_EXPIRE_MINUTES
from .database import get_db
from .models import User

bearer = HTTPBearer()

def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 120000)
    return salt.hex() + ":" + digest.hex()

def verify_password(password: str, stored: str) -> bool:
    try:
        salt_hex, digest_hex = stored.split(":", 1)
        digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt_hex), 120000)
        return hmac.compare_digest(digest.hex(), digest_hex)
    except Exception:
        return False

def create_access_token(user_id: int, token_version: int = 0) -> str:
    exp = datetime.now(timezone.utc) + timedelta(minutes=TOKEN_EXPIRE_MINUTES)
    return jwt.encode(
        {"sub": str(user_id), "exp": exp, "ver": token_version},
        JWT_SECRET,
        algorithm=JWT_ALGORITHM,
    )

def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(bearer), db: Session = Depends(get_db)):
    try:
        payload = jwt.decode(credentials.credentials, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user = db.get(User, int(payload["sub"]))
        # Revocation: tokens minted before a logout/password reset are rejected.
        if user is not None and payload.get("ver", 0) != (user.token_version or 0):
            user = None
    except Exception:
        user = None
    if user is None:
        # Fallback: a Neon Auth (Managed Better Auth) session token. Local
        # JWT auth stays authoritative; Neon Auth is only consulted when the
        # bearer is not one of ours, and it never overrides a valid local user.
        from .services import neon_auth

        try:
            neon_identity = neon_auth.validate_session(credentials.credentials)
        except Exception:  # Neon Auth outage must never break local auth
            neon_identity = None
        if neon_identity:
            try:
                user = neon_auth.link_local_user(db, neon_identity)
            except Exception:  # provisioning failure -> normal 401 path
                user = None
    if not user:
        raise HTTPException(401, "Invalid or expired token")
    return user
