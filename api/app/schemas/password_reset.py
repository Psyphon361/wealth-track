"""Password reset request bodies and messages."""

from pydantic import BaseModel, field_validator
from pydantic_core import PydanticCustomError

from app.services import auth

FORGOT_SENT_MESSAGE = "Check your email"
FORGOT_SENT_DESCRIPTION = (
    "If an account exists for that address, we've sent a reset link. It expires in 30 minutes."
)
RESET_DONE_MESSAGE = "Password updated"
RESET_DONE_DESCRIPTION = "Log in with your new password."
RESET_BAD_TOKEN_MESSAGE = "This reset link is invalid or has expired"
RESET_BAD_TOKEN_DESCRIPTION = "Request a new one."
RESET_UNAVAILABLE_MESSAGE = "Password reset isn't available"
RESET_UNAVAILABLE_DESCRIPTION = "Try again later."


class ForgotPasswordIn(BaseModel):
    email: str

    @field_validator("email")
    @classmethod
    def check_email(cls, value: str) -> str:
        # Imported here: routers/auth.py will import this module (T2), so top level would be circular.
        from app.routers.auth import INVALID_EMAIL

        email = auth.normalise_email(value)
        if not auth.is_valid_email(email):
            raise PydanticCustomError("invalid_email", INVALID_EMAIL)
        return email


class ResetPasswordIn(BaseModel):
    token: str
    password: str

    @field_validator("token")
    @classmethod
    def check_token(cls, value: str) -> str:
        if not value:
            raise PydanticCustomError("required", "Required")
        return value

    @field_validator("password")
    @classmethod
    def check_password(cls, value: str) -> str:
        message = auth.password_error(value)
        if message:
            raise PydanticCustomError("invalid_password", message)
        return value
