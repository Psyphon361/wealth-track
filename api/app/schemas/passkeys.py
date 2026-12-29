"""Passkey request and response models and messages (SPEC §7)."""

from datetime import datetime
from typing import Any

from pydantic import BaseModel, field_validator
from pydantic_core import PydanticCustomError

from app.schemas.messages import Outcome

PASSKEY_NAME_MAX = 40
PASSKEY_LIMIT = 10

PASSKEY_NAME_REQUIRED_ERROR = "Enter a name"
PASSKEY_NAME_LENGTH_ERROR = "Name is too long (40 characters at most)"

PASSKEY_UNAVAILABLE_MESSAGE = "Passkeys aren't available"
PASSKEY_UNAVAILABLE_DESCRIPTION = "Continue with Google instead."
PASSKEY_SIGNIN_FAILED_MESSAGE = "Passkey sign-in failed"
PASSKEY_SIGNIN_FAILED_DESCRIPTION = "Try again, or continue with Google."
PASSKEY_ADD_FAILED_MESSAGE = "Couldn't add the passkey"
PASSKEY_ADD_FAILED_DESCRIPTION = "The request failed or expired. Try again."
PASSKEY_STALE_MESSAGE = "Sign in again to add a passkey"
PASSKEY_STALE_DESCRIPTION = "For your security, log out, sign in again, then add the passkey."
PASSKEY_LIMIT_MESSAGE = "You already have 10 passkeys"
PASSKEY_LIMIT_DESCRIPTION = "Remove one before adding another."
PASSKEY_DUPLICATE_MESSAGE = "This passkey is already added"
PASSKEY_DUPLICATE_DESCRIPTION = "Use a different device or password manager."
PASSKEY_NOT_FOUND_MESSAGE = "Passkey not found"
PASSKEY_NOT_FOUND_DESCRIPTION = "It may have been removed already."
PASSKEY_ADDED_MESSAGE = "Passkey added"
PASSKEY_ADDED_DESCRIPTION = "You can now sign in with it."
PASSKEY_REMOVED_MESSAGE = "Passkey removed"
PASSKEY_REMOVED_DESCRIPTION = "Your other sessions were logged out."


class PasskeyOptionsOut(BaseModel):
    challenge_id: str
    options: dict[str, Any]


class PasskeyVerifyIn(BaseModel):
    challenge_id: str
    credential: dict[str, Any]


class PasskeyCreateIn(PasskeyVerifyIn):
    name: str

    @field_validator("name")
    @classmethod
    def check_name(cls, value: str) -> str:
        name = " ".join(value.replace("\x00", "").split())
        if not name:
            raise PydanticCustomError("required_name", PASSKEY_NAME_REQUIRED_ERROR)
        if len(name) > PASSKEY_NAME_MAX:
            raise PydanticCustomError("name_too_long", PASSKEY_NAME_LENGTH_ERROR)
        return name


class PasskeyItem(BaseModel):
    id: int
    name: str
    created_at: datetime
    last_used_at: datetime | None = None


class PasskeyOutcome(Outcome):
    passkey: PasskeyItem
