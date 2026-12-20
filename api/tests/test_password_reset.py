"""Password reset endpoints and session safety (SQLite; the locking is tested in tests/pg)."""

from datetime import UTC, datetime, timedelta

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update
from sqlalchemy.dialects import postgresql
from sqlalchemy.orm import sessionmaker

from app.db import get_db
from app.jobs import users as users_cli
from app.main import app
from app.models.login_attempt import LoginAttempt
from app.models.password_reset_token import PasswordResetToken
from app.models.refresh_token import RefreshToken
from app.models.user import User
from app.services import auth, email

EMAIL = "invited@example.com"
OLD = "the-old-password"
NEW = "the-new-password"
SENT = {
    "message": "Check your email",
    "description": "If an account exists for that address, we've sent a reset link. "
    "It expires in 30 minutes.",
}
DONE = {"message": "Password updated", "description": "Log in with your new password."}
BAD_TOKEN = ("This reset link is invalid or has expired", "Request a new one.")
UNAVAILABLE = ("Password reset isn't available", "Try again later.")


@pytest.fixture
def factory(auth_engine):
    # The same flags as app.db.SessionLocal, so stale reads would show up here.
    return sessionmaker(bind=auth_engine, autoflush=False, expire_on_commit=False)


class Clock:
    def __init__(self) -> None:
        # Slightly in the past (JWT decoding uses the real clock), late in its second.
        self.now = (datetime.now(UTC) - timedelta(seconds=5)).replace(microsecond=900_000)

    def advance(self, **kwargs) -> None:
        self.now += timedelta(**kwargs)


@pytest.fixture
def clock(monkeypatch):
    clock = Clock()
    monkeypatch.setattr(auth, "_now", lambda: clock.now)
    return clock


@pytest.fixture
def mails(monkeypatch, auth_settings):
    monkeypatch.delenv("VERCEL", raising=False)
    monkeypatch.setattr(auth_settings, "email_backend", "console")
    monkeypatch.setattr(auth_settings, "web_base_url", "http://localhost:3000/")
    sent: list[tuple[str, str, str]] = []
    monkeypatch.setattr(email, "send", lambda to, subject, text: sent.append((to, subject, text)))
    return sent


@pytest.fixture
def client(factory, auth_settings, clock, mails):
    def override():
        with factory() as session:
            yield session

    app.dependency_overrides[get_db] = override
    yield TestClient(app)
    app.dependency_overrides.clear()


def add_user(factory, address=EMAIL, password=OLD, **fields) -> int:
    with factory() as session:
        user = User(
            email=address,
            password_hash=auth.hash_password(password) if password else None,
            **fields,
        )
        session.add(user)
        session.commit()
        return user.id


def rows(factory, model):
    with factory() as session:
        return list(session.scalars(select(model).order_by(model.id)))


def forgot(client, address=EMAIL):
    return client.post("/api/auth/forgot-password", json={"email": address})


def reset(client, token, password=NEW):
    return client.post("/api/auth/reset-password", json={"token": token, "password": password})


def login(client, password, address=EMAIL):
    return client.post("/api/auth/login", json={"email": address, "password": password})


def me(client, access):
    return client.get("/api/auth/me", headers={"Authorization": f"Bearer {access}"})


def token_in(mail) -> str:
    return mail[2].split("#token=")[1].split()[0]


def request_token(client, mails, address=EMAIL) -> str:
    assert forgot(client, address).status_code == 200
    return token_in(mails[-1])


def assert_refused(response):
    assert response.status_code == 400
    assert (response.json()["message"], response.json()["description"]) == BAD_TOKEN


# --- request ------------------------------------------------------------------------------------


def test_same_answer_for_known_unknown_and_inactive(client, factory, mails):
    add_user(factory)
    add_user(factory, "gone@example.com", is_active=False)
    responses = [forgot(client, a) for a in (EMAIL, "ghost@example.com", "gone@example.com")]
    assert [r.status_code for r in responses] == [200, 200, 200]
    assert all(r.json() == SENT for r in responses)
    assert len({r.content for r in responses}) == 1
    assert [m[0] for m in mails] == [EMAIL]
    assert len(rows(factory, PasswordResetToken)) == 1


def test_link_and_stored_token(client, factory, mails, clock):
    add_user(factory)
    token = request_token(client, mails, " Invited@Example.com ")
    assert f"\nhttp://localhost:3000/reset-password#token={token}\n" in mails[0][2]
    [row] = rows(factory, PasswordResetToken)
    assert row.token_hash == auth._hash_token(token) != token
    assert auth._aware(row.expires_at) == clock.now + timedelta(minutes=30)
    assert row.used_at is None


def test_validation_messages(client):
    bad_email = forgot(client, "nope")
    assert bad_email.status_code == 422
    assert bad_email.json()["detail"][0]["msg"] == "Enter a valid email address"
    short = reset(client, "abc", "short")
    assert short.json()["detail"][0]["msg"] == "Password must be at least 10 characters"
    long = reset(client, "abc", "x" * 129)
    assert long.json()["detail"][0]["msg"] == "Password must be at most 128 characters"
    assert reset(client, "").json()["detail"][0]["msg"] == "Required"
    oversized = reset(client, "x" * 201)
    assert oversized.status_code == 422
    assert oversized.json()["detail"][0]["msg"] == "This reset link is invalid or has expired"
    assert_refused(reset(client, "x" * 200))


