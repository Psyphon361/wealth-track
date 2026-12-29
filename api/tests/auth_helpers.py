"""Create test users and sign them in by issuing tokens directly (no sign-in route involved)."""

from typing import Any

from sqlalchemy import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.models.user import User
from app.services import auth


def create_user(session: Session, email: str, **fields: Any) -> User:
    """Create and commit a user."""
    user = User(email=email, **fields)
    session.add(user)
    session.commit()
    return user


def bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def sign_in(engine: Engine, email: str, **fields: Any) -> tuple[User, auth.TokenPair]:
    """A new user with a session. Needs settings.jwt_secret (the `auth_settings` fixture)."""
    with sessionmaker(bind=engine, expire_on_commit=False)() as session:
        user = create_user(session, email, **fields)
        return user, auth.issue_token_pair(session, user)
