"""Password reset: single-use emailed tokens (SPEC §7)."""

import secrets
from dataclasses import dataclass
from datetime import timedelta

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.config import settings
from app.models.login_attempt import LoginAttempt
from app.models.password_reset_token import PasswordResetToken
from app.services import auth, email

TOKEN_TTL = timedelta(minutes=30)
HOURLY_LIMIT = 3
DAILY_LIMIT = 5
# Across all accounts. Not serialised between users (the lock is per user), so it is a soft cap.
TOTAL_DAILY_LIMIT = 100
HOUR = timedelta(hours=1)
DAY = timedelta(hours=24)


@dataclass(frozen=True)
class ResetMail:
    to: str
    link: str


def _count(session: Session, *where) -> int:
    query = select(func.count()).select_from(PasswordResetToken).where(*where)
    return session.scalar(query) or 0


def create_reset(session: Session, address: str) -> ResetMail | None:
    """Store a new token and return the mail to send; None when nothing should be sent. Commits."""
    found = auth.get_user_by_email(session, address)
    if found is None or not found.is_active:
        return None
    user = auth.lock_user(session, found.id)
    if user is None or not user.is_active:
        session.rollback()
        return None
    now = auth._now()
    mine = PasswordResetToken.user_id == user.id
    session.execute(
        delete(PasswordResetToken).where(mine, PasswordResetToken.created_at < now - DAY)
    )
    if (
        _count(session, mine, PasswordResetToken.created_at >= now - HOUR) >= HOURLY_LIMIT
        or _count(session, mine, PasswordResetToken.created_at >= now - DAY) >= DAILY_LIMIT
        or _count(session, PasswordResetToken.created_at >= now - DAY) >= TOTAL_DAILY_LIMIT
    ):
        session.commit()
        return None
    token = secrets.token_urlsafe(32)
    session.add(
        PasswordResetToken(
            user_id=user.id,
            token_hash=auth._hash_token(token),
            expires_at=now + TOKEN_TTL,
            created_at=now,
        )
    )
    to = user.email
    session.commit()
    base = (settings.web_base_url or "").rstrip("/")
    return ResetMail(to=to, link=f"{base}/reset-password#token={token}")


def reset_password(session: Session, token: str, password: str) -> str | None:
    """Spend the token and set the password, in one transaction.

    Returns the account's email, or None when the link is invalid, expired or used.
    """
    lookup = select(PasswordResetToken).where(
        PasswordResetToken.token_hash == auth._hash_token(token)
    )
    row = session.scalar(lookup)
    if row is None:
        return None
    user = auth.lock_user(session, row.user_id)
    # Read the token again under the lock: another reset may have spent it meanwhile.
    row = session.scalar(lookup.execution_options(populate_existing=True))
    now = auth._now()
    if (
        user is None
        or not user.is_active
        or row is None
        or row.used_at is not None
        or auth._aware(row.expires_at) <= now
    ):
        session.rollback()
        return None
    auth.set_new_password(session, user, password, now)
    address = user.email
    # Failed attempts only: this lifts the 15-minute login lockout.
    session.execute(
        delete(LoginAttempt).where(
            LoginAttempt.email == address, LoginAttempt.succeeded.is_(False)
        )
    )
    session.commit()
    return address


def send_reset_link(to: str, link: str) -> None:
    email.send(
        to,
        "Reset your password",
        "Someone asked to reset the password of your Wealth Tracker account.\n\n"
        f"Set a new password here (the link works once and expires in 30 minutes):\n{link}\n\n"
        "If this wasn't you, ignore this email. Your password has not changed.\n",
    )


def send_changed_notice(to: str) -> None:
    email.send(
        to,
        "Your password was changed",
        "The password of your Wealth Tracker account was changed and all devices were "
        "signed out.\n\n"
        'If this wasn\'t you, use "Forgot password?" on the login page to set a new one, '
        "and check that your email account is secure.\n",
    )
