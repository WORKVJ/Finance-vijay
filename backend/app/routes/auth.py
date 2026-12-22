from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import select

from ..auth import (
    COOKIE_NAME,
    DUMMY_HASH,
    SESSION_DAYS,
    CurrentUser,
    end_other_sessions,
    end_session,
    hash_password,
    login_limiter,
    start_session,
    verify_password,
)
from ..database import ON_VERCEL
from ..models import Setting, User
from .common import DB

router = APIRouter(prefix="/api/auth", tags=["auth"])


def client_address(request: Request) -> str:
    if ON_VERCEL:
        # Vercel sets this header itself, so it can't be forged by the caller.
        forwarded = request.headers.get("x-real-ip") or request.headers.get("x-forwarded-for", "")
        if forwarded:
            return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def is_https(request: Request) -> bool:
    # Render and Vercel end HTTPS at their proxy and pass the request on.
    forwarded = request.headers.get("x-forwarded-proto", "").split(",")[0].strip()
    return request.url.scheme == "https" or forwarded == "https"


class LoginIn(BaseModel):
    username: str = Field(min_length=1, max_length=40)
    password: str = Field(min_length=1, max_length=200)


class UserOut(BaseModel):
    username: str


class PasswordChangeIn(BaseModel):
    current_password: str = Field(min_length=1, max_length=200)
    new_password: str = Field(min_length=6, max_length=200)


@router.post("/login", response_model=UserOut)
def login(data: LoginIn, request: Request, response: Response, db: DB):
    client = client_address(request)
    login_limiter.check(client)

    user = db.scalar(select(User).where(User.username == data.username.strip().lower()))
    password_ok = verify_password(data.password, user.password_hash if user else DUMMY_HASH)
    if user is None or not password_ok:
        login_limiter.failed(client)
        raise HTTPException(status_code=401, detail="Wrong username or password.")

    login_limiter.succeeded(client)
    response.set_cookie(
        COOKIE_NAME,
        start_session(db, user),
        max_age=SESSION_DAYS * 24 * 60 * 60,
        httponly=True,
        samesite="lax",
        secure=is_https(request),
        path="/",
    )
    return UserOut(username=user.username)


@router.post("/logout", status_code=204)
def logout(request: Request, db: DB):
    end_session(db, request.cookies.get(COOKIE_NAME))
    response = Response(status_code=204)
    response.delete_cookie(COOKIE_NAME, path="/")
    return response


@router.get("/me", response_model=UserOut)
def me(user: CurrentUser):
    return UserOut(username=user.username)


@router.post("/password", status_code=204)
def change_password(data: PasswordChangeIn, request: Request, user: CurrentUser, db: DB):
    if not verify_password(data.current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is wrong.")
    user.password_hash = hash_password(data.new_password)
    if (flag := db.get(Setting, "password_is_default")) is not None:
        db.delete(flag)
    # Other phones and browsers have to log in again with the new password.
    end_other_sessions(db, user, keep_token=request.cookies.get(COOKIE_NAME))
    db.commit()
    return Response(status_code=204)
