"""
Authentication, Cryptography, and User Management for StockSense AI.

Features:
- SQLite persistent storage with WAL mode and foreign key enforcement.
- Argon2id password hashing using argon2-cffi.
- PyJWT signed bearer tokens with configurable expiration and secret key.
- FastAPI dependency injection (get_current_user) for protected routes.
- User watchlist persistence and synchronization.
"""

from collections import defaultdict, deque
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
import os
from pathlib import Path
import re
import secrets
import sqlite3
import threading
import time
from typing import Any, Deque, Dict, Iterator, List, Optional
import uuid

import argon2
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
DEFAULT_DB_PATH = PROJECT_ROOT / "data" / "stocksense.db"
DEV_JWT_SECRET_PATH = PROJECT_ROOT / "data" / ".dev_jwt_secret"

JWT_ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_HOURS = 24
MIN_JWT_SECRET_LENGTH = 32
MAX_WATCHLIST_SIZE = 50
TICKER_REGEX = re.compile(r"^[A-Z]{1,5}(\.[A-Z]{1,2})?$")
_WEAK_SECRET_LITERALS = {
    "secret",
    "changeme",
    "password",
    "default",
    "dev-secret",
    "development",
    "test-secret",
    "your-secret-key",
    "stocksense-ai-cryptographic-jwt-secret-key-production-minimum-32-chars-ok",
}

_dev_ephemeral_secret: Optional[str] = None


def get_runtime_environment() -> str:
    """
    Determines the active runtime environment ('production' or 'development').
    Treats Render deployments (RENDER=true) as production unless explicitly overridden.
    """
    explicit_env = os.environ.get("ENVIRONMENT", "").strip().lower()
    if explicit_env in {"production", "prod"}:
        return "production"
    if explicit_env in {"development", "dev", "test"}:
        return "development"
    if os.environ.get("RENDER", "").strip().lower() == "true":
        return "production"
    return "development"


def is_production_env() -> bool:
    return get_runtime_environment() == "production"


def validate_jwt_secret_strength(secret: str) -> None:
    """Validates that a production JWT signing secret is non-empty and sufficiently strong."""
    cleaned = secret.strip() if secret else ""
    if not cleaned:
        raise RuntimeError(
            "Production startup blocked: JWT_SECRET_KEY environment variable is missing or empty."
        )
    if len(cleaned) < MIN_JWT_SECRET_LENGTH:
        raise RuntimeError(
            f"Production startup blocked: JWT_SECRET_KEY must be at least {MIN_JWT_SECRET_LENGTH} characters."
        )
    if cleaned.lower() in _WEAK_SECRET_LITERALS or len(set(cleaned)) < 10:
        raise RuntimeError(
            "Production startup blocked: JWT_SECRET_KEY is too weak or uses a known placeholder."
        )


def _get_or_create_dev_secret() -> str:
    """
    Returns an auto-generated 256-bit local development signing secret persisted in a
    gitignored file (data/.dev_jwt_secret) so no hardcoded secret exists in source code.
    """
    global _dev_ephemeral_secret
    try:
        DEV_JWT_SECRET_PATH.parent.mkdir(parents=True, exist_ok=True)
        if DEV_JWT_SECRET_PATH.exists():
            existing = DEV_JWT_SECRET_PATH.read_text(encoding="utf-8").strip()
            if len(existing) >= MIN_JWT_SECRET_LENGTH:
                return existing
        generated = secrets.token_hex(32)
        DEV_JWT_SECRET_PATH.write_text(generated, encoding="utf-8")
        try:
            os.chmod(DEV_JWT_SECRET_PATH, 0o600)
        except OSError:
            pass
        return generated
    except OSError:
        if _dev_ephemeral_secret is None:
            _dev_ephemeral_secret = secrets.token_hex(32)
        return _dev_ephemeral_secret


def get_jwt_secret_key() -> str:
    """
    Resolves the JWT signing secret safely by environment.
    In production, JWT_SECRET_KEY must be explicitly provided and strong.
    In development, uses JWT_SECRET_KEY if set, or an isolated generated local dev secret.
    """
    env_secret = os.environ.get("JWT_SECRET_KEY", "").strip()
    if is_production_env():
        validate_jwt_secret_strength(env_secret)
        return env_secret
    if env_secret:
        return env_secret
    return _get_or_create_dev_secret()


def get_database_path(db_path: Optional[str] = None) -> Path:
    """Resolves SQLite database path dynamically from DATABASE_PATH or argument."""
    if db_path:
        return Path(db_path)
    configured = os.environ.get("DATABASE_PATH", "").strip()
    if configured:
        return Path(configured)
    return DEFAULT_DB_PATH


