import time

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import sessionmaker

from app.db import get_db
from app.main import app
from app.models.user import User
from app.services import google_auth
from tests.auth_helpers import bearer, create_user, sign_in

EMAIL = "invited@example.com"
CLIENT_ID = "test-client-id.apps.googleusercontent.com"
VERIFIER = "v" * 64
KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)


@pytest.fixture
def client(auth_engine, auth_settings, monkeypatch):
    monkeypatch.setattr(auth_settings, "google_client_id", CLIENT_ID)
    monkeypatch.setattr(auth_settings, "google_client_secret", "secret")
    monkeypatch.setattr(google_auth, "_signing_key", lambda token: KEY.public_key())
    factory = sessionmaker(bind=auth_engine, expire_on_commit=False)

    def override():
        with factory() as session:
            yield session

    app.dependency_overrides[get_db] = override
    yield TestClient(app)
    app.dependency_overrides.clear()


def signed_in(auth_engine, full_name=None):
    _, pair = sign_in(auth_engine, EMAIL, full_name=full_name)
    return bearer(pair.access_token)


def add_user(auth_engine, full_name=None):
    with sessionmaker(bind=auth_engine)() as session:
        create_user(session, EMAIL, full_name=full_name)


def google(client, monkeypatch, **claims):
    now = int(time.time())
    base = {
        "iss": "https://accounts.google.com",
        "aud": CLIENT_ID,
        "sub": "google-sub-1",
        "email": EMAIL,
        "email_verified": True,
        "iat": now,
        "exp": now + 3600,
    }
    base.update(claims)
    token = jwt.encode(base, KEY, algorithm="RS256", headers={"kid": "k1"})
    monkeypatch.setattr(google_auth, "exchange_code", lambda c, v, u: token)
    return client.post(
        "/api/auth/google",
        json={"code": "abc", "code_verifier": VERIFIER, "redirect_uri": "http://localhost:3000/cb"},
    )


def stored_name(auth_engine):
    with sessionmaker(bind=auth_engine)() as session:
        return session.scalar(select(User)).full_name


def test_me_without_name(client, auth_engine):
    me = client.get("/api/auth/me", headers=signed_in(auth_engine))
    assert me.json()["full_name"] is None


def test_patch_sets_trims_and_collapses(client, auth_engine):
    headers = signed_in(auth_engine)
    response = client.patch("/api/auth/me", json={"full_name": "  Asha \t Rao  "}, headers=headers)
    assert response.status_code == 200
    out = response.json()
    assert out["message"] == "Name updated"
    assert out["description"] == "Asha Rao"
    assert out["user"]["full_name"] == "Asha Rao"
    assert stored_name(auth_engine) == "Asha Rao"
    me = client.get("/api/auth/me", headers=headers)
    assert me.json()["full_name"] == "Asha Rao"


def test_patch_accepts_80_characters(client, auth_engine):
    headers = signed_in(auth_engine)
    response = client.patch("/api/auth/me", json={"full_name": "x" * 80}, headers=headers)
    assert response.status_code == 200


def test_patch_blank_name(client, auth_engine):
    headers = signed_in(auth_engine, full_name="Asha")
    response = client.patch("/api/auth/me", json={"full_name": "   "}, headers=headers)
    assert response.status_code == 422
    error = response.json()["detail"][0]
    assert error["loc"][-1] == "full_name"
    assert error["msg"] == "Enter your name"
    assert stored_name(auth_engine) == "Asha"


def test_patch_name_too_long(client, auth_engine):
    headers = signed_in(auth_engine)
    response = client.patch("/api/auth/me", json={"full_name": "x" * 81}, headers=headers)
    assert response.status_code == 422
    error = response.json()["detail"][0]
    assert error["loc"][-1] == "full_name"
    assert error["msg"] == "Name is too long (80 characters at most)"


def test_patch_requires_auth(client):
    assert client.patch("/api/auth/me", json={"full_name": "Asha"}).status_code == 401


def test_google_creates_user_with_name(client, auth_engine, monkeypatch):
    response = google(client, monkeypatch, name="  Asha   Rao ")
    assert response.status_code == 200
    assert response.json()["user"]["full_name"] == "Asha Rao"
    assert stored_name(auth_engine) == "Asha Rao"


def test_google_fills_empty_name_on_link(client, auth_engine, monkeypatch):
    add_user(auth_engine)
    response = google(client, monkeypatch, name="Asha Rao")
    assert response.json()["user"]["full_name"] == "Asha Rao"
    assert stored_name(auth_engine) == "Asha Rao"


def test_google_does_not_overwrite_name(client, auth_engine, monkeypatch):
    add_user(auth_engine, full_name="My Name")
    response = google(client, monkeypatch, name="Google Name")
    assert response.json()["user"]["full_name"] == "My Name"
    assert stored_name(auth_engine) == "My Name"


def test_google_without_name_claim_leaves_null(client, auth_engine, monkeypatch):
    response = google(client, monkeypatch)
    assert response.json()["user"]["full_name"] is None
    assert stored_name(auth_engine) is None


def test_google_long_name_is_cut(client, auth_engine, monkeypatch):
    google(client, monkeypatch, name="y" * 120)
    assert stored_name(auth_engine) == "y" * 80
