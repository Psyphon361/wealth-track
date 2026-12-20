from datetime import UTC, datetime

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel, field_validator
from pydantic_core import PydanticCustomError
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.db import get_db
from app.deps import current_user
from app.models.user import User
from app.schemas.messages import Outcome
from app.schemas.password_reset import (
    FORGOT_SENT_DESCRIPTION,
    FORGOT_SENT_MESSAGE,
    RESET_BAD_TOKEN_DESCRIPTION,
    RESET_BAD_TOKEN_MESSAGE,
    RESET_DONE_DESCRIPTION,
    RESET_DONE_MESSAGE,
    RESET_UNAVAILABLE_DESCRIPTION,
    RESET_UNAVAILABLE_MESSAGE,
    ForgotPasswordIn,
    ResetPasswordIn,
)
from app.services import auth, email, google_auth, password_reset

router = APIRouter(prefix="/auth", tags=["auth"])


def _email(value: str) -> str:
    address = auth.normalise_email(value)
    if not auth.is_valid_email(address):
        raise PydanticCustomError("invalid_email", auth.INVALID_EMAIL)
    return address


def clean_name(value: str) -> str:
    name = " ".join(value.split())
    if not name:
        raise PydanticCustomError("required_name", "Enter your name")
    if len(name) > 80:
        raise PydanticCustomError("name_too_long", "Name is too long (80 characters at most)")
    return name


class SignupIn(BaseModel):
    email: str
    password: str
    full_name: str | None = None

    @field_validator("full_name")
    @classmethod
    def check_full_name(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
        return clean_name(value)

    @field_validator("email")
    @classmethod
    def check_email(cls, value: str) -> str:
        return _email(value)

    @field_validator("password")
    @classmethod
    def check_password(cls, value: str) -> str:
        message = auth.password_error(value)
        if message:
            raise PydanticCustomError("invalid_password", message)
        return value


class LoginIn(BaseModel):
    email: str
    password: str

    @field_validator("email")
    @classmethod
    def check_email(cls, value: str) -> str:
        return _email(value)

    @field_validator("password")
    @classmethod
    def check_password(cls, value: str) -> str:
        if not value:
            raise PydanticCustomError("required", "Required")
        return value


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


@router.post("/signup", response_model=TokenOut, status_code=201)
def signup(body: SignupIn, db: Session = Depends(get_db)) -> TokenOut:
    if body.email not in settings.allowed_emails:
        raise _error(403, "Sign-ups are invite-only", "This email isn't on the invite list.")
    if auth.get_user_by_email(db, body.email) is not None:
        raise _error(409, "An account with this email already exists", "Log in instead.")
    user = User(
        email=body.email,
        password_hash=auth.hash_password(body.password),
        full_name=body.full_name,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise _error(409, "An account with this email already exists", "Log in instead.") from None
    return _token_out(user, auth.issue_token_pair(db, user))


@router.post("/login", response_model=TokenOut)
def login(body: LoginIn, db: Session = Depends(get_db)) -> TokenOut:
    if auth.is_rate_limited(db, body.email):
        raise _error(429, "Too many attempts", "Wait 15 minutes and try again.")
    refused = _error(401, "Incorrect email or password", "Check your details and try again.")
    user = auth.get_user_by_email(db, body.email)
    verified_hash = None
    if user is None:
        auth.verify_unknown_user(body.password)
        ok = False
    else:
        # Kept as a string: the locking read below refreshes this same object.
        verified_hash = user.password_hash
        ok = auth.verify_password(verified_hash, body.password) and user.is_active
    auth.record_attempt(db, body.email, ok)
    if not ok or user is None:
        raise refused
    # Check again under the user lock: a password reset may have run since the first check.
    # Nothing commits until issue_token_pair, so the lock is held until the tokens exist.
    user = auth.lock_user(db, user.id)
    if not (
        user is not None
        and user.is_active
        and (
            user.password_hash == verified_hash
            or auth.verify_password(user.password_hash, body.password)
        )
    ):
        db.rollback()
        auth.record_attempt(db, body.email, False)
        raise refused
    if user.password_hash and auth.needs_rehash(user.password_hash):
        user.password_hash = auth.hash_password(body.password)
    user.last_login_at = datetime.now(UTC)
    return _token_out(user, auth.issue_token_pair(db, user))


def _require_email() -> None:
    if not email.is_configured():
        raise _error(503, RESET_UNAVAILABLE_MESSAGE, RESET_UNAVAILABLE_DESCRIPTION)


@router.post("/forgot-password", response_model=Outcome)
def forgot_password(
    body: ForgotPasswordIn, background: BackgroundTasks, db: Session = Depends(get_db)
) -> Outcome:
    _require_email()
    mail = password_reset.create_reset(db, body.email)
    if mail is not None:
        background.add_task(password_reset.send_reset_link, mail.to, mail.link)
    # The same answer whether or not the account exists or a limit was hit.
    return Outcome(message=FORGOT_SENT_MESSAGE, description=FORGOT_SENT_DESCRIPTION)


@router.post("/reset-password", response_model=Outcome)
def reset_password(
    body: ResetPasswordIn, background: BackgroundTasks, db: Session = Depends(get_db)
) -> Outcome:
    _require_email()
    address = password_reset.reset_password(db, body.token, body.password)
    if address is None:
        raise _error(400, RESET_BAD_TOKEN_MESSAGE, RESET_BAD_TOKEN_DESCRIPTION)
    background.add_task(password_reset.send_changed_notice, address)
    return Outcome(message=RESET_DONE_MESSAGE, description=RESET_DONE_DESCRIPTION)


@router.post("/google", response_model=TokenOut)
def google_login(body: GoogleIn, db: Session = Depends(get_db)) -> TokenOut:
    if not settings.google_client_id or not settings.google_client_secret:
        raise _error(503, "Google sign-in isn't configured", "Use your email and password for now.")
    failed = _error(401, "Google sign-in failed", "Try again, or log in with your email.")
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
        raise _error(401, "Incorrect email or password", "Check your details and try again.") from None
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
