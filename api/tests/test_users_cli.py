"""The user admin CLI, run against the in-memory auth database (never the database in api/.env)."""

import sys

import pytest
from sqlalchemy import select
from sqlalchemy.orm import sessionmaker

from app.jobs import users
from app.models.passkey import Passkey
from app.models.refresh_token import RefreshToken
from app.models.user import User
from app.services import auth
from tests.auth_helpers import create_user

EMAIL = "probe@example.test"


@pytest.fixture
def factory(auth_engine, auth_settings, monkeypatch):
    factory = sessionmaker(bind=auth_engine, expire_on_commit=False)
    monkeypatch.setattr(users, "SessionLocal", factory)
    monkeypatch.setattr(users, "get_engine", lambda: auth_engine)
    monkeypatch.setattr(auth_settings, "web_base_url", "http://localhost:3000")
    monkeypatch.delenv("VERCEL", raising=False)
    return factory


def run(monkeypatch, *args):
    monkeypatch.setattr(sys, "argv", ["users", *args])
    users.main()


def add(factory, email=EMAIL, **fields):
    with factory() as session:
        return create_user(session, email, **fields)


def tokens(factory):
    with factory() as session:
        return list(session.scalars(select(RefreshToken).order_by(RefreshToken.id)))


def test_create_makes_a_passwordless_account(factory, monkeypatch, capsys):
    run(monkeypatch, "create", "--email", " Probe@Example.test ")
    with factory() as session:
        user = session.scalar(select(User))
    assert user.email == EMAIL
    assert user.password_hash is None and user.is_active
    assert capsys.readouterr().out == f"Created {EMAIL}\n"
    with pytest.raises(SystemExit, match="already exists"):
        run(monkeypatch, "create", "--email", EMAIL)


def test_set_password_is_gone(factory, monkeypatch):
    with pytest.raises(SystemExit) as refused:
        run(monkeypatch, "set-password", "--email", EMAIL)
    assert refused.value.code == 2


def test_deactivate_and_list(factory, monkeypatch, capsys):
    add(factory)
    run(monkeypatch, "deactivate", "--email", EMAIL)
    capsys.readouterr()
    run(monkeypatch, "list")
    out = capsys.readouterr().out
    assert f"{EMAIL}\tinactive\tgoogle=no\tpasskeys=0\tlast_login=None" in out
    assert "password" not in out


def test_list_shows_google_link_and_passkey_count(factory, monkeypatch, capsys):
    linked = add(factory, google_sub="google-123")
    keyed = add(factory, "other@example.test")
    with factory() as session:
        for number in (1, 2):
            session.add(
                Passkey(
                    user_id=keyed.id,
                    credential_id=bytes([number]),
                    public_key=b"key",
                    sign_count=0,
                    transports=[],
                    name=f"Key {number}",
                )
            )
        session.commit()

    run(monkeypatch, "list")

    assert capsys.readouterr().out.splitlines() == [
        f"{linked.id}\t{EMAIL}\tactive\tgoogle=yes\tpasskeys=0\tlast_login=None",
        f"{keyed.id}\tother@example.test\tactive\tgoogle=no\tpasskeys=2\tlast_login=None",
    ]


def test_revoke_sessions_ends_current_and_just_rotated_tokens(factory, monkeypatch, capsys):
    user = add(factory)
    other = add(factory, "other@example.test")
    with factory() as session:
        rotated = auth.issue_token_pair(session, user)
        _, current = auth.rotate_refresh(session, rotated.refresh_token)
        elsewhere = auth.issue_token_pair(session, user)
        kept = auth.issue_token_pair(session, other)

    run(monkeypatch, "revoke-sessions", "--email", EMAIL)

    assert capsys.readouterr().out == f"Revoked 3 refresh tokens of {EMAIL}\n"
    assert [row.revoked_at is None for row in tokens(factory)] == [False, False, False, True]
    with factory() as session:
        # `rotated` is still inside the reuse grace window: it must not mint a new pair.
        for pair in (rotated, current, elsewhere):
            assert auth.rotate_refresh(session, pair.refresh_token) is None
        assert auth.rotate_refresh(session, kept.refresh_token) is not None


def test_revoke_sessions_unknown_user(factory, monkeypatch):
    with pytest.raises(SystemExit, match="No user"):
        run(monkeypatch, "revoke-sessions", "--email", EMAIL)


def test_issue_session_prints_a_working_refresh_token(factory, monkeypatch, capsys):
    add(factory)
    run(monkeypatch, "issue-session", "--email", EMAIL)
    token = capsys.readouterr().out.strip()
    with factory() as session:
        user, _pair = auth.rotate_refresh(session, token)
    assert user.email == EMAIL


@pytest.mark.parametrize("url", ["http://127.0.0.1:3010", "http://localhost"])
def test_issue_session_accepts_local_web_urls(factory, auth_settings, url):
    auth_settings.web_base_url = url
    assert users.issue_session_refusal(EMAIL) is None


def refused(factory, monkeypatch, capsys, email, message):
    add(factory, email)
    with pytest.raises(SystemExit, match=message):
        run(monkeypatch, "issue-session", "--email", email)
    assert tokens(factory) == []
    assert capsys.readouterr().out == ""


@pytest.mark.parametrize("email", ["probe@example.com", "probe@example.test.evil.com"])
def test_issue_session_refuses_other_emails(factory, monkeypatch, capsys, email):
    refused(factory, monkeypatch, capsys, email, "only works for @example.test")


@pytest.mark.parametrize("value", ["1", ""])
def test_issue_session_refuses_on_vercel(factory, monkeypatch, capsys, value):
    monkeypatch.setenv("VERCEL", value)
    refused(factory, monkeypatch, capsys, EMAIL, "doesn't run on Vercel")


@pytest.mark.parametrize(
    "url",
    [None, "https://wealth.example.com", "http://localhost.evil.com", "http://localhost@evil.com"],
)
def test_issue_session_refuses_non_local_web_url(factory, auth_settings, monkeypatch, capsys, url):
    auth_settings.web_base_url = url
    refused(factory, monkeypatch, capsys, EMAIL, "needs WEB_BASE_URL")


def test_issue_session_needs_an_existing_active_user(factory, monkeypatch):
    with pytest.raises(SystemExit, match="No user"):
        run(monkeypatch, "issue-session", "--email", EMAIL)
    add(factory, is_active=False)
    with pytest.raises(SystemExit, match="is inactive"):
        run(monkeypatch, "issue-session", "--email", EMAIL)
    assert tokens(factory) == []
