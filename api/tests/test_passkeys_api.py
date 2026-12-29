"""Passkey endpoints, driven by a software authenticator through the real verification."""

from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import sessionmaker

from app.db import get_db
from app.main import app
from app.models.passkey import Passkey, WebauthnChallenge
from app.models.refresh_token import RefreshToken
from app.models.user import User
from app.services import auth
from app.services import passkeys as service
from tests.auth_helpers import bearer, sign_in
from tests.passkey_authenticator import Authenticator, b64, unb64

EMAIL = "invited@example.com"
SIGNIN_FAILED = {"message": "Passkey sign-in failed", "description": "Try again, or continue with Google."}


@pytest.fixture
def factory(auth_engine, auth_settings, monkeypatch):
    monkeypatch.setattr(auth_settings, "web_base_url", None)
    monkeypatch.delenv("VERCEL", raising=False)
    return sessionmaker(bind=auth_engine, expire_on_commit=False)


@pytest.fixture
def client(factory):
    def override():
        with factory() as session:
            yield session

    app.dependency_overrides[get_db] = override
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def owner(client, auth_engine):
    return sign_in(auth_engine, EMAIL)


def outcome(response) -> dict:
    body = response.json()
    return {key: body[key] for key in ("message", "description")}


def options(client, pair) -> dict:
    response = client.post("/api/auth/passkeys/options", headers=bearer(pair.access_token))
    assert response.status_code == 200, response.text
    return response.json()


def add(client, pair, device=None, name="Laptop", **ceremony):
    device = device or Authenticator()
    start = options(client, pair)
    body = {
        "challenge_id": start["challenge_id"],
        "credential": device.create(start["options"], **ceremony),
        "name": name,
    }
    return client.post("/api/auth/passkeys", json=body, headers=bearer(pair.access_token))


def added(client, pair, name="Laptop") -> Authenticator:
    device = Authenticator()
    response = add(client, pair, device, name)
    assert response.status_code == 201, response.text
    return device


def start_signin(client) -> dict:
    response = client.post("/api/auth/passkey/options")
    assert response.status_code == 200, response.text
    return response.json()


def verify(client, start, credential):
    body = {"challenge_id": start["challenge_id"], "credential": credential}
    return client.post("/api/auth/passkey/verify", json=body)


def signin(client, device, **ceremony):
    start = start_signin(client)
    return verify(client, start, device.get(start["options"], **ceremony))


def assert_signin_failed(response):
    assert response.status_code == 401, response.text
    assert outcome(response) == SIGNIN_FAILED


# --- happy paths ----------------------------------------------------------------------------


def test_add_list_and_sign_in(client, factory, owner):
    user, pair = owner
    start = options(client, pair)
    opts = start["options"]
    assert opts["rp"]["id"] == "localhost" and opts["attestation"] == "none"
    assert opts["authenticatorSelection"]["residentKey"] == "required"
    assert opts["authenticatorSelection"]["userVerification"] == "required"
    assert opts["excludeCredentials"] == []
    with factory() as session:
        handle = session.get(User, user.id).webauthn_handle
    assert unb64(opts["user"]["id"]) == handle and len(handle) == 64

    device = Authenticator()
    body = {
        "challenge_id": start["challenge_id"],
        "credential": device.create(opts),
        "name": "  My   laptop ",
    }
    created = client.post("/api/auth/passkeys", json=body, headers=bearer(pair.access_token))
    assert created.status_code == 201, created.text
    assert created.json()["message"] == "Passkey added"
    assert created.json()["passkey"]["name"] == "My laptop"
    assert created.json()["passkey"]["last_used_at"] is None

    again = options(client, pair)["options"]
    assert again["user"]["id"] == opts["user"]["id"]  # the handle is set once
    assert [c["id"] for c in again["excludeCredentials"]] == [b64(device.credential_id)]
    assert again["excludeCredentials"][0]["transports"] == ["internal", "hybrid"]

    signin_opts = start_signin(client)["options"]
    assert signin_opts["userVerification"] == "required" and signin_opts["rpId"] == "localhost"
    assert signin_opts["allowCredentials"] == []

    device.sign_count = 0  # synced passkeys always report 0
    for _ in range(2):
        response = signin(client, device)
        assert response.status_code == 200, response.text
    tokens = response.json()
    assert tokens["user"] == {"id": user.id, "email": EMAIL, "full_name": None}
    claims = auth.decode_access_token(tokens["access_token"])
    assert claims["sid"] and claims["auth_time"] == claims["iat"]
    [item] = client.get("/api/auth/passkeys", headers=bearer(tokens["access_token"])).json()
    assert set(item) == {"id", "name", "created_at", "last_used_at"} and item["last_used_at"]
    with factory() as session:
        assert session.get(User, user.id).last_login_at is not None


