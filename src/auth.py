"""User authentication and PostgreSQL/SQLite user database for FinSight.

- Password hashing: versioned PBKDF2-HMAC-SHA256 records (600,000 rounds by
  default) with legacy 100,000-round hashes still accepted and upgraded on login.
- Tokens: HMAC-SHA256 signed bearer tokens with a bounded lifetime and a
  server-side revocation list for sign-out.
- Storage: SQLAlchemy PostgreSQL for hosted deployments, SQLite for local fallback.
"""

import hashlib
import hmac
import json
import logging
import os
import re
import secrets
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional
from uuid import uuid4

from sqlalchemy import create_engine, text

logger = logging.getLogger("uvicorn.error")

# Database location - use /tmp/finsight_data in container or fallback to local data/
_default_data_dir = (
    Path("/tmp/finsight_data")  # nosec B108
    if os.path.exists("/tmp") and os.name != "nt"
    else Path(__file__).resolve().parent.parent / "data"
)
DATA_DIR = Path(os.getenv("FINSIGHT_DATA_DIR", _default_data_dir))
try:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
except Exception:
    DATA_DIR = Path("/tmp")  # nosec B108

DB_PATH = DATA_DIR / "users.db"


def _create_sqlite_engine():
    return create_engine(
        f"sqlite:///{DB_PATH}",
        connect_args={"check_same_thread": False},
    )


_database_url = os.environ.get("FINSIGHT_HOSTED_DATABASE_URL", "")
if _database_url:
    try:
        engine = create_engine(
            _database_url,
            pool_pre_ping=True,
            pool_timeout=5,
            hide_parameters=True,
            connect_args={"connect_timeout": 5},
        )
        with engine.connect():
            pass
    except Exception:
        try:
            engine.dispose()
        except Exception:
            pass
        engine = _create_sqlite_engine()
else:
    engine = _create_sqlite_engine()


# Secret key for HMAC token signing (prefers env var, fallback to safe deterministic machine secret or memory)
AUTH_SECRET = os.getenv("FINSIGHT_AUTH_SECRET", "")
if not AUTH_SECRET:
    SECRET_FILE = DATA_DIR / ".auth_secret"
    try:
        if not SECRET_FILE.exists():
            SECRET_FILE.write_bytes(secrets.token_bytes(32))
        AUTH_SECRET = SECRET_FILE.read_bytes().hex()
    except Exception:
        # If filesystem is read-only or permission restricted
        AUTH_SECRET = hashlib.sha256(b"finsight-fallback-static-auth-secret-key-32b").hexdigest()


def _token_lifetime_seconds() -> int:
    raw = os.getenv("FINSIGHT_TOKEN_TTL_SECONDS", "")
    default = 24 * 3600
    if not raw:
        return default
    try:
        value = int(raw)
    except (TypeError, ValueError):
        return default
    return min(max(value, 300), 7 * 24 * 3600)


TOKEN_EXPIRY_SECONDS = _token_lifetime_seconds()

PBKDF2_SCHEME = "pbkdf2_sha256"
DEFAULT_PBKDF2_ITERATIONS = 600_000
LEGACY_PBKDF2_ITERATIONS = 100_000
MAX_PBKDF2_ITERATIONS = 2_000_000
MIN_PASSWORD_LENGTH = 10
MAX_PASSWORD_LENGTH = 128

COMMON_PASSWORDS = frozenset({
    "password123", "password1234", "1234567890", "12345678910", "qwertyuiop",
    "qwerty12345", "letmein123", "welcome123", "admin12345", "iloveyou123",
    "finsight123", "finsight1234", "abc1234567", "football123", "monkey12345",
    "dragon12345", "sunshine123", "princess123", "superman123", "trustno1234",
})


