"""Password reset against reset, refresh, login and a second request, on real Postgres (marker pg).

SQLite ignores FOR UPDATE, so only these prove the locking. Each race holds the first request
inside its transaction, sees the second wait on a lock, then releases (helpers_t3.py). Assertions
are on committed rows.
"""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.main import app
from app.models.login_attempt import LoginAttempt
from app.models.password_reset_token import PasswordResetToken
from app.models.refresh_token import RefreshToken
from app.models.user import User
from app.services import auth, email
from tests.pg.helpers_t3 import assert_clean, hold_after, staged, statuses

pytestmark = pytest.mark.pg

EMAIL = "pg-reset@example.com"
OLD = "the-old-password"
NEW = "the-new-password"


class World:
    def __init__(self, pg_app, mails) -> None:
        self.engine = pg_app.engine
        self.session = pg_app.session
        self.mails = mails
        with self.session() as session:
            session.add(User(email=EMAIL, password_hash=auth.hash_password(OLD)))
            session.commit()

    def post(self, path: str, **body):
        return TestClient(app).post(f"/api/auth/{path}", json=body)

    def forgot(self):
        return self.post("forgot-password", email=EMAIL)

    def request_token(self) -> str:
        assert self.forgot().status_code == 200
        return self.mails[-1][2].split("#token=")[1].split()[0]

    def reset(self, token: str, password: str = NEW):
        return self.post("reset-password", token=token, password=password)

    def login(self, password: str = OLD):
        return self.post("login", email=EMAIL, password=password)

    def refresh(self, token: str):
        return self.post("refresh", refresh_token=token)

    def me(self, access: str):
        return TestClient(app).get("/api/auth/me", headers={"Authorization": f"Bearer {access}"})

    def rows(self, model):
        with self.session() as session:
            return list(session.scalars(select(model).order_by(model.id)))

    def password_is(self, password: str) -> bool:
        return auth.verify_password(self.rows(User)[0].password_hash, password)

    def live_refresh_tokens(self) -> list[RefreshToken]:
        return [row for row in self.rows(RefreshToken) if row.revoked_at is None]

    def changed_notices(self) -> int:
        return sum(mail[1] == "Your password was changed" for mail in self.mails)


@pytest.fixture
def world(pg_app, monkeypatch):
    monkeypatch.delenv("VERCEL", raising=False)
    monkeypatch.setattr(pg_app.settings, "email_backend", "console")
    monkeypatch.setattr(pg_app.settings, "web_base_url", "http://localhost:3000")
    mails: list[tuple[str, str, str]] = []
    monkeypatch.setattr(email, "send", lambda to, subject, text: mails.append((to, subject, text)))
    return World(pg_app, mails)


@pytest.mark.parametrize("same_link", [True, False], ids=["same-link", "two-links"])
def test_reset_vs_reset_one_wins(world, monkeypatch, same_link):
    first = world.request_token()
    second = first if same_link else world.request_token()
    gate = hold_after(monkeypatch, auth, "set_new_password")
    a, b = staged(
        world.engine, gate,
        lambda: world.reset(first, "password-of-first"),
        lambda: world.reset(second, "password-of-second"),
    )  # fmt: skip
    ra, rb = assert_clean(a, b)
    assert statuses(ra, rb) == [200, 400], (ra.text, rb.text)
    assert world.password_is("password-of-first")
    assert all(row.used_at is not None for row in world.rows(PasswordResetToken))
    assert world.changed_notices() == 1


@pytest.mark.parametrize("grace", [False, True], ids=["current-token", "grace-window-token"])
def test_refresh_held_then_reset_revokes_what_it_issued(world, monkeypatch, grace):
    old = world.login().json()["refresh_token"]
    if grace:
        assert world.refresh(old).status_code == 200  # `old` is now rotated, within 60 s
    token = world.request_token()
    before = len(world.rows(RefreshToken))
    gate = hold_after(monkeypatch, auth, "lock_user")
    a, b = staged(world.engine, gate, lambda: world.refresh(old), lambda: world.reset(token))
    ra, rb = assert_clean(a, b)
    assert statuses(ra, rb) == [200, 200], (ra.text, rb.text)
    assert len(world.rows(RefreshToken)) == before + 1
    assert world.live_refresh_tokens() == []
    assert world.refresh(ra.json()["refresh_token"]).status_code == 401


@pytest.mark.parametrize("grace", [False, True], ids=["current-token", "grace-window-token"])
def test_reset_held_then_refresh_is_refused(world, monkeypatch, grace):
    old = world.login().json()["refresh_token"]
    if grace:
        assert world.refresh(old).status_code == 200
    token = world.request_token()
    before = len(world.rows(RefreshToken))
    gate = hold_after(monkeypatch, auth, "set_new_password")
    a, b = staged(world.engine, gate, lambda: world.reset(token), lambda: world.refresh(old))
    ra, rb = assert_clean(a, b)
    assert statuses(ra, rb) == [200, 401], (ra.text, rb.text)
    assert len(world.rows(RefreshToken)) == before  # nothing new was issued
    assert world.live_refresh_tokens() == []


def test_login_held_then_reset_revokes_its_session(world, monkeypatch):
    token = world.request_token()
    gate = hold_after(monkeypatch, auth, "lock_user")
    a, b = staged(world.engine, gate, world.login, lambda: world.reset(token))
    ra, rb = assert_clean(a, b)
    assert statuses(ra, rb) == [200, 200], (ra.text, rb.text)
    assert len(world.rows(RefreshToken)) == 1
    assert world.live_refresh_tokens() == []
    assert world.me(ra.json()["access_token"]).status_code == 401
    assert world.me(world.login(NEW).json()["access_token"]).status_code == 200
    assert world.password_is(NEW)


def test_reset_held_then_login_with_the_old_password_fails(world, monkeypatch):
    token = world.request_token()
    gate = hold_after(monkeypatch, auth, "set_new_password")
    a, b = staged(world.engine, gate, lambda: world.reset(token), world.login)
    ra, rb = assert_clean(a, b)
    assert statuses(ra, rb) == [200, 401], (ra.text, rb.text)
    assert world.rows(RefreshToken) == []
    assert False in [row.succeeded for row in world.rows(LoginAttempt)]
    assert world.password_is(NEW)


def test_two_requests_at_the_limit_send_one_mail(world, monkeypatch):
    world.request_token()
    world.request_token()
    gate = hold_after(monkeypatch, auth, "lock_user")
    a, b = staged(world.engine, gate, world.forgot, world.forgot)
    ra, rb = assert_clean(a, b)
    assert statuses(ra, rb) == [200, 200]
    assert ra.json() == rb.json()
    assert len(world.rows(PasswordResetToken)) == 3
    assert len(world.mails) == 3
