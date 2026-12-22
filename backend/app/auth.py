"""Login: password hashing, cookie sessions and a guard against password guessing."""

import hashlib
import hmac
import secrets
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
from typing import Annotated

from fastapi import Depends, HTTPException, Request
from sqlalchemy import delete
from sqlalchemy.orm import Session

from .database import get_db
from .models import LoginSession, User

COOKIE_NAME = "paisa_session"
SESSION_DAYS = 30
PBKDF2_ITERATIONS = 600_000


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, PBKDF2_ITERATIONS)
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        algorithm, iterations, salt_hex, digest_hex = stored.split("$")
    except ValueError:
        return False
    if algorithm != "pbkdf2_sha256":
        return False
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt_hex), int(iterations))
    return hmac.compare_digest(digest.hex(), digest_hex)


# Checked against when the username doesn't exist, so a wrong username takes as
# long to reject as a wrong password.
DUMMY_HASH = hash_password(secrets.token_hex(8))


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def start_session(db: Session, user: User) -> str:
    db.execute(delete(LoginSession).where(LoginSession.expires_at < _now()))
    token = secrets.token_urlsafe(32)
    db.add(
        LoginSession(
            token_hash=_token_hash(token),
            user_id=user.id,
            expires_at=_now() + timedelta(days=SESSION_DAYS),
        )
    )
    db.commit()
    return token


def end_session(db: Session, token: str | None) -> None:
    if token:
        db.execute(delete(LoginSession).where(LoginSession.token_hash == _token_hash(token)))
        db.commit()


def end_other_sessions(db: Session, user: User, keep_token: str | None) -> None:
    db.execute(
        delete(LoginSession).where(
            LoginSession.user_id == user.id,
            LoginSession.token_hash != _token_hash(keep_token or ""),
        )
    )


def require_user(request: Request, db: Annotated[Session, Depends(get_db)]) -> User:
    token = request.cookies.get(COOKIE_NAME)
    if token:
        session = db.get(LoginSession, _token_hash(token))
        if session is not None and session.expires_at > _now():
            user = db.get(User, session.user_id)
            if user is not None:
                return user
    raise HTTPException(status_code=401, detail="Please log in.")


CurrentUser = Annotated[User, Depends(require_user)]


class LoginLimiter:
    """Blocks an address for a while after too many wrong passwords."""

    def __init__(self, max_failures: int = 8, window_seconds: int = 15 * 60):
        self.max_failures = max_failures
        self.window = window_seconds
        self._failures: dict[str, deque] = defaultdict(deque)

    def _recent(self, key: str) -> deque:
        attempts = self._failures[key]
        while attempts and attempts[0] < time.monotonic() - self.window:
            attempts.popleft()
        return attempts

    def check(self, key: str) -> None:
        if len(self._recent(key)) >= self.max_failures:
            raise HTTPException(
                status_code=429, detail="Too many wrong attempts. Wait 15 minutes and try again."
            )

    def failed(self, key: str) -> None:
        self._recent(key).append(time.monotonic())

    def succeeded(self, key: str) -> None:
        self._failures.pop(key, None)


login_limiter = LoginLimiter()
