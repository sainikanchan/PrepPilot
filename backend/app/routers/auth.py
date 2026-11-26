import hashlib
import secrets
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session

from ..config import (
    IS_PRODUCTION,
    LOGIN_RATE_LIMIT,
    LOGIN_RATE_WINDOW_SECONDS,
    PASSWORD_RESET_TTL_MINUTES,
    REGISTER_RATE_LIMIT,
    REGISTER_RATE_WINDOW_SECONDS,
    SMTP_HOST,
)
from ..database import get_db
from ..models import PasswordResetToken, User
from ..rate_limit import SlidingWindowLimiter
from ..schemas import AuthResponse, LoginRequest, RegisterRequest, UserOut
from ..security import create_access_token, get_current_user, hash_password, verify_password
from ..services import email_service

router = APIRouter()

# Failed logins per (IP + email) within the window; successes reset the key.
_login_limiter = SlidingWindowLimiter(LOGIN_RATE_LIMIT, LOGIN_RATE_WINDOW_SECONDS)
# Forgot-password requests per IP (prevents token-spam / mail-bombing).
_forgot_limiter = SlidingWindowLimiter(10, 300)
# Signups per IP (prevents bulk bot-account creation). Successful
# registrations reset the key so one person can create a few accounts
# in a row; only sustained volume is blocked.
_register_limiter = SlidingWindowLimiter(REGISTER_RATE_LIMIT, REGISTER_RATE_WINDOW_SECONDS)


def user_out(u): return UserOut(id=u.id, name=u.name, email=u.email)


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=20, max_length=200)
    password: str = Field(min_length=6, max_length=128)


@router.post('/register', response_model=AuthResponse, status_code=201)
def register(p: RegisterRequest, request: Request, db: Session = Depends(get_db)):
    ip = request.client.host if request.client else "unknown"
    if not _register_limiter.allowed(ip):
        raise HTTPException(429, 'Too many signups from this address. Try again later.')
    # Count every attempt (success or duplicate): bulk-created *valid*
    # accounts are the abuse we are blocking, so successes must not reset.
    _register_limiter.record_attempt(ip)
    if db.query(User).filter(User.email == p.email.lower()).first():
        raise HTTPException(409, 'Email already registered')
    u = User(name=p.name.strip(), email=p.email.lower(), password_hash=hash_password(p.password))
    db.add(u); db.commit(); db.refresh(u)
    return {'token': create_access_token(u.id, u.token_version or 0), 'user': user_out(u)}


@router.post('/login', response_model=AuthResponse)
def login(p: LoginRequest, request: Request, db: Session = Depends(get_db)):
    ip = request.client.host if request.client else "unknown"
    key = f"{ip}:{p.email.lower()}"
    if not _login_limiter.allowed(key):
        raise HTTPException(429, "Too many failed login attempts. Please try again later.")
    u = db.query(User).filter(User.email == p.email.lower()).first()
    if not u or not verify_password(p.password, u.password_hash):
        _login_limiter.record_failure(key)
        raise HTTPException(401, 'Invalid email or password')
    _login_limiter.reset(key)
    return {'token': create_access_token(u.id, u.token_version or 0), 'user': user_out(u)}


@router.post('/logout')
def logout(user=Depends(get_current_user), db: Session = Depends(get_db)):
    """Revoke every outstanding token for this user."""
    user.token_version = (user.token_version or 0) + 1
    db.commit()
    return {"status": "logged_out"}


@router.post('/forgot-password', status_code=202)
def forgot_password(p: ForgotPasswordRequest, request: Request, db: Session = Depends(get_db)):
    """Always 202: reveals nothing about whether the account exists."""
    ip = request.client.host if request.client else "unknown"
    if not _forgot_limiter.allowed(ip):
        raise HTTPException(429, "Too many reset requests. Please try again later.")
    _forgot_limiter.record_failure(ip)
    u = db.query(User).filter(User.email == p.email.lower()).first()
    if u:
        raw_token = secrets.token_urlsafe(32)
        db.add(PasswordResetToken(
            user_id=u.id,
            token_hash=hashlib.sha256(raw_token.encode()).hexdigest(),
            expires_at=datetime.utcnow() + timedelta(minutes=PASSWORD_RESET_TTL_MINUTES),
        ))
        db.commit()
        email_service.send_password_reset(u.email, raw_token)
    # Dev convenience when SMTP is unconfigured: return the token directly.
    # validate_config() forbids this configuration in production.
    response = {"status": "accepted"}
    if not IS_PRODUCTION and not SMTP_HOST and u:
        response["devResetToken"] = raw_token
    return response


@router.post('/reset-password', response_model=AuthResponse)
def reset_password(p: ResetPasswordRequest, db: Session = Depends(get_db)):
    token_hash = hashlib.sha256(p.token.encode()).hexdigest()
    row = db.query(PasswordResetToken).filter(
        PasswordResetToken.token_hash == token_hash,
        PasswordResetToken.used_at.is_(None),
    ).first()
    if not row or row.expires_at < datetime.utcnow():
        raise HTTPException(400, "Invalid or expired reset token")
    user = db.get(User, row.user_id)
    if not user:
        raise HTTPException(400, "Invalid or expired reset token")
    user.password_hash = hash_password(p.password)
    # Invalidate the token and every outstanding session.
    row.used_at = datetime.utcnow()
    user.token_version = (user.token_version or 0) + 1
    db.commit()
    db.refresh(user)
    return {'token': create_access_token(user.id, user.token_version), 'user': user_out(user)}


@router.get('/me', response_model=UserOut)
def me(u=Depends(get_current_user)): return user_out(u)