@pytest.mark.parametrize(
    "backend,base_url,vercel",
    [
        ("console", None, False),
        ("smtp", "http://localhost:3000", False),  # no SMTP host
        ("console", "https://example.com", True),
        ("smtp", "http://example.com", True),
    ],
)
def test_unconfigured_is_503_on_both_endpoints(
    client, factory, mails, auth_settings, monkeypatch, backend, base_url, vercel
):
    add_user(factory)
    token = request_token(client, mails)
    monkeypatch.setattr(auth_settings, "email_backend", backend)
    monkeypatch.setattr(auth_settings, "web_base_url", base_url)
    monkeypatch.setattr(auth_settings, "smtp_host", None)
    if vercel:
        monkeypatch.setenv("VERCEL", "1")
    for response in (forgot(client), forgot(client, "ghost@example.com"), reset(client, token)):
        assert response.status_code == 503
        assert (response.json()["message"], response.json()["description"]) == UNAVAILABLE
    [row] = rows(factory, PasswordResetToken)
    assert row.used_at is None
    assert len(mails) == 1


def test_account_limits_are_silent_and_old_rows_are_deleted(client, factory, mails, clock):
    add_user(factory)

    def ask(times):
        for _ in range(times):
            response = forgot(client)
            assert (response.status_code, response.json()) == (200, SENT)
        return len(mails)

    assert ask(4) == 3  # 3 an hour
    clock.advance(hours=1, seconds=1)
    assert ask(3) == 5  # 5 in 24 hours
    clock.advance(hours=2)
    assert ask(1) == 5
    clock.advance(hours=21)  # the first three are now older than 24 hours
    assert ask(1) == 6
    assert len(rows(factory, PasswordResetToken)) == 3


def test_total_daily_limit(client, factory, mails, clock):
    add_user(factory)
    other = add_user(factory, "other@example.com")
    with factory() as session:
        session.add_all(
            PasswordResetToken(
                user_id=other,
                token_hash=f"{number:064d}",
                expires_at=clock.now,
                created_at=clock.now - timedelta(hours=2),
            )
            for number in range(99)
        )
        session.commit()
    assert forgot(client).json() == SENT
    assert forgot(client).json() == SENT
    assert len(mails) == 1
    clock.advance(hours=23)  # the 99 drop out of the window
    assert forgot(client).status_code == 200
    assert len(mails) == 2


# --- reset --------------------------------------------------------------------------------------


def test_reset_changes_the_password_and_ends_every_session(client, factory, mails, clock):
    add_user(factory)
    first = login(client, OLD).json()
    second = login(client, OLD).json()
    # Rotated just now, so it is inside the 60 s reuse grace.
    assert client.post(
        "/api/auth/refresh", json={"refresh_token": first["refresh_token"]}
    ).status_code == 200
    token = request_token(client, mails)
    clock.advance(seconds=2)
    response = reset(client, token)
    assert (response.status_code, response.json()) == (200, DONE)
    assert all(row.revoked_at is not None for row in rows(factory, RefreshToken))
    for pair in (first, second):
        refreshed = client.post("/api/auth/refresh", json={"refresh_token": pair["refresh_token"]})
        assert refreshed.status_code == 401
        assert me(client, pair["access_token"]).status_code == 401
    assert [(m[0], m[1]) for m in mails[1:]] == [(EMAIL, "Your password was changed")]
    assert NEW not in mails[-1][2] and token not in mails[-1][2]
    assert login(client, OLD).status_code == 401
    assert login(client, NEW).status_code == 200


def test_token_from_the_same_second_dies_and_the_next_login_works(client, factory, mails, clock):
    add_user(factory)
    before = login(client, OLD).json()["access_token"]
    assert me(client, before).status_code == 200
    assert reset(client, request_token(client, mails)).status_code == 200  # the clock has not moved
    assert auth._aware(rows(factory, User)[0].password_changed_at) == clock.now
    assert me(client, before).status_code == 401
    access = login(client, NEW).json()["access_token"]
    assert me(client, access).status_code == 200


def test_token_without_the_claim_works_only_until_a_reset(
    client, factory, mails, auth_settings, clock
):
    user_id = add_user(factory)
    issued = int(clock.now.timestamp())
    claimless = jwt.encode(
        {"sub": str(user_id), "typ": "access", "iat": issued, "exp": issued + 900},
        auth_settings.jwt_secret,
        algorithm=auth.JWT_ALGORITHM,
    )
    assert me(client, claimless).status_code == 200
    assert reset(client, request_token(client, mails)).status_code == 200
    assert me(client, claimless).status_code == 401


