import hashlib
import hmac
import json
import time

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text

from src import auth_rate_limit
from src.auth_rate_limit import SlidingWindowRateLimiter, reset_auth_rate_limits
from src.api import app


class FakeClock:
    def __init__(self, now=0.0):
        self.now = now

    def __call__(self):
        return self.now

    def advance(self, seconds):
        self.now += seconds


@pytest.fixture
def auth_db(tmp_path, monkeypatch):
    import src.auth as auth

    test_engine = create_engine(
        f"sqlite:///{tmp_path / 'users.db'}",
        connect_args={"check_same_thread": False},
    )
    monkeypatch.setattr(auth, "engine", test_engine)
    monkeypatch.setattr(auth, "_dummy_digest", None)
    auth.init_db()
    reset_auth_rate_limits()
    yield auth
    reset_auth_rate_limits()
    test_engine.dispose()


@pytest.fixture
def fast_auth_db(auth_db, monkeypatch):
    # Keep 100,000 rounds only for tests that exercise rate-limit plumbing.
    monkeypatch.setattr(auth_db, "DEFAULT_PBKDF2_ITERATIONS", 100_000)
    return auth_db


def test_default_password_hashing_uses_stronger_work_factor(auth_db):
    auth = auth_db
    assert auth.DEFAULT_PBKDF2_ITERATIONS >= 600_000
    assert auth.TOKEN_EXPIRY_SECONDS <= 24 * 3600
    assert auth.TOKEN_EXPIRY_SECONDS >= 300

    digest, salt = auth.hash_password("Correct Horse Battery Staple 9")
    assert len(digest) == 64
    record, salt2 = auth._new_password_record("Correct Horse Battery Staple 9")
    assert record.startswith(f"pbkdf2_sha256${auth.DEFAULT_PBKDF2_ITERATIONS}$")
    assert salt2 and len(salt2) == 32
    assert auth.verify_password("Correct Horse Battery Staple 9", record, salt2) is True
    assert auth.verify_password("Wrong Password 12345", record, salt2) is False
    assert auth.password_needs_rehash(record) is False
    assert len(salt) == 32


def test_password_policy_rejects_weak_registrations(auth_db):
    auth = auth_db
    weak_cases = [
        ("short1", "Password must be at least 10 characters long."),
        ("A" * 129, "Password must be at most 128 characters long."),
        ("          ", "Password cannot be blank."),
        ("Password123", "Choose a less common password."),
        ("aaaaaaaaaaaa", "Choose a less predictable password."),
    ]
    for password, message in weak_cases:
        with pytest.raises(ValueError, match=message):
            auth.register_user("policy@example.com", password, "Policy User")
    with pytest.raises(ValueError, match="must not match your email address"):
        auth.register_user("longlocalpart@example.com", "longlocalpart", "Policy User")

    created = auth.register_user("policy@example.com", "S3cure-Passphrase-42", "Policy User")
    assert created["email"] == "policy@example.com"
    with pytest.raises(ValueError, match="already exists"):
        auth.register_user("POLICY@example.com", "S3cure-Passphrase-42", "Other")
    assert auth.authenticate_user("policy@example.com", "S3cure-Passphrase-42")["user_id"] == created["user_id"]


def test_legacy_100k_password_hash_still_authenticates_and_upgrades(fast_auth_db):
    auth = fast_auth_db
    legacy_digest, salt = auth.hash_password("LegacyPass-12345", iterations=100_000)
    assert len(legacy_digest) == 64 and "$" not in legacy_digest
    assert auth.verify_password("LegacyPass-12345", legacy_digest, salt) is True
    assert auth.verify_password("WrongLegacy-12345", legacy_digest, salt) is False
    assert auth.password_needs_rehash(legacy_digest) is True
    assert auth.verify_password("x", "not-a-valid-hash", salt) is False

    with auth.engine.begin() as connection:
        connection.execute(text("""
            INSERT INTO finsight_users (user_id, email, full_name, password_hash, salt, created_at)
            VALUES ('usr_legacy', 'legacy@example.com', 'Legacy User', :digest, :salt, '2025-01-01T00:00:00+00:00')
        """), {"digest": legacy_digest, "salt": salt})

    logged_in = auth.authenticate_user("legacy@example.com", "LegacyPass-12345")
    assert logged_in["user_id"] == "usr_legacy"
    with auth.engine.connect() as connection:
        row = connection.execute(text(
            "SELECT password_hash, salt FROM finsight_users WHERE user_id = 'usr_legacy'"
        )).mappings().one()
    assert row["password_hash"].startswith("pbkdf2_sha256$100000$")
    assert auth.verify_password("LegacyPass-12345", row["password_hash"], row["salt"]) is True
    # The upgraded record keeps working for subsequent logins.
    assert auth.authenticate_user("legacy@example.com", "LegacyPass-12345")["user_id"] == "usr_legacy"