def test_sign_count_is_stored_and_must_increase(client, factory, owner):
    device = added(client, owner[1])
    device.sign_count = 5
    assert signin(client, device).status_code == 200
    with factory() as session:
        assert session.scalar(select(Passkey.sign_count)) == 5
    assert_signin_failed(signin(client, device))


# --- sign-in refusals -----------------------------------------------------------------------


@pytest.mark.parametrize(
    "ceremony",
    [{"origin": "http://evil.example"}, {"rp_id": "evil.example"}, {"verified": False}],
    ids=["origin", "rp-id", "no-user-verification"],
)
def test_sign_in_refuses_a_bad_ceremony_and_spends_the_challenge(client, owner, ceremony):
    device = added(client, owner[1])
    start = start_signin(client)
    assert_signin_failed(verify(client, start, device.get(start["options"], **ceremony)))
    assert_signin_failed(verify(client, start, device.get(start["options"])))


def test_origin_and_rp_id_come_from_web_base_url_not_the_request(
    client, owner, auth_settings, monkeypatch
):
    monkeypatch.setattr(auth_settings, "web_base_url", "https://Wealth.example.com:443/")
    ceremony = {"origin": "https://wealth.example.com", "rp_id": "wealth.example.com"}
    device = Authenticator()
    assert add(client, owner[1], device, **ceremony).status_code == 201
    assert signin(client, device, **ceremony).status_code == 200
    start = start_signin(client)
    credential = device.get(start["options"])  # localhost
    response = client.post(
        "/api/auth/passkey/verify",
        json={"challenge_id": start["challenge_id"], "credential": credential},
        headers={"Origin": "http://localhost:3000", "Host": "localhost"},
    )
    assert_signin_failed(response)


def test_challenge_is_single_use(client, owner):
    device = added(client, owner[1])
    start = start_signin(client)
    credential = device.get(start["options"])
    assert verify(client, start, credential).status_code == 200
    assert_signin_failed(verify(client, start, credential))


def test_expired_challenge_and_cleanup(client, factory, owner):
    device = added(client, owner[1])
    start = start_signin(client)
    with factory() as session:
        row = session.get(WebauthnChallenge, start["challenge_id"])
        row.expires_at = datetime.now(UTC) - timedelta(seconds=1)
        session.commit()
    assert_signin_failed(verify(client, start, device.get(start["options"])))

    old = start_signin(client)
    with factory() as session:
        session.get(WebauthnChallenge, old["challenge_id"]).expires_at = datetime.now(UTC)
        session.commit()
    start_signin(client)
    with factory() as session:
        assert session.scalar(select(func.count()).select_from(WebauthnChallenge)) == 1


def test_challenge_is_bound_to_its_purpose(client, owner):
    pair = owner[1]
    device = added(client, pair)
    register = options(client, pair)
    assert_signin_failed(verify(client, register, device.get(register["options"])))

    signin_start = start_signin(client)
    other = Authenticator()
    creation = options(client, pair)["options"]
    creation["challenge"] = signin_start["options"]["challenge"]
    body = {
        "challenge_id": signin_start["challenge_id"],
        "credential": other.create(creation),
        "name": "Phone",
    }
    response = client.post("/api/auth/passkeys", json=body, headers=bearer(pair.access_token))
    assert response.status_code == 400
    assert response.json()["message"] == "Couldn't add the passkey"


def test_unknown_credential_and_user_handle_mismatch(client, owner):
    device = added(client, owner[1])
    stranger = Authenticator()
    stranger.user_handle = device.user_handle
    assert_signin_failed(signin(client, stranger))
    device.user_handle = b"someone else"
    assert_signin_failed(signin(client, device))
    device.user_handle = None
    assert_signin_failed(signin(client, device))


@pytest.mark.parametrize(
    "credential",
    [
        {},
        {"id": "a", "rawId": "a", "type": "public-key", "response": {}},
        {
            "id": "a",
            "rawId": "a",
            "type": "public-key",
            "response": {
                "clientDataJSON": "a",
                "authenticatorData": "a",
                "signature": "a",
                "userHandle": "é",
            },
        },
    ],
)
def test_garbage_credential_is_refused_not_a_server_error(client, owner, credential):
    assert_signin_failed(verify(client, start_signin(client), credential))
    pair = owner[1]
    body = {
        "challenge_id": options(client, pair)["challenge_id"],
        "credential": credential,
        "name": "x",
    }
    response = client.post("/api/auth/passkeys", json=body, headers=bearer(pair.access_token))
    assert response.status_code == 400