def init_db():
    """Create tables and indexes if they do not exist."""
    try:
        with engine.begin() as connection:
            connection.execute(text("""
                CREATE TABLE IF NOT EXISTS finsight_users (
                    user_id TEXT PRIMARY KEY,
                    email TEXT UNIQUE NOT NULL,
                    full_name TEXT NOT NULL,
                    password_hash TEXT NOT NULL,
                    salt TEXT NOT NULL,
                    created_at TEXT NOT NULL
                )
            """))
            connection.execute(text(
                "CREATE INDEX IF NOT EXISTS ix_finsight_users_email ON finsight_users(email)"
            ))
            connection.execute(text("""
                CREATE TABLE IF NOT EXISTS finsight_revoked_tokens (
                    token_digest TEXT PRIMARY KEY,
                    expires_at BIGINT NOT NULL
                )
            """))
            connection.execute(text(
                "CREATE INDEX IF NOT EXISTS ix_finsight_revoked_tokens_expires_at "
                "ON finsight_revoked_tokens(expires_at)"
            ))
    except Exception:
        # Auth storage must not prevent the application from starting.
        pass


try:
    init_db()
except Exception:
    pass


def validate_password(password: str, email: str = "") -> None:
    """Apply the account password policy; login only verifies existing hashes."""
    if not isinstance(password, str) or len(password) < MIN_PASSWORD_LENGTH:
        raise ValueError(f"Password must be at least {MIN_PASSWORD_LENGTH} characters long.")
    if len(password) > MAX_PASSWORD_LENGTH:
        raise ValueError(f"Password must be at most {MAX_PASSWORD_LENGTH} characters long.")
    candidate = password.strip()
    if not candidate:
        raise ValueError("Password cannot be blank.")
    if candidate.lower() in COMMON_PASSWORDS:
        raise ValueError("Choose a less common password.")
    if len(set(password)) == 1:
        raise ValueError("Choose a less predictable password.")
    if email and "@" in email:
        local = email.strip().lower().split("@", 1)[0]
        if len(local) >= 3 and candidate.lower() == local:
            raise ValueError("Password must not match your email address.")


def _hash_password_with_iterations(password: str, salt: str, iterations: int) -> str:
    dk = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt.encode("utf-8"),
        iterations,
    )
    return dk.hex()


def hash_password(
    password: str,
    salt: Optional[str] = None,
    iterations: Optional[int] = None,
) -> tuple[str, str]:
    """Hash a password with PBKDF2-HMAC-SHA256. Returns (hex digest, salt)."""
    rounds = DEFAULT_PBKDF2_ITERATIONS if iterations is None else iterations
    if not isinstance(rounds, int) or rounds <= 0:
        raise ValueError("PBKDF2 iterations must be positive.")
    if not salt:
        salt = secrets.token_hex(16)
    return _hash_password_with_iterations(password, salt, rounds), salt


def _new_password_record(password: str) -> tuple[str, str]:
    digest, salt = hash_password(password, iterations=DEFAULT_PBKDF2_ITERATIONS)
    return f"{PBKDF2_SCHEME}${DEFAULT_PBKDF2_ITERATIONS}${digest}", salt


def _parse_password_hash(password_hash: str) -> tuple[int, str]:
    if not isinstance(password_hash, str):
        raise ValueError("Invalid password hash.")
    if password_hash.startswith(PBKDF2_SCHEME + "$"):
        parts = password_hash.split("$")
        if len(parts) != 3:
            raise ValueError("Invalid password hash.")
        iterations = int(parts[1])
        digest = parts[2]
        if not (LEGACY_PBKDF2_ITERATIONS <= iterations <= MAX_PBKDF2_ITERATIONS):
            raise ValueError("Unsupported PBKDF2 work factor.")
        if not re.fullmatch(r"[0-9a-f]{64}", digest):
            raise ValueError("Invalid password hash.")
        return iterations, digest
    # Legacy rows stored only the bare 64-character hex digest from 100,000 rounds.
    if re.fullmatch(r"[0-9a-f]{64}", password_hash):
        return LEGACY_PBKDF2_ITERATIONS, password_hash
    raise ValueError("Invalid password hash.")


