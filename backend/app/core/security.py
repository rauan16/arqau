import secrets
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from typing import Optional
from jose import JWTError, jwt
from passlib.context import CryptContext
from app.config import get_settings
from app.models import VALID_ROLES

settings = get_settings()

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)


def get_password_hash(password: str) -> str:
    """Hash a password without silently truncating it at bcrypt's 72-byte limit."""
    if len(password.encode("utf-8")) > 72:
        raise ValueError("Password must not exceed 72 UTF-8 bytes")
    return pwd_context.hash(password)


@lru_cache
def no_account_hash() -> str:
    """Nobody's password. Checked for an unknown email, so the time taken does not tell who has an account."""
    return get_password_hash(secrets.token_urlsafe(32))


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    now = datetime.now(timezone.utc)
    if expires_delta:
        expire = now + expires_delta
    else:
        expire = now + timedelta(minutes=settings.access_token_expire_minutes)
    to_encode.update({"exp": expire, "iat": now, "iss": settings.jwt_issuer, "aud": settings.jwt_audience})
    encoded_jwt = jwt.encode(to_encode, settings.secret_key, algorithm=settings.algorithm)
    return encoded_jwt


def decode_access_token(token: str) -> Optional[dict]:
    try:
        # First, decode without validation to check for required claims
        unverified_payload = jwt.get_unverified_claims(token)

        # All tokens MUST have both iss and aud claims
        if "iss" not in unverified_payload or "aud" not in unverified_payload:
            return None

        # Validate iss and aud
        payload = jwt.decode(
            token,
            settings.secret_key,
            algorithms=[settings.algorithm],
            issuer=settings.jwt_issuer,
            audience=settings.jwt_audience,
        )
        return payload
    except JWTError:
        return None


# ---------------------------------------------------------------------------
# Refresh token helpers
# ---------------------------------------------------------------------------

import hashlib
import secrets


def generate_refresh_token() -> str:
    """Return a cryptographically random plaintext refresh token."""
    return secrets.token_urlsafe(48)


def hash_refresh_token(token: str) -> str:
    """Return the SHA-256 digest of a plaintext refresh token."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def create_refresh_token(user_id: str, expires_delta: Optional[timedelta] = None) -> tuple[str, str, datetime]:
    """Return (plaintext_token, token_hash, expires_at).

    All datetimes are naive UTC to stay consistent with the rest of the
    codebase (models use datetime.utcnow).
    """
    plaintext = generate_refresh_token()
    token_hash = hash_refresh_token(plaintext)
    if expires_delta:
        expires_at = datetime.utcnow() + expires_delta
    else:
        expires_at = datetime.utcnow() + timedelta(days=settings.refresh_token_expire_days)
    return plaintext, token_hash, expires_at


def make_family_id() -> str:
    return secrets.token_urlsafe(24)


def role_from_user(user) -> str:
    """Safe role resolution. Legacy users without an explicit role map to employee."""
    role = getattr(user, "role", None)
    if role in VALID_ROLES:
        return role
    return "employee"