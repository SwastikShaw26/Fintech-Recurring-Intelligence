"""Authentication routes for user registration, login, logout and profile fetching."""

from fastapi import APIRouter, Header, HTTPException, Request
from pydantic import BaseModel
from typing import Optional

from src.auth import (
    authenticate_user,
    bearer_token,
    get_user_by_id,
    register_user,
    revoke_token,
    verify_token,
)
from src.auth_rate_limit import (
    LOGIN_MAX_PER_IP,
    LOGIN_MAX_PER_IP_EMAIL,
    LOGIN_WINDOW_SECONDS,
    REGISTER_MAX_PER_IP,
    REGISTER_WINDOW_SECONDS,
    client_address,
    login_rate_limiter,
    register_rate_limiter,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])


class RegisterRequest(BaseModel):
    email: str
    password: str
    full_name: Optional[str] = ""


class LoginRequest(BaseModel):
    email: str
    password: str


def _enforce_rate_limit(limiter, key: str, limit: int, window_seconds: int, detail: str) -> None:
    retry_after = limiter.hit(key, limit=limit, window_seconds=window_seconds)
    if retry_after is not None:
        raise HTTPException(
            status_code=429,
            detail=detail.format(seconds=retry_after),
            headers={"Retry-After": str(retry_after)},
        )


def get_current_user(authorization: Optional[str] = Header(None)) -> Optional[dict]:
    """Dependency helper to extract the active authenticated user from Authorization header."""
    token = bearer_token(authorization)
    if not token:
        return None
    payload = verify_token(token)
    if not payload:
        return None
    return get_user_by_id(payload["uid"])


@router.post("/register")
def register(req: RegisterRequest, request: Request = None):
    ip = client_address(request)
    _enforce_rate_limit(
        register_rate_limiter,
        f"ip:{ip}",
        REGISTER_MAX_PER_IP,
        REGISTER_WINDOW_SECONDS,
        "Too many account requests from this address. Try again in {seconds} seconds.",
    )
    try:
        user_data = register_user(req.email, req.password, req.full_name or "")
        return user_data
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/login")
def login(req: LoginRequest, request: Request = None):
    ip = client_address(request)
    email_key = req.email.strip().lower()[:254] if isinstance(req.email, str) else ""
    _enforce_rate_limit(
        login_rate_limiter,
        f"ip:{ip}",
        LOGIN_MAX_PER_IP,
        LOGIN_WINDOW_SECONDS,
        "Too many sign-in attempts from this address. Try again in {seconds} seconds.",
    )
    _enforce_rate_limit(
        login_rate_limiter,
        f"ip-email:{ip}:{email_key}",
        LOGIN_MAX_PER_IP_EMAIL,
        LOGIN_WINDOW_SECONDS,
        "Too many sign-in attempts for this account. Try again in {seconds} seconds.",
    )
    try:
        user_data = authenticate_user(req.email, req.password)
        return user_data
    except ValueError as exc:
        raise HTTPException(status_code=401, detail=str(exc), headers={"WWW-Authenticate": "Bearer"})


@router.post("/logout")
def logout(authorization: Optional[str] = Header(None)):
    token = bearer_token(authorization)
    revoked = bool(token and revoke_token(token))
    return {"status": "ok", "revoked": revoked}


@router.get("/me")
def get_me(authorization: Optional[str] = Header(None)):
    user = get_current_user(authorization)
    if not user:
        raise HTTPException(status_code=401, detail="Authentication token invalid or expired.")
    return user