def test_short_legacy_password_is_still_accepted_at_login_but_not_registration(auth_db):
    auth = auth_db
    digest, salt = auth.hash_password("abc123", iterations=100_000)
    with auth.engine.begin() as connection:
        connection.execute(text("""
            INSERT INTO finsight_users (user_id, email, full_name, password_hash, salt, created_at)
            VALUES ('usr_short', 'short@example.com', 'Short Legacy', :digest, :salt, '2025-01-01T00:00:00+00:00')
        """), {"digest": digest, "salt": salt})
    with pytest.raises(ValueError, match="at least 10"):
        auth.register_user("new@example.com", "abc123", "New User")
    # Existing accounts can still sign in and are upgraded without enforcing new policy on the candidate.
    assert auth.authenticate_user("short@example.com", "abc123")["user_id"] == "usr_short"


def test_token_lifetime_claims_and_legacy_token_compatibility(auth_db, monkeypatch):
    auth = auth_db
    token = auth.create_token("usr_test", "test@example.com")
    payload = auth.verify_token(token)
    assert payload is not None
    assert payload["uid"] == "usr_test"
    assert payload["exp"] - payload["iat"] == auth.TOKEN_EXPIRY_SECONDS
    assert auth.verify_token(token + "x") is None
    assert auth.verify_token("") is None

    # Tokens issued before this change have no `iat` claim but remain valid until expiry.
    legacy_payload = {
        "uid": "usr_old", "eml": "old@example.com",
        "exp": int(time.time()) + 60, "rnd": "legacy-nonce",
    }
    raw = "abcdef0123456789." + json.dumps(legacy_payload, separators=(",", ":"))
    signature = hmac.new(auth.AUTH_SECRET.encode("utf-8"), raw.encode("utf-8"), hashlib.sha256).hexdigest()
    legacy_token = f"{raw}.{signature}"
    assert auth.verify_token(legacy_token)["uid"] == "usr_old"

    # Expired tokens are rejected even with a valid signature.
    monkeypatch.setattr(auth, "TOKEN_EXPIRY_SECONDS", -1)
    expired = auth.create_token("usr_expired", "expired@example.com")
    assert auth.verify_token(expired) is None


def test_logout_route_revokes_token_until_expiry(fast_auth_db):
    client = TestClient(app, client=("10.0.0.10", 5000))
    registered = client.post("/api/auth/register", json={
        "email": "revoke@example.com", "password": "Revoke-Passphrase-99", "full_name": "Revoke User",
    })
    assert registered.status_code == 200
    token = registered.json()["token"]
    headers = {"Authorization": f"Bearer {token}"}

    assert client.get("/api/auth/me", headers=headers).status_code == 200
    assert client.post("/api/auth/logout", headers=headers).json() == {"status": "ok", "revoked": True}
    assert client.get("/api/auth/me", headers=headers).status_code == 401
    assert fast_auth_db.verify_token(token) is None
    # Logout is idempotent for a token that is already revoked or malformed.
    assert client.post("/api/auth/logout", headers=headers).json() == {"status": "ok", "revoked": False}
    assert client.post("/api/auth/logout").json() == {"status": "ok", "revoked": False}


def test_revocation_check_fails_closed_when_storage_is_unavailable(auth_db, monkeypatch):
    auth = auth_db
    token = auth.create_token("usr_failclosed", "failclosed@example.com")

    class BrokenEngine:
        def connect(self):
            raise RuntimeError("database unavailable")

    monkeypatch.setattr(auth, "engine", BrokenEngine())
    assert auth.verify_token(token) is None