def test_unusable_challenge_id(client, owner):
    device = added(client, owner[1])
    start = start_signin(client)
    credential = device.get(start["options"])
    for challenge_id in ("", "nope", "a\x00b"):
        assert_signin_failed(verify(client, {"challenge_id": challenge_id}, credential))


def test_inactive_user_cannot_sign_in(client, factory, owner):
    user, pair = owner
    device = added(client, pair)
    with factory() as session:
        session.get(User, user.id).is_active = False
        session.commit()
    assert_signin_failed(signin(client, device))


# --- adding ---------------------------------------------------------------------------------


@pytest.mark.parametrize(
    "ceremony",
    [{"origin": "http://evil.example"}, {"rp_id": "evil.example"}, {"verified": False}],
    ids=["origin", "rp-id", "no-user-verification"],
)
def test_add_refuses_a_bad_ceremony(client, factory, owner, ceremony):
    response = add(client, owner[1], **ceremony)
    assert response.status_code == 400, response.text
    with factory() as session:
        assert session.scalar(select(Passkey)) is None


def test_oversized_credential_id_is_refused(client, owner):
    device = Authenticator()
    device.credential_id = bytes(1024)
    assert add(client, owner[1], device).status_code == 400


def test_another_users_challenge_is_refused(client, auth_engine, owner):
    _, other = sign_in(auth_engine, "other@example.com")
    start = options(client, owner[1])
    body = {
        "challenge_id": start["challenge_id"],
        "credential": Authenticator().create(start["options"]),
        "name": "Phone",
    }
    response = client.post("/api/auth/passkeys", json=body, headers=bearer(other.access_token))
    assert response.status_code == 400


@pytest.mark.parametrize(
    ("name", "error"),
    [("   ", "Enter a name"), ("x" * 41, "Name is too long (40 characters at most)")],
)
def test_name_rules(client, owner, name, error):
    response = add(client, owner[1], name=name)
    assert response.status_code == 422
    assert response.json()["description"] == f"Name: {error}"


def test_duplicate_credential(client, auth_engine, owner):
    device = added(client, owner[1])
    _, other = sign_in(auth_engine, "other@example.com")
    for pair in (owner[1], other):
        response = add(client, pair, device)
        assert response.status_code == 409
        assert response.json()["message"] == "This passkey is already added"


def test_limit_of_ten(client, factory, owner):
    pair = owner[1]
    for number in range(9):
        added(client, pair, f"Key {number}")
    early = options(client, pair)
    added(client, pair, "Key 9")
    body = {
        "challenge_id": early["challenge_id"],
        "credential": Authenticator().create(early["options"]),
        "name": "Eleventh",
    }
    for response in (
        client.post("/api/auth/passkeys", json=body, headers=bearer(pair.access_token)),
        client.post("/api/auth/passkeys/options", headers=bearer(pair.access_token)),
    ):
        assert response.status_code == 409
        assert response.json()["message"] == "You already have 10 passkeys"
    with factory() as session:
        assert session.scalar(select(func.count()).select_from(Passkey)) == 10


def assert_stale(client, token):
    body = {"challenge_id": "x", "credential": {}, "name": "x"}
    for response in (
        client.post("/api/auth/passkeys/options", headers=bearer(token)),
        client.post("/api/auth/passkeys", json=body, headers=bearer(token)),
    ):
        assert response.status_code == 403, response.text
        assert outcome(response) == {
            "message": "Sign in again to add a passkey",
            "description": "For your security, log out, sign in again, then add the passkey.",
        }


def test_adding_needs_a_recent_sign_in_even_after_a_refresh(client, factory, owner):
    user, _ = owner
    with factory() as session:
        old = auth.issue_token_pair(session, user, now=datetime.now(UTC) - timedelta(minutes=11))
    assert_stale(client, old.access_token)
    refreshed = client.post("/api/auth/refresh", json={"refresh_token": old.refresh_token}).json()
    claims = auth.decode_access_token(refreshed["access_token"])
    assert claims["iat"] - claims["auth_time"] >= 660
    assert claims["sid"] == auth.decode_access_token(old.access_token)["sid"]
    assert_stale(client, refreshed["access_token"])
    assert_stale(client, auth.create_access_token(user)[0])  # no auth_time claim
    with factory() as session:
        recent = auth.issue_token_pair(session, user, now=datetime.now(UTC) - timedelta(minutes=9))
    options(client, recent)


