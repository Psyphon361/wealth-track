"""WebAuthn passkeys: relying party, single-use challenges, registration and sign-in checks."""

import json
import os
import re
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any
from urllib.parse import urlsplit

from sqlalchemy import Row, delete, func, select
from sqlalchemy.orm import Session
from webauthn import (
    generate_authentication_options,
    generate_registration_options,
    options_to_json,
    verify_authentication_response,
    verify_registration_response,
)
from webauthn.helpers import parse_authentication_credential_json, parse_registration_credential_json
from webauthn.helpers.exceptions import WebAuthnException
from webauthn.helpers.structs import (
    AttestationConveyancePreference,
    AuthenticatorSelectionCriteria,
    AuthenticatorTransport,
    PublicKeyCredentialDescriptor,
    ResidentKeyRequirement,
    UserVerificationRequirement,
)

from app.config import settings
from app.models.passkey import Passkey, WebauthnChallenge
from app.models.user import User
from app.services import auth

RP_NAME = "Wealth Tracker"
LOCAL_BASE_URL = "http://localhost:3000"
CHALLENGE_TTL = timedelta(minutes=5)
RECENT_SIGN_IN = timedelta(minutes=10)
CREDENTIAL_ID_MAX = 1023  # the WebAuthn limit; far longer ids would not fit the unique index
SIGN_IN = "signin"
REGISTER = "register"

_CHALLENGE_ID_RE = re.compile(r"[A-Za-z0-9_-]{1,64}")
_DEFAULT_PORTS = {"http": 80, "https": 443}
# What a malformed or wrong credential can raise.
_BAD_CREDENTIAL = (WebAuthnException, ValueError, TypeError, KeyError, IndexError, AttributeError)


class PasskeyError(Exception):
    """The ceremony failed: bad, expired or reused challenge, or a credential that doesn't verify."""


@dataclass(frozen=True)
class RelyingParty:
    id: str
    origin: str


@dataclass(frozen=True)
class NewCredential:
    credential_id: bytes
    public_key: bytes
    sign_count: int
    transports: list[str]


def relying_party() -> RelyingParty | None:
    """From WEB_BASE_URL only, never from the request. None means passkeys are not configured."""
    base = settings.web_base_url
    if base is None:
        if "VERCEL" in os.environ:
            return None
        base = LOCAL_BASE_URL
    try:
        parts = urlsplit(base.strip())
        port = parts.port
    except ValueError:
        return None
    if parts.scheme not in _DEFAULT_PORTS or not parts.hostname:
        return None
    origin = f"{parts.scheme}://{parts.hostname}"
    if port is not None and port != _DEFAULT_PORTS[parts.scheme]:
        origin += f":{port}"
    return RelyingParty(id=parts.hostname, origin=origin)


def signed_in_recently(claims: dict) -> bool:
    auth_time = claims.get("auth_time")
    if not isinstance(auth_time, int):
        return False
    return auth._now().timestamp() - auth_time <= RECENT_SIGN_IN.total_seconds()


# --- challenges -----------------------------------------------------------------------------


def _new_challenge(session: Session, purpose: str, user_id: int | None) -> tuple[str, bytes]:
    """Add a challenge (dropping expired ones). Never commits."""
    now = auth._now()
    session.execute(delete(WebauthnChallenge).where(WebauthnChallenge.expires_at <= now))
    challenge_id, challenge = secrets.token_urlsafe(32), secrets.token_bytes(32)
    session.add(
        WebauthnChallenge(
            id=challenge_id,
            challenge=challenge,
            purpose=purpose,
            user_id=user_id,
            expires_at=now + CHALLENGE_TTL,
        )
    )
    return challenge_id, challenge


def take_challenge(session: Session, challenge_id: str) -> Row | None:
    """Delete the challenge and return what it held. The caller commits before verifying."""
    if not _CHALLENGE_ID_RE.fullmatch(challenge_id):
        return None
    table = WebauthnChallenge
    return session.execute(
        delete(table)
        .where(table.id == challenge_id)
        .returning(table.challenge, table.purpose, table.user_id, table.expires_at)
    ).first()


def use_challenge(
    session: Session, challenge_id: str, purpose: str, user_id: int | None = None
) -> bytes:
    """Spend the challenge (committed at once, so a failed attempt can't be retried)."""
    row = take_challenge(session, challenge_id)
    session.commit()
    if (
        row is None
        or row.purpose != purpose
        or row.user_id != user_id
        or auth._aware(row.expires_at) <= auth._now()
    ):
        raise PasskeyError("no usable challenge")
    return row.challenge


