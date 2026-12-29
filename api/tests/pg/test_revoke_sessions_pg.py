"""Revoking a user's sessions against a token refresh, on real Postgres (marker pg).

SQLite ignores FOR UPDATE, so only these prove the locking. Each race holds the first request
inside its transaction, sees the second wait on a lock, then releases (helpers_t3.py). Assertions
are on committed rows.
"""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.jobs import users
from app.main import app
from app.models.refresh_token import RefreshToken
from app.services import auth
from tests.auth_helpers import create_user
from tests.pg.helpers_t3 import assert_clean, hold_after, staged

pytestmark = pytest.mark.pg

EMAIL = "pg-revoke@example.test"


def refresh(token: str):
    return TestClient(app).post("/api/auth/refresh", json={"refresh_token": token})


def rows(pg_app) -> list[RefreshToken]:
    with pg_app.session() as session:
        return list(session.scalars(select(RefreshToken).order_by(RefreshToken.id)))


def signed_in(pg_app, grace: bool) -> str:
    """A refresh token; with `grace` it has just been rotated (within 60 s)."""
    with pg_app.session() as session:
        user = create_user(session, EMAIL)
        token = auth.issue_token_pair(session, user).refresh_token
    if grace:
        assert refresh(token).status_code == 200
    return token


def revoke() -> None:
    users.revoke_sessions(EMAIL)


def logout(token: str):
    return TestClient(app).post("/api/auth/logout", json={"refresh_token": token})


@pytest.mark.parametrize("grace", [False, True], ids=["current-token", "grace-window-token"])
def test_refresh_held_then_logout_revokes_what_it_issued(pg_app, monkeypatch, grace):
    token = signed_in(pg_app, grace)
    before = len(rows(pg_app))
    gate = hold_after(monkeypatch, auth, "lock_user")
    a, b = staged(pg_app.engine, gate, lambda: refresh(token), lambda: logout(token))
    response, logged_out = assert_clean(a, b)
    assert response.status_code == 200, response.text
    assert logged_out.status_code == 200, logged_out.text
    assert len(rows(pg_app)) == before + 1
    assert all(row.revoked_at is not None for row in rows(pg_app))
    assert refresh(response.json()["refresh_token"]).status_code == 401


@pytest.mark.parametrize("grace", [False, True], ids=["current-token", "grace-window-token"])
def test_logout_held_then_refresh_is_refused(pg_app, monkeypatch, grace):
    token = signed_in(pg_app, grace)
    before = len(rows(pg_app))
    gate = hold_after(monkeypatch, auth, "lock_user")
    a, b = staged(pg_app.engine, gate, lambda: logout(token), lambda: refresh(token))
    logged_out, response = assert_clean(a, b)
    assert logged_out.status_code == 200, logged_out.text
    assert response.status_code == 401, response.text
    assert len(rows(pg_app)) == before  # nothing new was issued
    assert all(row.revoked_at is not None for row in rows(pg_app))


@pytest.mark.parametrize("grace", [False, True], ids=["current-token", "grace-window-token"])
def test_refresh_held_then_revoke_revokes_what_it_issued(pg_app, monkeypatch, grace):
    token = signed_in(pg_app, grace)
    before = len(rows(pg_app))
    gate = hold_after(monkeypatch, auth, "lock_user")
    a, b = staged(pg_app.engine, gate, lambda: refresh(token), revoke)
    response, _ = assert_clean(a, b)
    assert response.status_code == 200, response.text
    assert len(rows(pg_app)) == before + 1
    assert all(row.revoked_at is not None for row in rows(pg_app))
    assert refresh(response.json()["refresh_token"]).status_code == 401


@pytest.mark.parametrize("grace", [False, True], ids=["current-token", "grace-window-token"])
def test_revoke_held_then_refresh_is_refused(pg_app, monkeypatch, grace):
    token = signed_in(pg_app, grace)
    before = len(rows(pg_app))
    gate = hold_after(monkeypatch, auth, "revoke_user_sessions")
    a, b = staged(pg_app.engine, gate, revoke, lambda: refresh(token))
    _, response = assert_clean(a, b)
    assert response.status_code == 401, response.text
    assert len(rows(pg_app)) == before  # nothing new was issued
    assert all(row.revoked_at is not None for row in rows(pg_app))