def test_login_rate_limits_are_per_account_and_per_ip(fast_auth_db, monkeypatch):
    from src import auth_routes

    auth = fast_auth_db
    email = "ratelimit@example.com"
    auth.register_user(email, "RateLimit-Pass-77", "Rate Limit")
    monkeypatch.setattr(auth_routes, "LOGIN_MAX_PER_IP_EMAIL", 2)
    reset_auth_rate_limits()

    client = TestClient(app, client=("10.0.0.20", 5000))
    for _ in range(2):
        response = client.post("/api/auth/login", json={"email": email, "password": "WrongPass-12345"})
        assert response.status_code == 401
        assert response.headers.get("www-authenticate") == "Bearer"
        assert response.json()["detail"] == "Invalid email or password."

    limited = client.post("/api/auth/login", json={"email": email, "password": "RateLimit-Pass-77"})
    assert limited.status_code == 429
    retry_after = limited.headers.get("retry-after")
    assert retry_after is not None and 0 < int(retry_after) <= auth_rate_limit.LOGIN_WINDOW_SECONDS
    assert "Too many sign-in attempts for this account" in limited.json()["detail"]
    assert f"{retry_after} seconds" in limited.json()["detail"]

    # Another account from the same IP is unaffected, and the limited account from another IP is unaffected.
    other_account = client.post("/api/auth/login", json={"email": "other@example.com", "password": "WrongPass-12345"})
    assert other_account.status_code == 401
    other_ip = TestClient(app, client=("10.0.0.21", 5000))
    assert other_ip.post("/api/auth/login", json={"email": email, "password": "WrongPass-12345"}).status_code == 401


def test_login_per_ip_limit_applies_across_accounts(fast_auth_db, monkeypatch):
    from src import auth_routes

    monkeypatch.setattr(auth_routes, "LOGIN_MAX_PER_IP", 2)
    reset_auth_rate_limits()
    client = TestClient(app, client=("10.0.0.30", 5000))
    assert client.post("/api/auth/login", json={"email": "one@example.com", "password": "WrongPass-12345"}).status_code == 401
    assert client.post("/api/auth/login", json={"email": "two@example.com", "password": "WrongPass-12345"}).status_code == 401
    limited = client.post("/api/auth/login", json={"email": "three@example.com", "password": "WrongPass-12345"})
    assert limited.status_code == 429
    assert "Too many sign-in attempts from this address" in limited.json()["detail"]
    assert int(limited.headers["retry-after"]) > 0


def test_register_rate_limit_returns_429_with_retry_after(auth_db, monkeypatch):
    from src import auth_routes

    monkeypatch.setattr(auth_routes, "REGISTER_MAX_PER_IP", 2)
    reset_auth_rate_limits()
    client = TestClient(app, client=("10.0.0.40", 5000))
    payload = {"email": "new@example.com", "password": "short", "full_name": "New User"}
    for _ in range(2):
        response = client.post("/api/auth/register", json=payload)
        assert response.status_code == 400
        assert "at least 10 characters" in response.json()["detail"]
    limited = client.post("/api/auth/register", json=payload)
    assert limited.status_code == 429
    assert int(limited.headers["retry-after"]) > 0
    assert "Too many account requests from this address" in limited.json()["detail"]

    other_ip = TestClient(app, client=("10.0.0.41", 5000))
    assert other_ip.post("/api/auth/register", json=payload).status_code == 400


def test_rate_limiter_window_capacity_and_validation():
    clock = FakeClock()
    limiter = SlidingWindowRateLimiter(max_keys=2, clock=clock)
    assert limiter.hit("ip:a", limit=2, window_seconds=10) is None
    clock.advance(3)
    assert limiter.hit("ip:a", limit=2, window_seconds=10) is None
    clock.advance(1)
    assert limiter.hit("ip:a", limit=2, window_seconds=10) == 6
    assert len(limiter) == 1

    # Window rolls forward once the oldest hit expires.
    clock.advance(6)
    assert limiter.hit("ip:a", limit=2, window_seconds=10) is None

    # Capacity bound evicts the least recently active key.
    limiter2 = SlidingWindowRateLimiter(max_keys=2, clock=clock)
    assert limiter2.hit("k1", limit=5, window_seconds=60) is None
    clock.advance(1)
    assert limiter2.hit("k2", limit=5, window_seconds=60) is None
    clock.advance(1)
    assert limiter2.hit("k3", limit=5, window_seconds=60) is None
    assert len(limiter2) == 2
    limiter2.clear()
    assert len(limiter2) == 0

    with pytest.raises(ValueError):
        limiter2.hit("bad", limit=0, window_seconds=10)
    with pytest.raises(ValueError):
        limiter2.hit("bad", limit=1, window_seconds=0)
    with pytest.raises(ValueError):
        SlidingWindowRateLimiter(max_keys=0)


def test_auth_routes_reject_non_bearer_headers(fast_auth_db):
    auth = fast_auth_db
    user = auth.register_user("bearer@example.com", "Bearer-Pass-1234", "Bearer User")
    from src.auth_routes import get_current_user, get_me

    assert get_current_user(f"Token {user['token']}") is None
    assert get_current_user(f"Bearer {user['token']}")["user_id"] == user["user_id"]
    with pytest.raises(HTTPException) as exc:
        get_me(authorization=f"Token {user['token']}")
    assert exc.value.status_code == 401
