from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, field_validator
from pydantic_core import PydanticCustomError
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.db import get_db
from app.deps import current_user
from app.models.user import User
from app.schemas.messages import Outcome
from app.services import auth, google_auth

router = APIRouter(prefix="/auth", tags=["auth"])


def clean_name(value: str) -> str:
    name = " ".join(value.split())
    if not name:
        raise PydanticCustomError("required_name", "Enter your name")
    if len(name) > 80:
        raise PydanticCustomError("name_too_long", "Name is too long (80 characters at most)")
    return name


class RefreshIn(BaseModel):
    refresh_token: str

    @field_validator("refresh_token")
    @classmethod
    def check_token(cls, value: str) -> str:
        if not value:
            raise PydanticCustomError("required", "Required")
        return value


class GoogleIn(BaseModel):
    code: str
    code_verifier: str
    redirect_uri: str

    @field_validator("code")
    @classmethod
    def check_code(cls, value: str) -> str:
        if not value:
            raise PydanticCustomError("required", "Required")
        return value

    @field_validator("code_verifier")
    @classmethod
    def check_verifier(cls, value: str) -> str:
        if not 43 <= len(value) <= 128:
            raise PydanticCustomError("invalid_verifier", "Invalid code verifier")
        return value

    @field_validator("redirect_uri")
    @classmethod
    def check_redirect(cls, value: str) -> str:
        if not value.startswith(("http://", "https://")):
            raise PydanticCustomError("invalid_redirect", "Invalid redirect URI")
        return value


class UserOut(BaseModel):
    id: int
    email: str
    full_name: str | None = None


class NameIn(BaseModel):
    full_name: str

    @field_validator("full_name")
    @classmethod
    def check_full_name(cls, value: str) -> str:
        return clean_name(value)


class NameOut(Outcome):
    user: UserOut


def _user_out(user: User) -> UserOut:
    return UserOut(id=user.id, email=user.email, full_name=user.full_name)


class TokenOut(BaseModel):
    access_token: str
    access_expires_at: datetime
    refresh_token: str
    refresh_expires_at: datetime
    user: UserOut


def _token_out(user: User, pair: auth.TokenPair) -> TokenOut:
    return TokenOut(
        access_token=pair.access_token,
        access_expires_at=pair.access_expires_at,
        refresh_token=pair.refresh_token,
        refresh_expires_at=pair.refresh_expires_at,
        user=_user_out(user),
    )


def _error(status: int, message: str, description: str) -> HTTPException:
    return HTTPException(status_code=status, detail={"message": message, "description": description})


@router.post("/google", response_model=TokenOut)
def google_login(body: GoogleIn, db: Session = Depends(get_db)) -> TokenOut:
    if not settings.google_client_id or not settings.google_client_secret:
        raise _error(503, "Google sign-in isn't configured", "Use a passkey, or try again later.")
    failed = _error(401, "Google sign-in failed", "Try again, or use a passkey.")
    try:
        id_token = google_auth.exchange_code(body.code, body.code_verifier, body.redirect_uri)
        claims = google_auth.verify_id_token(id_token)
        user = google_auth.sign_in_with_google(db, claims, settings.allowed_emails)
    except google_auth.GoogleAuthError:
        raise failed from None
    except google_auth.GoogleEmailNotVerified:
        raise _error(
            403, "Google email not verified", "Verify your email with Google, then try again."
        ) from None
    except google_auth.NotAllowlisted:
        raise _error(403, "Sign-ups are invite-only", "This email isn't on the invite list.") from None
    except google_auth.InactiveUser:
        raise _error(401, "Google sign-in failed", "This account isn't active.") from None
    except IntegrityError:
        db.rollback()
        raise failed from None
    return _token_out(user, auth.issue_token_pair(db, user))


@router.post("/refresh",response_model=TokenOut)
def refresh(body: RefreshIn, db: Session = Depends(get_db)) -> TokenOut:
    result = auth.rotate_refresh(db, body.refresh_token)
    if result is None:
        raise HTTPException(status_code=401, detail="Unauthorized")
    user, pair = result
    return _token_out(user, pair)


@router.post("/logout", response_model=Outcome)
def logout(body: RefreshIn, db: Session = Depends(get_db)) -> Outcome:
    auth.revoke_family(db, body.refresh_token)
    return Outcome(message="Logged out", description="You have been logged out.")


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(current_user)) -> UserOut:
    return _user_out(user)


@router.patch("/me", response_model=NameOut)
def update_me(
    body: NameIn, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> NameOut:
    user.full_name = body.full_name
    db.add(user)
    db.commit()
    return NameOut(message="Name updated", description=body.full_name, user=_user_out(user))
