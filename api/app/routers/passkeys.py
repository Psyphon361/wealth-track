"""/api/auth passkey endpoints: sign in with a passkey, and list, add and remove passkeys."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import current_session, current_user
from app.models.passkey import Passkey
from app.models.user import User
from app.routers.auth import TokenOut, _error, _token_out
from app.schemas import passkeys as schemas
from app.schemas.messages import Outcome
from app.services import auth, passkeys

router = APIRouter(prefix="/auth", tags=["auth"])


def relying_party() -> passkeys.RelyingParty:
    rp = passkeys.relying_party()
    if rp is None:
        raise _error(503, schemas.PASSKEY_UNAVAILABLE_MESSAGE, schemas.PASSKEY_UNAVAILABLE_DESCRIPTION)
    return rp


def recent_session(session: tuple[User, dict] = Depends(current_session)) -> tuple[User, dict]:
    """For adding a passkey: the sign-in (not the last refresh) must be recent."""
    if not passkeys.signed_in_recently(session[1]):
        raise _error(403, schemas.PASSKEY_STALE_MESSAGE, schemas.PASSKEY_STALE_DESCRIPTION)
    return session


def _lock_session(db: Session, user_id: int, claims: dict) -> tuple[User, str]:
    """Lock the user and check the caller's session wasn't revoked while its token is still valid."""
    user = auth.lock_user(db, user_id)
    sid = claims.get("sid")
    if user is None or not user.is_active or not sid or not auth.has_live_session(db, user_id, sid):
        db.rollback()
        raise HTTPException(status_code=401, detail="Unauthorized")
    return user, sid


def _item(passkey: Passkey) -> schemas.PasskeyItem:
    return schemas.PasskeyItem(
        id=passkey.id,
        name=passkey.name,
        created_at=auth._aware(passkey.created_at),
        last_used_at=auth._aware(passkey.last_used_at) if passkey.last_used_at else None,
    )


@router.post("/passkey/options", response_model=schemas.PasskeyOptionsOut)
def signin_options(
    rp: passkeys.RelyingParty = Depends(relying_party), db: Session = Depends(get_db)
) -> schemas.PasskeyOptionsOut:
    challenge_id, options = passkeys.authentication_options(db, rp)
    db.commit()
    return schemas.PasskeyOptionsOut(challenge_id=challenge_id, options=options)


@router.post("/passkey/verify", response_model=TokenOut)
def signin_verify(
    body: schemas.PasskeyVerifyIn,
    rp: passkeys.RelyingParty = Depends(relying_party),
    db: Session = Depends(get_db),
) -> TokenOut:
    try:
        challenge = passkeys.use_challenge(db, body.challenge_id, passkeys.SIGN_IN)
        user = passkeys.sign_in(db, body.credential, challenge, rp)
    except passkeys.PasskeyError:
        db.rollback()
        raise _error(
            401, schemas.PASSKEY_SIGNIN_FAILED_MESSAGE, schemas.PASSKEY_SIGNIN_FAILED_DESCRIPTION
        ) from None
    # Commits the sign-in record and the new session together, under the user lock.
    return _token_out(user, auth.issue_token_pair(db, user))


@router.get(
    "/passkeys", response_model=list[schemas.PasskeyItem], dependencies=[Depends(relying_party)]
)
def list_passkeys(
    user: User = Depends(current_user), db: Session = Depends(get_db)
) -> list[schemas.PasskeyItem]:
    return [_item(passkey) for passkey in passkeys.list_passkeys(db, user.id)]


def _check_limit(db: Session, user_id: int) -> None:
    if passkeys.passkey_count(db, user_id) >= schemas.PASSKEY_LIMIT:
        db.rollback()
        raise _error(409, schemas.PASSKEY_LIMIT_MESSAGE, schemas.PASSKEY_LIMIT_DESCRIPTION)


@router.post("/passkeys/options", response_model=schemas.PasskeyOptionsOut)
def register_options(
    session: tuple[User, dict] = Depends(recent_session),
    rp: passkeys.RelyingParty = Depends(relying_party),
    db: Session = Depends(get_db),
) -> schemas.PasskeyOptionsOut:
    user, _ = _lock_session(db, session[0].id, session[1])
    _check_limit(db, user.id)
    challenge_id, options = passkeys.registration_options(db, user, rp)
    db.commit()
    return schemas.PasskeyOptionsOut(challenge_id=challenge_id, options=options)


@router.post("/passkeys", response_model=schemas.PasskeyOutcome, status_code=201)
def register(
    body: schemas.PasskeyCreateIn,
    session: tuple[User, dict] = Depends(recent_session),
    rp: passkeys.RelyingParty = Depends(relying_party),
    db: Session = Depends(get_db),
) -> schemas.PasskeyOutcome:
    user_id, claims = session[0].id, session[1]
    duplicate = (409, schemas.PASSKEY_DUPLICATE_MESSAGE, schemas.PASSKEY_DUPLICATE_DESCRIPTION)
    try:
        challenge = passkeys.use_challenge(db, body.challenge_id, passkeys.REGISTER, user_id)
        new = passkeys.verify_registration(body.credential, challenge, rp)
    except passkeys.PasskeyError:
        raise _error(
            400, schemas.PASSKEY_ADD_FAILED_MESSAGE, schemas.PASSKEY_ADD_FAILED_DESCRIPTION
        ) from None
    _lock_session(db, user_id, claims)
    if db.scalar(select(Passkey.id).where(Passkey.credential_id == new.credential_id)) is not None:
        db.rollback()
        raise _error(*duplicate)
    _check_limit(db, user_id)
    passkey = Passkey(
        user_id=user_id,
        credential_id=new.credential_id,
        public_key=new.public_key,
        sign_count=new.sign_count,
        transports=new.transports,
        name=body.name,
        created_at=auth._now(),
    )
    db.add(passkey)
    try:
        db.commit()
    except IntegrityError:
        # Another account registered the same credential id at the same moment.
        db.rollback()
        raise _error(*duplicate) from None
    return schemas.PasskeyOutcome(
        message=schemas.PASSKEY_ADDED_MESSAGE,
        description=schemas.PASSKEY_ADDED_DESCRIPTION,
        passkey=_item(passkey),
    )


@router.delete(
    "/passkeys/{passkey_id}", response_model=Outcome, dependencies=[Depends(relying_party)]
)
def remove_passkey(
    passkey_id: int,
    session: tuple[User, dict] = Depends(current_session),
    db: Session = Depends(get_db),
) -> Outcome:
    user, sid = _lock_session(db, session[0].id, session[1])
    passkey = db.scalar(
        select(Passkey).where(Passkey.id == passkey_id, Passkey.user_id == user.id)
    )
    if passkey is None:
        db.rollback()
        raise _error(404, schemas.PASSKEY_NOT_FOUND_MESSAGE, schemas.PASSKEY_NOT_FOUND_DESCRIPTION)
    db.delete(passkey)
    auth.revoke_user_sessions(db, user.id, auth._now(), keep_family=sid)
    db.commit()
    return Outcome(
        message=schemas.PASSKEY_REMOVED_MESSAGE, description=schemas.PASSKEY_REMOVED_DESCRIPTION
    )