# --- registration ---------------------------------------------------------------------------


def passkey_count(session: Session, user_id: int) -> int:
    return session.scalar(select(func.count()).select_from(Passkey).where(Passkey.user_id == user_id))


def list_passkeys(session: Session, user_id: int) -> list[Passkey]:
    query = select(Passkey).where(Passkey.user_id == user_id)
    return list(session.scalars(query.order_by(Passkey.created_at, Passkey.id)))


def _transports(values: list[str]) -> list[AuthenticatorTransport] | None:
    known = {item.value for item in AuthenticatorTransport}
    return [AuthenticatorTransport(value) for value in values if value in known] or None


def registration_options(session: Session, user: User, rp: RelyingParty) -> tuple[str, dict[str, Any]]:
    """`user` must be locked (auth.lock_user): the handle is set here once. Never commits."""
    if not user.webauthn_handle:
        user.webauthn_handle = secrets.token_bytes(64)
    challenge_id, challenge = _new_challenge(session, REGISTER, user.id)
    options = generate_registration_options(
        rp_id=rp.id,
        rp_name=RP_NAME,
        user_id=user.webauthn_handle,
        user_name=user.email,
        user_display_name=user.full_name or user.email,
        challenge=challenge,
        attestation=AttestationConveyancePreference.NONE,
        authenticator_selection=AuthenticatorSelectionCriteria(
            resident_key=ResidentKeyRequirement.REQUIRED,
            user_verification=UserVerificationRequirement.REQUIRED,
        ),
        exclude_credentials=[
            PublicKeyCredentialDescriptor(id=p.credential_id, transports=_transports(p.transports))
            for p in list_passkeys(session, user.id)
        ],
    )
    return challenge_id, json.loads(options_to_json(options))


def verify_registration(
    credential: dict[str, Any], challenge: bytes, rp: RelyingParty
) -> NewCredential:
    try:
        parsed = parse_registration_credential_json(credential)
        verified = verify_registration_response(
            credential=parsed,
            expected_challenge=challenge,
            expected_rp_id=rp.id,
            expected_origin=rp.origin,
            require_user_verification=True,
        )
    except _BAD_CREDENTIAL as exc:
        raise PasskeyError("registration did not verify") from exc
    if len(verified.credential_id) > CREDENTIAL_ID_MAX:
        raise PasskeyError("credential id too long")
    return NewCredential(
        credential_id=verified.credential_id,
        public_key=verified.credential_public_key,
        sign_count=verified.sign_count,
        transports=[item.value for item in parsed.response.transports or []],
    )


# --- sign-in --------------------------------------------------------------------------------


def authentication_options(session: Session, rp: RelyingParty) -> tuple[str, dict[str, Any]]:
    """No allowCredentials: the authenticator offers its discoverable credentials. Never commits."""
    challenge_id, challenge = _new_challenge(session, SIGN_IN, None)
    options = generate_authentication_options(
        rp_id=rp.id,
        challenge=challenge,
        user_verification=UserVerificationRequirement.REQUIRED,
    )
    return challenge_id, json.loads(options_to_json(options))


def sign_in(
    session: Session, credential: dict[str, Any], challenge: bytes, rp: RelyingParty
) -> User:
    """Check the assertion and record its use. Returns the user, still locked; never commits."""
    try:
        parsed = parse_authentication_credential_json(credential)
        by_credential = select(Passkey).where(Passkey.credential_id == parsed.raw_id)
        passkey = session.scalar(by_credential)
        if passkey is None:
            raise PasskeyError("unknown credential")
        user = auth.lock_user(session, passkey.user_id)
        # Read again under the lock: the passkey may have been removed meanwhile.
        passkey = session.scalar(by_credential.execution_options(populate_existing=True))
        if passkey is None or user is None or not user.is_active:
            raise PasskeyError("passkey removed or account inactive")
        if not user.webauthn_handle or parsed.response.user_handle != user.webauthn_handle:
            raise PasskeyError("user handle mismatch")
        verified = verify_authentication_response(
            credential=parsed,
            expected_challenge=challenge,
            expected_rp_id=rp.id,
            expected_origin=rp.origin,
            credential_public_key=passkey.public_key,
            credential_current_sign_count=passkey.sign_count,
            require_user_verification=True,
        )
    except _BAD_CREDENTIAL as exc:
        raise PasskeyError("sign-in did not verify") from exc
    now: datetime = auth._now()
    passkey.sign_count = verified.new_sign_count
    passkey.last_used_at = now
    user.last_login_at = now
    return user
