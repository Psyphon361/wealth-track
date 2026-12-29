"""User admin CLI: `python -m app.jobs.users create|deactivate|list|revoke-sessions|issue-session`."""

import argparse
import os
import sys
from datetime import UTC, datetime
from urllib.parse import urlsplit

from sqlalchemy import func, select

from app.config import settings
from app.db import SessionLocal, get_engine
from app.models.passkey import Passkey
from app.models.user import User
from app.services import auth

TEST_EMAIL_SUFFIX = "@example.test"
LOCAL_HOSTS = ("localhost", "127.0.0.1")


def _email(raw: str) -> str:
    email = auth.normalise_email(raw)
    if not auth.is_valid_email(email):
        sys.exit(auth.INVALID_EMAIL)
    return email


def create(email: str) -> None:
    email = _email(email)
    with SessionLocal() as session:
        if auth.get_user_by_email(session, email) is not None:
            sys.exit(f"User {email} already exists")
        session.add(User(email=email))
        session.commit()
    print(f"Created {email}")


def deactivate(email: str) -> None:
    email = _email(email)
    with SessionLocal() as session:
        user = auth.get_user_by_email(session, email)
        if user is None:
            sys.exit(f"No user {email}")
        user.is_active = False
        session.commit()
    print(f"Deactivated {email}")


def list_users() -> None:
    with SessionLocal() as session:
        passkeys = dict(
            session.execute(select(Passkey.user_id, func.count()).group_by(Passkey.user_id)).all()
        )
        for user in session.scalars(select(User).order_by(User.id)):
            state = "active" if user.is_active else "inactive"
            google = "yes" if user.google_sub else "no"
            print(
                f"{user.id}\t{user.email}\t{state}\tgoogle={google}"
                f"\tpasskeys={passkeys.get(user.id, 0)}\tlast_login={user.last_login_at}"
            )


def revoke_sessions(email: str) -> None:
    email = _email(email)
    with SessionLocal() as session:
        user = auth.get_user_by_email(session, email)
        if user is None or auth.lock_user(session, user.id) is None:
            sys.exit(f"No user {email}")
        count = auth.revoke_user_sessions(session, user.id, datetime.now(UTC))
        session.commit()
    print(f"Revoked {count} refresh tokens of {email}")


def issue_session_refusal(email: str) -> str | None:
    """Why issue-session must not run, or None. It is for local browser testing only."""
    if not email.endswith(TEST_EMAIL_SUFFIX):
        return f"issue-session only works for {TEST_EMAIL_SUFFIX} accounts"
    if "VERCEL" in os.environ:
        return "issue-session doesn't run on Vercel"
    if urlsplit(settings.web_base_url or "").hostname not in LOCAL_HOSTS:
        return "issue-session needs WEB_BASE_URL on localhost or 127.0.0.1"
    return None


def issue_session(email: str) -> None:
    """Print a fresh refresh token for an existing test account."""
    email = _email(email)
    refusal = issue_session_refusal(email)
    if refusal:
        sys.exit(refusal)
    with SessionLocal() as session:
        user = auth.get_user_by_email(session, email)
        if user is None:
            sys.exit(f"No user {email}")
        if not user.is_active:
            sys.exit(f"User {email} is inactive")
        pair = auth.issue_token_pair(session, user)
    print(pair.refresh_token)


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m app.jobs.users")
    commands = parser.add_subparsers(dest="command", required=True)
    actions = {
        "create": create,
        "deactivate": deactivate,
        "revoke-sessions": revoke_sessions,
        "issue-session": issue_session,
    }
    for name in actions:
        commands.add_parser(name).add_argument("--email", required=True)
    commands.add_parser("list")
    args = parser.parse_args()

    get_engine()
    if args.command == "list":
        list_users()
    else:
        actions[args.command](args.email)


if __name__ == "__main__":
    main()
