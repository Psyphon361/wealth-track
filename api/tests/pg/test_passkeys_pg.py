"""Passkeys on real Postgres (marker pg): one challenge, one success; the 0034 round trip."""

import pytest
from alembic.autogenerate import compare_metadata
from alembic.runtime.migration import MigrationContext
from fastapi.testclient import TestClient
from sqlalchemy import func, inspect, select

import app.models  # noqa: F401
from app.db import Base
from app.main import app
from app.models.passkey import Passkey
from app.models.refresh_token import RefreshToken
from app.services import auth
from app.services import passkeys as service
from tests.auth_helpers import bearer, create_user
from tests.passkey_authenticator import Authenticator
from tests.pg.conftest import make_engine, run_alembic, scratch_database
from tests.pg.helpers_t3 import assert_clean, hold_after, staged

pytestmark = pytest.mark.pg

TABLES = {"passkeys", "webauthn_challenges"}


def test_two_verifies_of_one_challenge_give_one_success(pg_app, monkeypatch):
    monkeypatch.setattr(pg_app.settings, "web_base_url", None)
    monkeypatch.delenv("VERCEL", raising=False)
    with pg_app.session() as session:
        user = create_user(session, "pg-passkey@example.test")
        headers = bearer(auth.issue_token_pair(session, user).access_token)
    device = Authenticator()
    client = pg_app.client
    start = client.post("/api/auth/passkeys/options", headers=headers).json()
    body = {"challenge_id": start["challenge_id"], "credential": device.create(start["options"])}
    created = client.post("/api/auth/passkeys", json={**body, "name": "Key"}, headers=headers)
    assert created.status_code == 201, created.text

    start = client.post("/api/auth/passkey/options").json()
    body = {"challenge_id": start["challenge_id"], "credential": device.get(start["options"])}

    def verify():
        return TestClient(app).post("/api/auth/passkey/verify", json=body)

    gate = hold_after(monkeypatch, service, "take_challenge")
    first, second = assert_clean(*staged(pg_app.engine, gate, verify, verify))
    assert [first.status_code, second.status_code] == [200, 401], (first.text, second.text)
    with pg_app.session() as session:
        assert session.scalar(select(func.count()).select_from(RefreshToken)) == 2
        assert session.scalar(select(Passkey.last_used_at)) is not None


def test_0034_round_trip_matches_the_models(pg_admin_url):
    with scratch_database(pg_admin_url) as url:
        run_alembic(url, "upgrade", "head")
        run_alembic(url, "downgrade", "0033")
        engine = make_engine(url)
        try:
            found = inspect(engine)
            assert not TABLES & set(found.get_table_names())
            assert "webauthn_handle" not in {c["name"] for c in found.get_columns("users")}
            run_alembic(url, "upgrade", "head")
            with engine.connect() as conn:
                diff = compare_metadata(MigrationContext.configure(conn), Base.metadata)
        finally:
            engine.dispose()
    assert not [change for change in diff if "passkey" in repr(change) or "webauthn" in repr(change)]