# Initialize Argon2 PasswordHasher (Argon2id default with safe parameters)
_ph = PasswordHasher(
    time_cost=2,
    memory_cost=19456,  # 19 MiB
    parallelism=1,
    hash_len=32,
    salt_len=16,
)

# Pre-computed dummy hash used to equalize login latency when user email is absent
_DUMMY_PASSWORD_HASH = _ph.hash("stocksense-dummy-timing-equalizer-secret")

security_bearer = HTTPBearer(auto_error=False)


class SlidingWindowRateLimiter:
    """Thread-safe in-memory sliding-window rate limiter for auth endpoints."""

    def __init__(self, max_attempts: int, window_seconds: int):
        self.max_attempts = max_attempts
        self.window_seconds = window_seconds
        self._buckets: Dict[str, Deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def check_and_record(self, key: str) -> Optional[int]:
        """
        Checks whether key is within limits and records an attempt.
        Returns None if allowed, or retry_after seconds (>= 1) if rate limited.
        """
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            bucket = self._buckets[key]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()

            if len(bucket) >= self.max_attempts:
                retry_after = max(1, int(bucket[0] + self.window_seconds - now) + 1)
                return retry_after

            bucket.append(now)

            # Opportunistic cleanup to keep bucket dictionary bounded
            if len(self._buckets) > 2048:
                stale = [
                    k for k, dq in self._buckets.items() if not dq or dq[-1] <= cutoff
                ]
                for k in stale:
                    del self._buckets[k]
            return None

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()


login_rate_limiter = SlidingWindowRateLimiter(max_attempts=10, window_seconds=60)
register_rate_limiter = SlidingWindowRateLimiter(max_attempts=5, window_seconds=60)


def get_client_ip(request: Request) -> str:
    """Extracts client IP safely from X-Forwarded-For or connection socket."""
    forwarded = request.headers.get("x-forwarded-for", "").strip()
    if forwarded:
        return forwarded.split(",")[0].strip()
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


def enforce_auth_rate_limit(
    request: Request, limiter: SlidingWindowRateLimiter, action: str
) -> None:
    """Enforces sliding-window rate limit and raises HTTP 429 with Retry-After when exceeded."""
    client_ip = get_client_ip(request)
    retry_after = limiter.check_and_record(f"{action}:{client_ip}")
    if retry_after is not None:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many {action} attempts. Please retry in {retry_after} seconds.",
            headers={"Retry-After": str(retry_after)},
        )


def normalize_and_validate_ticker(ticker: str) -> str:
    """Normalizes and validates a ticker symbol against standard equity ticker syntax."""
    clean = ticker.strip().upper() if ticker else ""
    if not TICKER_REGEX.match(clean):
        raise ValueError(f"Invalid ticker symbol format: '{ticker}'.")
    return clean


def get_db_connection(db_path: Optional[str] = None) -> sqlite3.Connection:
    """Creates a configured SQLite connection with foreign keys and busy timeout enabled."""
    target_path = get_database_path(db_path)
    target_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(target_path), timeout=10.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA busy_timeout=5000;")
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn


