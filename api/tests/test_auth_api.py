import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from app.db import get_db
from app.main import app
from app.services import auth
from tests.auth_helpers import bearer, sign_in

EMAIL = "invited@example.com"


@pytest.fixture
def client(auth_engine, auth_settings):
    factory = sessionmaker(bind=auth_engine, expire_on_commit=False)

    def override():
        with factory() as session:
            yield session

    app.dependency_overrides[get_db] = override
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_me_returns_the_signed_in_user(client, auth_engine):
    user, pair = sign_in(auth_engine, EMAIL)
    me = client.get("/api/auth/me", headers=bearer(pair.access_token))
    assert me.status_code == 200
    assert me.json() == {"id": user.id, "email": EMAIL, "full_name": None}


@pytest.mark.parametrize("path", ["signup", "login", "forgot-password", "reset-password"])
def test_password_routes_are_gone(client, path):
    body = {"email": EMAIL, "password": "a-long-password", "token": "x"}
    assert client.post(f"/api/auth/{path}", json=body).status_code == 404


def test_refresh_rotates_and_logout_revokes(client, auth_engine):
    _, pair = sign_in(auth_engine, EMAIL)
    refreshed = client.post("/api/auth/refresh", json={"refresh_token": pair.refresh_token})
    assert refreshed.status_code == 200
    new_refresh = refreshed.json()["refresh_token"]
    assert new_refresh != pair.refresh_token
    out = client.post("/api/auth/logout", json={"refresh_token": new_refresh})
    assert out.status_code == 200
    assert out.json() == {"message": "Logged out", "description": "You have been logged out."}
    after = client.post("/api/auth/refresh", json={"refresh_token": new_refresh})
    assert after.status_code == 401
    assert after.json()["message"] == "Not authorised"
    assert after.json()["description"] == "Your session may have expired. Log in again."


def test_inactive_user_cannot_use_or_refresh_tokens(client, auth_engine):
    _, pair = sign_in(auth_engine, EMAIL)
    with sessionmaker(bind=auth_engine)() as session:
        auth.get_user_by_email(session, EMAIL).is_active = False
        session.commit()
    assert client.get("/api/auth/me", headers=bearer(pair.access_token)).status_code == 401
    refreshed = client.post("/api/auth/refresh", json={"refresh_token": pair.refresh_token})
    assert refreshed.status_code == 401


def test_me_requires_valid_bearer(client):
    for headers in ({}, {"Authorization": "Bearer junk"}, {"Authorization": "Basic abc"}):
        response = client.get("/api/auth/me", headers=headers)
        assert response.status_code == 401
        assert response.json()["message"] == "Not authorised"