def verify_password(password: str, password_hash: str, salt: str) -> bool:
    """Constant-time verification of candidate password against stored hash."""
    try:
        iterations, expected = _parse_password_hash(password_hash)
        digest = _hash_password_with_iterations(password, salt, iterations)
        return hmac.compare_digest(digest, expected)
    except (ValueError, TypeError, AttributeError):
        return False


def password_needs_rehash(password_hash: str) -> bool:
    try:
        iterations, _ = _parse_password_hash(password_hash)
        return iterations < DEFAULT_PBKDF2_ITERATIONS or not password_hash.startswith(PBKDF2_SCHEME + "$")
    except ValueError:
        return True


_DUMMY_SALT = "finsight-dummy-salt"
_dummy_digest: Optional[str] = None


def _dummy_password_check(password: str) -> None:
    """Spend comparable work when an account does not exist."""
    global _dummy_digest
    if _dummy_digest is None:
        _dummy_digest = _hash_password_with_iterations(
            "finsight-dummy-password", _DUMMY_SALT, DEFAULT_PBKDF2_ITERATIONS
        )
    candidate = _hash_password_with_iterations(password, _DUMMY_SALT, DEFAULT_PBKDF2_ITERATIONS)
    hmac.compare_digest(candidate, _dummy_digest)


def bearer_token(authorization: Optional[str]) -> Optional[str]:
    """Extract the token from an `Authorization: Bearer ...` header."""
    if not isinstance(authorization, str):
        return None
    parts = authorization.strip().split(None, 1)
    if len(parts) != 2 or parts[0].lower() != "bearer":
        return None
    token = parts[1].strip()
    return token or None


