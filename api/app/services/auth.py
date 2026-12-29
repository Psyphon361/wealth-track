"""Authentication core: JWT access tokens and rotating refresh tokens."""

import hashlib
import re
import secrets
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

import jwt
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.config import settings
from app.models.refresh_token import RefreshToken
from app.models.user import User

ACCESS_TTL = timedelta(minutes=15)
REFRESH_TTL = timedelta(days=30)
REFRESH_REUSE_GRACE = timedelta(seconds=60)

EMAIL_MAX = 320
INVALID_EMAIL = "Enter a valid email address"

JWT_ALGORITHM = "HS256"

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s.]+(\.[^@\s.]+)+$")


class AuthConfigError(RuntimeError):
    """JWT_SECRET is not configured."""


@dataclass(frozen=True)
class TokenPair:
    access_token: str
    access_expires_at: datetime
    refresh_token: str
    refresh_expires_at: datetime


def _now() -> datetime:
    return datetime.now(UTC)


def _aware(value: datetime) -> datetime:
    """SQLite drops tzinfo; treat stored naive datetimes as UTC."""
    return value if value.tzinfo else value.replace(tzinfo=UTC)


# --- validation -----------------------------------------------------------------------------


def normalise_email(email: str) -> str:
    return email.strip().lower()


def is_valid_email(email: str) -> bool:
    return len(email) <= EMAIL_MAX and bool(_EMAIL_RE.match(email))


# --- access tokens --------------------------------------------------------------------------


def _secret() -> str:
    if not settings.jwt_secret:
        raise AuthConfigError("JWT_SECRET is not set")
    return settings.jwt_secret


def create_access_token(
    user: User,
    now: datetime | None = None,
    *,
    auth_time: datetime | None = None,
    sid: str | None = None,
) -> tuple[str, datetime]:
    """`auth_time` is when the user signed in (kept across refreshes); `sid` is the token family."""
    issued = now or _now()
    expires = issued + ACCESS_TTL
    claims = {
        "sub": str(user.id),
        "email": user.email,
        "typ": "access",
        "iat": int(issued.timestamp()),
        "exp": int(expires.timestamp()),
    }
    if auth_time is not None:
        claims["auth_time"] = int(auth_time.timestamp())
    if sid is not None:
        claims["sid"] = sid
    return jwt.encode(claims, _secret(), algorithm=JWT_ALGORITHM), expires


def decode_access_token(token: str) -> dict | None:
    """Return the claims, or None if the token is invalid, expired or not an access token."""
    try:
        claims = jwt.decode(
            token,
            _secret(),
            algorithms=[JWT_ALGORITHM],
            options={"require": ["sub", "exp", "iat", "typ"]},
        )
    except jwt.PyJWTError:
        return None
    if claims.get("typ") != "access":
        return None
    return claims


# --- refresh tokens -------------------------------------------------------------------------


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def issue_token_pair(
    session: Session, user: User, family_id: str | None = None, now: datetime | None = None
) -> TokenPair:
    issued = now or _now()
    signed_in = None
    if family_id is not None:
        signed_in = session.scalar(
            select(func.min(RefreshToken.created_at)).where(RefreshToken.family_id == family_id)
        )
    family_id = family_id or str(uuid.uuid4())
    access, access_expires = create_access_token(
        user, issued, auth_time=_aware(signed_in) if signed_in else issued, sid=family_id
    )
    refresh = secrets.token_urlsafe(32)
    refresh_expires = issued + REFRESH_TTL
    session.add(
        RefreshToken(
            user_id=user.id,
            family_id=family_id,
            token_hash=_hash_token(refresh),
            expires_at=refresh_expires,
            created_at=issued,
        )
    )
    session.commit()
    return TokenPair(access, access_expires, refresh, refresh_expires)


def _revoke_family_id(session: Session, family_id: str, now: datetime) -> None:
    session.execute(
        update(RefreshToken)
        .where(RefreshToken.family_id == family_id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=now)
    )
    session.commit()


def rotate_refresh(
    session: Session, token: str, now: datetime | None = None
) -> tuple[User, TokenPair] | None:
    """Exchange a refresh token for a new pair; None means the token is invalid."""
    lookup = select(RefreshToken).where(RefreshToken.token_hash == _hash_token(token))
    row = session.scalar(lookup)
    if row is None:
        return None
    user = lock_user(session, row.user_id)
    if user is None or not user.is_active:
        session.rollback()
        return None
    # Read the token again under the lock: the user's sessions may have been revoked meanwhile.
    row = session.scalar(lookup.execution_options(populate_existing=True))
    moment = now or _now()
    if row is None or row.revoked_at is not None or _aware(row.expires_at) <= moment:
        session.rollback()
        return None
    if row.replaced_at is not None:
        if moment - _aware(row.replaced_at) > REFRESH_REUSE_GRACE:
            # A rotated token came back after the grace window: assume theft, kill the family.
            _revoke_family_id(session, row.family_id, moment)
            return None
        return user, issue_token_pair(session, user, row.family_id, moment)
    row.replaced_at = moment
    return user, issue_token_pair(session, user, row.family_id, moment)


def revoke_family(session: Session, token: str, now: datetime | None = None) -> bool:
    """Revoke every token in the token's family (logout). False if the token is unknown."""
    row = session.scalar(select(RefreshToken).where(RefreshToken.token_hash == _hash_token(token)))
    if row is None:
        return False
    # Under the user lock a racing refresh has either committed its new token or not started.
    lock_user(session, row.user_id)
    _revoke_family_id(session, row.family_id, now or _now())
    return True


def revoke_user_sessions(
    session: Session, user_id: int, now: datetime, keep_family: str | None = None
) -> int:
    """Revoke the user's refresh tokens (except `keep_family`) and return how many. Never commits.

    The caller holds the lock from lock_user and takes `now` after getting it.
    """
    # Includes rotated rows (replaced_at set), so the reuse grace can't mint a new pair.
    query = update(RefreshToken).where(
        RefreshToken.user_id == user_id, RefreshToken.revoked_at.is_(None)
    )
    if keep_family is not None:
        query = query.where(RefreshToken.family_id != keep_family)
    return session.execute(query.values(revoked_at=now)).rowcount


def has_live_session(session: Session, user_id: int, family_id: str) -> bool:
    """False once the family has been logged out or revoked (its access tokens may still be valid)."""
    found = session.scalar(
        select(RefreshToken.id)
        .where(
            RefreshToken.user_id == user_id,
            RefreshToken.family_id == family_id,
            RefreshToken.revoked_at.is_(None),
        )
        .limit(1)
    )
    return found is not None


# --- users ----------------------------------------------------------------------------------


def get_user_by_email(session: Session, email: str) -> User | None:
    return session.scalar(select(User).where(User.email == email))


def lock_user(session: Session, user_id: int) -> User | None:
    """Lock the user row until the transaction ends and return it freshly read.

    Lock order everywhere: the user row first, then its token rows.
    """
    return session.scalar(
        select(User)
        .where(User.id == user_id)
        .with_for_update(of=User, key_share=True)  # FOR NO KEY UPDATE
        .execution_options(populate_existing=True)
    )