@contextmanager
def db_session(db_path: Optional[str] = None) -> Iterator[sqlite3.Connection]:
    """
    Context manager providing an explicit SQLite transaction that always commits on
    success, rolls back on error, and closes the underlying connection cleanly.
    """
    conn = get_db_connection(db_path)
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db(db_path: Optional[str] = None) -> None:
    """Explicitly initializes the database directory, WAL mode, and schema once."""
    with db_session(db_path) as conn:
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL,
                last_login TEXT
            );

            CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

            CREATE TABLE IF NOT EXISTS user_watchlists (
                user_id TEXT NOT NULL,
                ticker TEXT NOT NULL,
                added_at TEXT NOT NULL,
                PRIMARY KEY (user_id, ticker),
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_watchlists_user_id ON user_watchlists(user_id);

            CREATE TABLE IF NOT EXISTS revoked_tokens (
                jti TEXT PRIMARY KEY,
                expires_at INTEGER NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_revoked_tokens_exp ON revoked_tokens(expires_at);
            """
        )


def hash_password(password: str) -> str:
    """Hashes a plaintext password using Argon2id."""
    return _ph.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verifies a plaintext password against an Argon2 hash."""
    try:
        return _ph.verify(hashed_password, plain_password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def create_access_token(
    user_id: str, email: str, name: str, expires_delta: Optional[timedelta] = None
) -> str:
    """Generates a cryptographically signed PyJWT access token with unique jti."""
    now = datetime.now(timezone.utc)
    if expires_delta:
        expire = now + expires_delta
    else:
        expire = now + timedelta(hours=ACCESS_TOKEN_EXPIRE_HOURS)

    payload: Dict[str, Any] = {
        "sub": user_id,
        "email": email,
        "name": name,
        "jti": str(uuid.uuid4()),
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
        "iss": "stocksense-ai",
    }
    return jwt.encode(payload, get_jwt_secret_key(), algorithm=JWT_ALGORITHM)


def is_token_revoked(jti: str, db_path: Optional[str] = None) -> bool:
    """Checks whether a token jti has been explicitly revoked via logout."""
    if not jti:
        return False
    with db_session(db_path) as conn:
        cursor = conn.execute(
            "SELECT 1 FROM revoked_tokens WHERE jti = ?",
            (jti,),
        )
        return cursor.fetchone() is not None


def revoke_access_token(token: str, db_path: Optional[str] = None) -> None:
    """
    Revokes a valid bearer JWT until its natural expiration and prunes expired revocations.
    Safe no-op if token is malformed or already expired.
    """
    try:
        payload = jwt.decode(
            token,
            get_jwt_secret_key(),
            algorithms=[JWT_ALGORITHM],
            issuer="stocksense-ai",
            options={"require": ["sub", "exp", "iat"]},
        )
    except jwt.InvalidTokenError:
        return

    jti = payload.get("jti")
    exp = int(payload.get("exp", 0))
    if not jti or exp <= 0:
        return

    now_ts = int(datetime.now(timezone.utc).timestamp())
    with db_session(db_path) as conn:
        conn.execute(
            "DELETE FROM revoked_tokens WHERE expires_at <= ?",
            (now_ts,),
        )
        conn.execute(
            "INSERT OR IGNORE INTO revoked_tokens (jti, expires_at) VALUES (?, ?)",
            (jti, exp),
        )


def decode_access_token(token: str) -> Dict[str, Any]:
    """Decodes and validates a PyJWT token, rejecting expired, invalid, or revoked tokens."""
    try:
        payload = jwt.decode(
            token,
            get_jwt_secret_key(),
            algorithms=[JWT_ALGORITHM],
            issuer="stocksense-ai",
            options={"require": ["sub", "exp", "iat"]},
        )
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session has expired. Please sign in again.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except jwt.InvalidTokenError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    jti = payload.get("jti")
    if jti and is_token_revoked(jti):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session has been signed out. Please sign in again.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return payload


# Database CRUD Operations


def create_user(
    name: str,
    email: str,
    password: str,
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    """Creates a new user record. Raises ValueError if email is already taken (race-safe)."""
    if not password or not password.strip():
        raise ValueError("Password cannot be blank or whitespace only.")

    clean_email = email.strip().lower()
    clean_name = name.strip()
    user_id = str(uuid.uuid4())
    pw_hash = hash_password(password)
    created_at = datetime.now(timezone.utc).isoformat()

    try:
        with db_session(db_path) as conn:
            conn.execute(
                """
                INSERT INTO users (id, name, email, password_hash, created_at, last_login)
                VALUES (?, ?, ?, ?, ?, NULL)
                """,
                (user_id, clean_name, clean_email, pw_hash, created_at),
            )
    except sqlite3.IntegrityError:
        raise ValueError("An account with this email address already exists.")

    return {
        "id": user_id,
        "name": clean_name,
        "email": clean_email,
        "createdAt": created_at,
        "lastLogin": None,
    }


def authenticate_user(
    email: str,
    password: str,
    db_path: Optional[str] = None,
) -> Optional[Dict[str, Any]]:
    """
    Authenticates credentials against stored Argon2 hash and updates last_login.
    Runs dummy verification when user is absent to equalize timing.
    """
    clean_email = email.strip().lower()

    with db_session(db_path) as conn:
        cursor = conn.execute(
            "SELECT id, name, email, password_hash, created_at, last_login FROM users WHERE email = ?",
            (clean_email,),
        )
        row = cursor.fetchone()
        if row is None:
            verify_password(password or "", _DUMMY_PASSWORD_HASH)
            return None

        if not verify_password(password, row["password_hash"]):
            return None

        now_iso = datetime.now(timezone.utc).isoformat()
        conn.execute(
            "UPDATE users SET last_login = ? WHERE id = ?",
            (now_iso, row["id"]),
        )

        return {
            "id": row["id"],
            "name": row["name"],
            "email": row["email"],
            "createdAt": row["created_at"],
            "lastLogin": now_iso,
        }


def get_user_by_id(user_id: str, db_path: Optional[str] = None) -> Optional[Dict[str, Any]]:
    """Retrieves safe user information by user ID."""
    with db_session(db_path) as conn:
        cursor = conn.execute(
            "SELECT id, name, email, created_at, last_login FROM users WHERE id = ?",
            (user_id,),
        )
        row = cursor.fetchone()
        if row is None:
            return None

        return {
            "id": row["id"],
            "name": row["name"],
            "email": row["email"],
            "createdAt": row["created_at"],
            "lastLogin": row["last_login"],
        }


def get_user_by_email(email: str, db_path: Optional[str] = None) -> Optional[Dict[str, Any]]:
    """Retrieves safe user information by email."""
    clean_email = email.strip().lower()
    with db_session(db_path) as conn:
        cursor = conn.execute(
            "SELECT id, name, email, created_at, last_login FROM users WHERE email = ?",
            (clean_email,),
        )
        row = cursor.fetchone()
        if row is None:
            return None

        return {
            "id": row["id"],
            "name": row["name"],
            "email": row["email"],
            "createdAt": row["created_at"],
            "lastLogin": row["last_login"],
        }


# Watchlist Operations


def get_user_watchlist(user_id: str, db_path: Optional[str] = None) -> List[str]:
    """Fetches list of stock tickers in the user's watchlist."""
    with db_session(db_path) as conn:
        cursor = conn.execute(
            "SELECT ticker FROM user_watchlists WHERE user_id = ? ORDER BY added_at ASC",
            (user_id,),
        )
        return [row["ticker"] for row in cursor.fetchall()]


def add_to_watchlist(user_id: str, ticker: str, db_path: Optional[str] = None) -> List[str]:
    """Adds a validated ticker to the user's watchlist, enforcing max watchlist capacity."""
    clean_ticker = normalize_and_validate_ticker(ticker)
    now_iso = datetime.now(timezone.utc).isoformat()
    with db_session(db_path) as conn:
        cursor = conn.execute(
            "SELECT ticker FROM user_watchlists WHERE user_id = ?",
            (user_id,),
        )
        existing = {row["ticker"] for row in cursor.fetchall()}
        if clean_ticker not in existing:
            if len(existing) >= MAX_WATCHLIST_SIZE:
                raise ValueError(
                    f"Watchlist limit reached (maximum {MAX_WATCHLIST_SIZE} tickers)."
                )
            conn.execute(
                """
                INSERT INTO user_watchlists (user_id, ticker, added_at)
                VALUES (?, ?, ?)
                """,
                (user_id, clean_ticker, now_iso),
            )
    return get_user_watchlist(user_id, db_path=db_path)


def remove_from_watchlist(user_id: str, ticker: str, db_path: Optional[str] = None) -> List[str]:
    """Removes a validated ticker from the user's watchlist."""
    clean_ticker = normalize_and_validate_ticker(ticker)
    with db_session(db_path) as conn:
        conn.execute(
            "DELETE FROM user_watchlists WHERE user_id = ? AND ticker = ?",
            (user_id, clean_ticker),
        )
    return get_user_watchlist(user_id, db_path=db_path)


def sync_user_watchlist(
    user_id: str, tickers: List[str], db_path: Optional[str] = None
) -> List[str]:
    """Merges validated tickers into the user's watchlist up to MAX_WATCHLIST_SIZE."""
    clean_tickers = list(
        dict.fromkeys([normalize_and_validate_ticker(t) for t in tickers if t and t.strip()])
    )
    if len(clean_tickers) > MAX_WATCHLIST_SIZE:
        raise ValueError(f"Watchlist cannot exceed {MAX_WATCHLIST_SIZE} tickers.")

    now_iso = datetime.now(timezone.utc).isoformat()
    with db_session(db_path) as conn:
        cursor = conn.execute(
            "SELECT ticker FROM user_watchlists WHERE user_id = ?",
            (user_id,),
        )
        existing = {row["ticker"] for row in cursor.fetchall()}

        new_tickers = [t for t in clean_tickers if t not in existing]
        if len(existing) + len(new_tickers) > MAX_WATCHLIST_SIZE:
            raise ValueError(f"Watchlist limit reached (maximum {MAX_WATCHLIST_SIZE} tickers).")

        for t in new_tickers:
            conn.execute(
                """
                INSERT INTO user_watchlists (user_id, ticker, added_at)
                VALUES (?, ?, ?)
                """,
                (user_id, t, now_iso),
            )
    return get_user_watchlist(user_id, db_path=db_path)


# FastAPI Dependency


async def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security_bearer),
) -> Dict[str, Any]:
    """
    FastAPI dependency: extracts and verifies JWT bearer token from Authorization header.
    Returns authenticated user information.
    """
    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication credentials were not provided.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = credentials.credentials
    payload = decode_access_token(token)
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token payload.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = get_user_by_id(user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User associated with this token was not found.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return user