def _token_digest(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _decode_token(token: str) -> Optional[dict]:
    """Verify signature and expiry without consulting the revocation list."""
    if not token or not isinstance(token, str):
        return None
    parts = token.rsplit(".", 1)
    if len(parts) != 2:
        return None
    raw_payload, signature = parts
    expected_sig = hmac.new(
        AUTH_SECRET.encode("utf-8"),
        raw_payload.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    if not hmac.compare_digest(signature, expected_sig):
        return None

    try:
        _, json_part = raw_payload.split(".", 1)
        payload = json.loads(json_part)
        if not isinstance(payload, dict):
            return None
        uid = payload.get("uid")
        exp = payload.get("exp")
        if not isinstance(uid, str) or not uid.strip():
            return None
        if not isinstance(exp, (int, float)) or time.time() >= exp:
            return None
        return payload
    except Exception:
        return None


def is_token_revoked(token: str) -> bool:
    """Check server-side revocation state; fail closed if storage is unavailable."""
    digest = _token_digest(token)
    try:
        with engine.connect() as connection:
            row = connection.execute(
                text("""
                    SELECT 1 FROM finsight_revoked_tokens
                    WHERE token_digest = :digest AND expires_at > :now
                """),
                {"digest": digest, "now": int(time.time())},
            ).first()
            return row is not None
    except Exception:
        logger.warning("Token revocation check failed; rejecting bearer token")
        return True


def create_token(user_id: str, email: str) -> str:
    """Generate a tamper-proof cryptographically signed URL-safe bearer token."""
    now = int(time.time())
    payload = {
        "uid": user_id,
        "eml": email,
        "iat": now,
        "exp": now + TOKEN_EXPIRY_SECONDS,
        "rnd": secrets.token_hex(16),
    }
    raw_payload = secrets.token_hex(16) + "." + json.dumps(payload, separators=(",", ":"))
    signature = hmac.new(
        AUTH_SECRET.encode("utf-8"),
        raw_payload.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    # Format: base64-like payload . signature
    return f"{raw_payload}.{signature}"


def verify_token(token: str) -> Optional[dict]:
    """Verify bearer token signature, expiration and revocation. Returns payload or None."""
    payload = _decode_token(token)
    if not payload:
        return None
    if is_token_revoked(token):
        return None
    return payload


def revoke_token(token: str) -> bool:
    """Add a valid token digest to the revocation list until its natural expiry."""
    payload = _decode_token(token)
    if not payload:
        return False
    digest = _token_digest(token)
    now = int(time.time())
    try:
        with engine.begin() as connection:
            connection.execute(
                text("DELETE FROM finsight_revoked_tokens WHERE expires_at <= :now"),
                {"now": now},
            )
            result = connection.execute(
                text("""
                    INSERT INTO finsight_revoked_tokens (token_digest, expires_at)
                    VALUES (:digest, :expires_at)
                    ON CONFLICT (token_digest) DO NOTHING
                """),
                {"digest": digest, "expires_at": int(payload["exp"])},
            )
        return result.rowcount > 0
    except Exception:
        logger.warning("Token revocation failed; token remains valid until expiry")
        return False


def register_user(email: str, password: str, full_name: str) -> dict:
    """Register a new user account."""
    if not isinstance(email, str) or not isinstance(password, str):
        raise ValueError("Please provide a valid email address and password.")
    clean_email = email.strip().lower()
    clean_name = (full_name or "").strip()[:100] if isinstance(full_name, str) else ""
    clean_name = clean_name or clean_email.split("@")[0].title()
    if not clean_email or "@" not in clean_email or "." not in clean_email or len(clean_email) > 254:
        raise ValueError("Please provide a valid email address.")
    validate_password(password, clean_email)

    pwd_hash, salt = _new_password_record(password)
    user_id = f"usr_{uuid4().hex[:16]}"
    now = datetime.now(timezone.utc).isoformat()

    try:
        with engine.begin() as connection:
            result = connection.execute(text("""
                INSERT INTO finsight_users
                    (user_id, email, full_name, password_hash, salt, created_at)
                VALUES (:user_id, :email, :full_name, :password_hash, :salt, :created_at)
                ON CONFLICT (email) DO NOTHING
            """), {
                "user_id": user_id,
                "email": clean_email,
                "full_name": clean_name,
                "password_hash": pwd_hash,
                "salt": salt,
                "created_at": now,
            })
            if result.rowcount == 0:
                raise ValueError("An account with this email address already exists.")
    except ValueError:
        raise

    token = create_token(user_id, clean_email)
    return {
        "user_id": user_id,
        "email": clean_email,
        "full_name": clean_name,
        "token": token,
    }


def authenticate_user(email: str, password: str) -> dict:
    """Authenticate email & password, returning user info and active token."""
    clean_email = email.strip().lower() if isinstance(email, str) else ""
    with engine.connect() as connection:
        row = connection.execute(text("""
            SELECT user_id, email, full_name, password_hash, salt
            FROM finsight_users
            WHERE email = :email
        """), {"email": clean_email}).mappings().first()

    if not row:
        _dummy_password_check(password if isinstance(password, str) else "")
        raise ValueError("Invalid email or password.")

    if not verify_password(password, row["password_hash"], row["salt"]):
        raise ValueError("Invalid email or password.")

    user_id, email_found, full_name = row["user_id"], row["email"], row["full_name"]
    if password_needs_rehash(row["password_hash"]) and isinstance(password, str):
        try:
            new_hash, new_salt = _new_password_record(password)
            with engine.begin() as connection:
                connection.execute(text("""
                    UPDATE finsight_users
                    SET password_hash = :password_hash, salt = :salt
                    WHERE user_id = :user_id
                """), {"user_id": user_id, "password_hash": new_hash, "salt": new_salt})
        except Exception:
            logger.warning("Password hash upgrade failed for an existing account")

    token = create_token(user_id, email_found)
    return {
        "user_id": user_id,
        "email": email_found,
        "full_name": full_name,
        "token": token,
    }


def get_user_by_id(user_id: str) -> Optional[dict]:
    """Retrieve user details by user_id."""
    with engine.connect() as connection:
        row = connection.execute(text("""
            SELECT user_id, email, full_name, created_at
            FROM finsight_users
            WHERE user_id = :user_id
        """), {"user_id": user_id}).mappings().first()
    if not row:
        return None
    return {
        "user_id": row["user_id"],
        "email": row["email"],
        "full_name": row["full_name"],
        "created_at": row["created_at"],
    }