# --- listing and removing -------------------------------------------------------------------


def test_another_users_passkey_is_hidden(client, auth_engine, factory, owner):
    added(client, owner[1])
    _, other = sign_in(auth_engine, "other@example.com")
    assert client.get("/api/auth/passkeys", headers=bearer(other.access_token)).json() == []
    with factory() as session:
        passkey_id = session.scalar(select(Passkey.id))
    for target in (passkey_id, 999_999):
        response = client.delete(f"/api/auth/passkeys/{target}", headers=bearer(other.access_token))
        assert response.status_code == 404
        assert response.json()["message"] == "Passkey not found"
    with factory() as session:
        assert session.scalar(select(Passkey.id)) == passkey_id


def test_removing_revokes_the_other_sessions_only(client, factory, auth_engine, owner):
    user, pair = owner
    device = added(client, pair)
    elsewhere = signin(client, device).json()
    with factory() as session:
        third = auth.issue_token_pair(session, user)
    _, stranger = sign_in(auth_engine, "other@example.com")
    [item] = client.get("/api/auth/passkeys", headers=bearer(pair.access_token)).json()

    response = client.delete(f"/api/auth/passkeys/{item['id']}", headers=bearer(pair.access_token))
    assert response.status_code == 200
    assert response.json()["message"] == "Passkey removed"

    def refresh(token):
        return client.post("/api/auth/refresh", json={"refresh_token": token}).status_code

    assert refresh(elsewhere["refresh_token"]) == 401
    assert refresh(third.refresh_token) == 401
    assert refresh(stranger.refresh_token) == 200
    assert refresh(pair.refresh_token) == 200
    assert_signin_failed(signin(client, device))
    with factory() as session:
        live = session.scalars(
            select(RefreshToken.user_id).where(RefreshToken.revoked_at.is_(None))
        ).all()
    assert user.id in live


def test_a_revoked_sessions_access_token_cannot_add_or_remove(client, factory, owner):
    user, pair = owner
    added(client, pair)
    with factory() as session:
        stolen = auth.issue_token_pair(session, user)
    start = options(client, stolen)
    client.post("/api/auth/logout", json={"refresh_token": stolen.refresh_token})
    body = {
        "challenge_id": start["challenge_id"],
        "credential": Authenticator().create(start["options"]),
        "name": "Intruder",
    }
    headers = bearer(stolen.access_token)
    [item] = client.get("/api/auth/passkeys", headers=headers).json()
    assert client.post("/api/auth/passkeys", json=body, headers=headers).status_code == 401
    assert client.delete(f"/api/auth/passkeys/{item['id']}", headers=headers).status_code == 401
    with factory() as session:
        assert session.scalar(select(func.count()).select_from(Passkey)) == 1


# --- configuration and access ---------------------------------------------------------------


def test_unconfigured_on_vercel_is_503(client, owner, monkeypatch):
    monkeypatch.setenv("VERCEL", "1")
    headers = bearer(owner[1].access_token)
    body = {"challenge_id": "x", "credential": {}, "name": "x"}
    for method, path, payload in (
        ("POST", "/api/auth/passkey/options", None),
        ("POST", "/api/auth/passkey/verify", body),
        ("GET", "/api/auth/passkeys", None),
        ("POST", "/api/auth/passkeys/options", None),
        ("POST", "/api/auth/passkeys", body),
        ("DELETE", "/api/auth/passkeys/1", None),
    ):
        response = client.request(method, path, json=payload, headers=headers)
        assert response.status_code == 503, path
        assert response.json()["message"] == "Passkeys aren't available"


@pytest.mark.parametrize(
    ("base", "expected"),
    [
        (None, service.RelyingParty("localhost", "http://localhost:3000")),
        ("https://App.Example.com/", service.RelyingParty("app.example.com", "https://app.example.com")),
        ("http://127.0.0.1:3010", service.RelyingParty("127.0.0.1", "http://127.0.0.1:3010")),
        ("app.example.com", None),
        ("https://example.com:abc", None),
    ],
)
def test_relying_party(factory, auth_settings, monkeypatch, base, expected):
    monkeypatch.setattr(auth_settings, "web_base_url", base)
    assert service.relying_party() == expected


def test_management_endpoints_need_a_token(client):
    assert client.get("/api/auth/passkeys").status_code == 401
    assert client.post("/api/auth/passkeys/options").status_code == 401
    assert client.delete("/api/auth/passkeys/1").status_code == 401