def test_reset_lifts_the_lockout_and_keeps_successful_attempts(client, factory, mails):
    add_user(factory)
    assert login(client, OLD).status_code == 200
    for _ in range(5):
        login(client, "wrong-password")
    assert login(client, OLD).status_code == 429
    assert reset(client, request_token(client, mails)).status_code == 200
    assert [row.succeeded for row in rows(factory, LoginAttempt)] == [True]
    assert login(client, NEW).status_code == 200


def test_token_works_once_and_spends_the_others(client, factory, mails):
    add_user(factory)
    first = request_token(client, mails)
    second = request_token(client, mails)
    assert reset(client, second).status_code == 200
    assert_refused(reset(client, second, "another-password"))
    assert_refused(reset(client, first, "another-password"))
    assert all(row.used_at is not None for row in rows(factory, PasswordResetToken))
    assert login(client, NEW).status_code == 200


def test_expiry(client, factory, mails, clock):
    add_user(factory)
    token = request_token(client, mails)
    clock.advance(minutes=30)
    assert_refused(reset(client, token))
    clock.advance(seconds=-1)
    assert reset(client, token).status_code == 200


def test_unknown_token(client, factory):
    add_user(factory)
    assert_refused(reset(client, "made-up"))


def test_deactivated_after_the_request(client, factory, mails):
    add_user(factory)
    token = request_token(client, mails)
    with factory() as session:
        session.execute(update(User).values(is_active=False))
        session.commit()
    old_hash = rows(factory, User)[0].password_hash
    assert_refused(reset(client, token))
    assert rows(factory, User)[0].password_hash == old_hash
    assert len(mails) == 1


def test_google_only_account_can_set_a_password(client, factory, mails):
    add_user(factory, password=None, google_sub="google-1")
    assert reset(client, request_token(client, mails)).status_code == 200
    assert login(client, NEW).status_code == 200
    assert rows(factory, User)[0].google_sub == "google-1"


# --- login and refresh re-checks under the lock -------------------------------------------------


def test_login_that_loses_to_a_password_change_is_a_failed_attempt(
    client, factory, mails, monkeypatch
):
    add_user(factory)
    record = auth.record_attempt
    changed = False

    def record_then_change(session, address, succeeded, now=None):
        nonlocal changed
        record(session, address, succeeded, now)
        if not changed:
            changed = True
            with factory() as other:
                other.execute(update(User).values(password_hash=auth.hash_password(NEW)))
                other.commit()

    monkeypatch.setattr(auth, "record_attempt", record_then_change)
    response = login(client, OLD)
    assert response.status_code == 401
    assert response.json()["message"] == "Incorrect email or password"
    assert rows(factory, RefreshToken) == []
    assert [row.succeeded for row in rows(factory, LoginAttempt)] == [True, False]
    assert rows(factory, User)[0].last_login_at is None


def test_login_verifies_once_when_the_hash_is_unchanged(client, factory, monkeypatch):
    add_user(factory)
    verify = auth.verify_password
    calls = []

    def counting(password_hash, password):
        calls.append(password)
        return verify(password_hash, password)

    monkeypatch.setattr(auth, "verify_password", counting)
    assert login(client, OLD).status_code == 200
    assert len(calls) == 1


def test_user_lock_is_for_no_key_update():
    statements = []

    class Capture:
        def scalar(self, statement):
            statements.append(str(statement.compile(dialect=postgresql.dialect())))

    auth.lock_user(Capture(), 1)
    assert statements[0].endswith("FOR NO KEY UPDATE OF users")


def test_refresh_reads_the_token_again_under_the_lock(client, factory, monkeypatch):
    add_user(factory)
    pair = login(client, OLD).json()
    lock = auth.lock_user

    def revoke_then_lock(session, user_id):
        with factory() as other:
            other.execute(update(RefreshToken).values(revoked_at=auth._now()))
            other.commit()
        return lock(session, user_id)

    monkeypatch.setattr(auth, "lock_user", revoke_then_lock)
    response = client.post("/api/auth/refresh", json={"refresh_token": pair["refresh_token"]})
    assert response.status_code == 401
    assert len(rows(factory, RefreshToken)) == 1


# --- CLI ----------------------------------------------------------------------------------------


def test_cli_set_password_ends_sessions_and_spends_reset_links(
    client, factory, mails, monkeypatch, clock
):
    add_user(factory)
    pair = login(client, OLD).json()
    token = request_token(client, mails)
    monkeypatch.setattr(users_cli, "SessionLocal", factory)
    monkeypatch.setattr(users_cli, "_prompt_password", lambda: NEW)
    users_cli.set_password(EMAIL)
    [user] = rows(factory, User)
    assert auth.verify_password(user.password_hash, NEW)
    assert user.password_changed_at is not None
    assert me(client, pair["access_token"]).status_code == 401
    assert all(row.revoked_at is not None for row in rows(factory, RefreshToken))
    refreshed = client.post("/api/auth/refresh", json={"refresh_token": pair["refresh_token"]})
    assert refreshed.status_code == 401
    assert_refused(reset(client, token, "another-password"))
