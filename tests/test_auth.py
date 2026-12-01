"""
Unit and Integration Tests for StockSense AI Authentication and User Management.
"""

import os
from pathlib import Path
import sys
import tempfile
import pytest
from fastapi.testclient import TestClient

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

# Use a temporary SQLite database for test isolation
temp_test_db = tempfile.mktemp(suffix="_stocksense_test.db")
os.environ["DATABASE_PATH"] = temp_test_db

from src.api.app import app
from src.api.auth import init_db, login_rate_limiter, register_rate_limiter


@pytest.fixture(scope="module", autouse=True)
def setup_test_db():
    init_db(temp_test_db)
    yield
    if os.path.exists(temp_test_db):
        os.remove(temp_test_db)
    for shm_wal in [temp_test_db + "-shm", temp_test_db + "-wal"]:
        if os.path.exists(shm_wal):
            os.remove(shm_wal)


@pytest.fixture(autouse=True)
def reset_rate_limiters():
    login_rate_limiter.reset()
    register_rate_limiter.reset()
    yield
    login_rate_limiter.reset()
    register_rate_limiter.reset()


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as test_client:
        yield test_client


def test_user_registration_success(client):
    payload = {
        "name": "Jane Researcher",
        "email": "jane.researcher@stocksense.ai",
        "password": "StrongPassword123!",
    }
    response = client.post("/api/auth/register", json=payload)
    assert response.status_code == 201
    data = response.json()
    assert "token" in data
    assert data["tokenType"] == "bearer"
    assert data["user"]["email"] == "jane.researcher@stocksense.ai"
    assert data["user"]["name"] == "Jane Researcher"
    assert "password" not in data["user"]
    assert "password_hash" not in data["user"]


def test_user_registration_duplicate_email(client):
    payload = {
        "name": "Jane Again",
        "email": "jane.researcher@stocksense.ai",
        "password": "AnotherPassword456!",
    }
    response = client.post("/api/auth/register", json=payload)
    assert response.status_code == 409
    assert "already exists" in response.json()["detail"]


def test_user_registration_invalid_inputs(client):
    # Invalid email
    res1 = client.post(
        "/api/auth/register",
        json={"name": "Bob", "email": "not-an-email", "password": "ValidPassword123!"},
    )
    assert res1.status_code == 422

    # Short password (<8 chars)
    res2 = client.post(
        "/api/auth/register",
        json={"name": "Bob", "email": "bob@example.com", "password": "short"},
    )
    assert res2.status_code == 422

    # Short name (<2 chars)
    res3 = client.post(
        "/api/auth/register",
        json={"name": "B", "email": "bob@example.com", "password": "ValidPassword123!"},
    )
    assert res3.status_code == 422


def test_user_login_success(client):
    payload = {
        "email": "jane.researcher@stocksense.ai",
        "password": "StrongPassword123!",
    }
    response = client.post("/api/auth/login", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert "token" in data
    assert data["user"]["email"] == "jane.researcher@stocksense.ai"


def test_user_login_invalid_password(client):
    payload = {
        "email": "jane.researcher@stocksense.ai",
        "password": "WrongPassword!",
    }
    response = client.post("/api/auth/login", json=payload)
    assert response.status_code == 401
    assert "Invalid email or password" in response.json()["detail"]


def test_user_login_unknown_email(client):
    payload = {
        "email": "nonexistent@stocksense.ai",
        "password": "Password123!",
    }
    response = client.post("/api/auth/login", json=payload)
    assert response.status_code == 401
    assert "Invalid email or password" in response.json()["detail"]


def test_protected_me_endpoint(client):
    # Login to get token
    login_res = client.post(
        "/api/auth/login",
        json={"email": "jane.researcher@stocksense.ai", "password": "StrongPassword123!"},
    )
    token = login_res.json()["token"]

    # Valid token
    headers = {"Authorization": f"Bearer {token}"}
    me_res = client.get("/api/auth/me", headers=headers)
    assert me_res.status_code == 200
    me_data = me_res.json()
    assert me_data["email"] == "jane.researcher@stocksense.ai"
    assert me_data["name"] == "Jane Researcher"

    # Missing token
    unauth_res = client.get("/api/auth/me")
    assert unauth_res.status_code == 401

    # Invalid token
    bad_res = client.get("/api/auth/me", headers={"Authorization": "Bearer invalid_token_xyz"})
    assert bad_res.status_code == 401


def test_watchlist_workflow(client):
    # Register a new user for watchlist testing
    reg_res = client.post(
        "/api/auth/register",
        json={
            "name": "Watchlist User",
            "email": "watchlist.user@stocksense.ai",
            "password": "WatchlistPassword123!",
        },
    )
    token = reg_res.json()["token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Initial watchlist is empty
    wl_res = client.get("/api/auth/watchlist", headers=headers)
    assert wl_res.status_code == 200
    assert wl_res.json()["tickers"] == []

    # 2. Add AAPL
    add1 = client.post("/api/auth/watchlist/AAPL", headers=headers)
    assert add1.status_code == 200
    assert "AAPL" in add1.json()["tickers"]

    # 3. Add NVDA
    add2 = client.post("/api/auth/watchlist/NVDA", headers=headers)
    assert add2.status_code == 200
    assert set(add2.json()["tickers"]) == {"AAPL", "NVDA"}

    # 4. Remove AAPL
    rem1 = client.delete("/api/auth/watchlist/AAPL", headers=headers)
    assert rem1.status_code == 200
    assert rem1.json()["tickers"] == ["NVDA"]

    # 5. Sync watchlist
    sync_res = client.put(
        "/api/auth/watchlist",
        headers=headers,
        json={"tickers": ["MSFT", "GOOGL", "AMZN"]},
    )
    assert sync_res.status_code == 200
    tickers = set(sync_res.json()["tickers"])
    assert {"MSFT", "GOOGL", "AMZN"}.issubset(tickers)


def test_stage1_jwt_production_secret_enforced(monkeypatch):
    from src.api.auth import get_jwt_secret_key
    from src.api.app import validate_startup_security

    monkeypatch.setenv("ENVIRONMENT", "production")

    # Missing secret fails
    monkeypatch.delenv("JWT_SECRET_KEY", raising=False)
    with pytest.raises(RuntimeError, match="missing or empty"):
        validate_startup_security()

    # Empty secret fails
    monkeypatch.setenv("JWT_SECRET_KEY", "   ")
    with pytest.raises(RuntimeError, match="missing or empty"):
        get_jwt_secret_key()

    # Short/weak secret fails
    monkeypatch.setenv("JWT_SECRET_KEY", "too-short")
    with pytest.raises(RuntimeError, match="at least 32"):
        get_jwt_secret_key()

    # Low-entropy repeated char secret fails
    monkeypatch.setenv("JWT_SECRET_KEY", "a" * 40)
    with pytest.raises(RuntimeError, match="too weak"):
        get_jwt_secret_key()

    # Strong secret succeeds
    strong_secret = "X9#kP2!mN7$qR4&vW8@zL5^cB3*nJ6%tY1"
    monkeypatch.setenv("JWT_SECRET_KEY", strong_secret)
    assert get_jwt_secret_key() == strong_secret


def test_stage1_cors_origins_by_environment(monkeypatch):
    from src.api.app import get_allowed_cors_origins

    # Production with comma-separated origins excludes localhost and wildcard
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv(
        "FRONTEND_URL",
        "https://stocksense.example.com/, https://app.stocksense.example.com, *, http://localhost:5173",
    )
    prod_origins = get_allowed_cors_origins()
    assert prod_origins == [
        "https://stocksense.example.com",
        "https://app.stocksense.example.com",
    ]
    assert "*" not in prod_origins

    # Production without FRONTEND_URL allows zero origins (no wildcard fallback)
    monkeypatch.delenv("FRONTEND_URL", raising=False)
    assert get_allowed_cors_origins() == []

    # Development includes localhost origins + configured origins
    monkeypatch.setenv("ENVIRONMENT", "development")
    monkeypatch.setenv("FRONTEND_URL", "https://staging.stocksense.example.com")
    dev_origins = get_allowed_cors_origins()
    assert "http://localhost:5173" in dev_origins
    assert "https://staging.stocksense.example.com" in dev_origins


def test_stage1_database_path_dir_creation_and_preservation(tmp_path, monkeypatch):
    from src.api.auth import (
        add_to_watchlist,
        create_user,
        get_database_path,
        get_user_by_email,
        get_user_watchlist,
    )

    nested_db = tmp_path / "nested" / "subdir" / "custom_stocksense.db"
    monkeypatch.setenv("DATABASE_PATH", str(nested_db))
    assert get_database_path() == nested_db

    init_db()
    assert nested_db.parent.exists()

    user = create_user("Persist User", "persist@stocksense.ai", "StrongPass123!")
    add_to_watchlist(user["id"], "AAPL")

    # Re-initialize DB schema and verify data is preserved
    init_db()
    fetched = get_user_by_email("persist@stocksense.ai")
    assert fetched is not None
    assert fetched["id"] == user["id"]
    assert get_user_watchlist(user["id"]) == ["AAPL"]


def test_stage2_whitespace_password_rejected(client):
    res = client.post(
        "/api/auth/register",
        json={
            "name": "Blank Password",
            "email": "blankpw@stocksense.ai",
            "password": "        ",
        },
    )
    assert res.status_code == 422


def test_stage2_concurrent_duplicate_registration_returns_409(tmp_path):
    from concurrent.futures import ThreadPoolExecutor
    from src.api.auth import create_user

    db_file = str(tmp_path / "race_test.db")
    init_db(db_file)

    def attempt(idx: int):
        try:
            create_user(f"Race User {idx}", "race@stocksense.ai", "RacePassword123!", db_path=db_file)
            return "created"
        except ValueError:
            return "duplicate"

    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(attempt, range(4)))

    assert results.count("created") == 1
    assert results.count("duplicate") == 3


def test_stage2_rate_limiting_login_and_register(client):
    # Register limiter allows 5 attempts per 60s
    for i in range(5):
        res = client.post(
            "/api/auth/register",
            json={"name": "Bad User", "email": "bad-email", "password": "ValidPassword123!"},
        )
        # Note: invalid email fails schema validation before route handler; test valid payload duplicates instead
        if res.status_code == 422:
            break

    login_rate_limiter.reset()
    register_rate_limiter.reset()

    for i in range(5):
        r = client.post(
            "/api/auth/register",
            json={
                "name": f"Rate User {i}",
                "email": f"ratelimit{i}@stocksense.ai",
                "password": "ValidPassword123!",
            },
        )
        assert r.status_code == 201

    r_blocked = client.post(
        "/api/auth/register",
        json={
            "name": "Rate User Blocked",
            "email": "ratelimit_blocked@stocksense.ai",
            "password": "ValidPassword123!",
        },
    )
    assert r_blocked.status_code == 429
    assert "Retry-After" in r_blocked.headers

    # Login limiter allows 10 attempts per 60s
    for i in range(10):
        lr = client.post(
            "/api/auth/login",
            json={"email": "ratelimit0@stocksense.ai", "password": "WrongPassword123!"},
        )
        assert lr.status_code == 401

    lr_blocked = client.post(
        "/api/auth/login",
        json={"email": "ratelimit0@stocksense.ai", "password": "ValidPassword123!"},
    )
    assert lr_blocked.status_code == 429
    assert "Retry-After" in lr_blocked.headers


def test_stage2_watchlist_ticker_validation_limit_and_isolation(client, tmp_path):
    from src.api.auth import MAX_WATCHLIST_SIZE, add_to_watchlist, create_user

    # Register two separate users
    u1_res = client.post(
        "/api/auth/register",
        json={"name": "Alice", "email": "alice@stocksense.ai", "password": "AlicePassword123!"},
    )
    u2_res = client.post(
        "/api/auth/register",
        json={"name": "Bob", "email": "bob@stocksense.ai", "password": "BobPassword123!"},
    )
    h1 = {"Authorization": f"Bearer {u1_res.json()['token']}"}
    h2 = {"Authorization": f"Bearer {u2_res.json()['token']}"}

    # Invalid ticker format rejected
    bad_fmt = client.post("/api/auth/watchlist/INVALID!99", headers=h1)
    assert bad_fmt.status_code == 400

    # Unknown ticker rejected against S&P 500 universe
    unknown_tk = client.post("/api/auth/watchlist/ZZZZZ", headers=h1)
    assert unknown_tk.status_code == 400

    # Sync invalid / oversized watchlist rejected cleanly
    bad_sync = client.put("/api/auth/watchlist", headers=h1, json={"tickers": ["BAD!"]})
    assert bad_sync.status_code == 422

    # User 1 adds AAPL; User 2 watchlist remains isolated and empty
    assert client.post("/api/auth/watchlist/AAPL", headers=h1).status_code == 200
    assert client.get("/api/auth/watchlist", headers=h2).json()["tickers"] == []
    assert client.delete("/api/auth/watchlist/AAPL", headers=h2).json()["tickers"] == []
    assert client.get("/api/auth/watchlist", headers=h1).json()["tickers"] == ["AAPL"]

    # Direct unit test of MAX_WATCHLIST_SIZE enforcement
    iso_db = str(tmp_path / "limit_test.db")
    init_db(iso_db)
    u = create_user("Limit User", "limit@stocksense.ai", "LimitPassword123!", db_path=iso_db)
    for idx in range(MAX_WATCHLIST_SIZE):
        sym = f"T{chr(65 + idx // 26)}{chr(65 + idx % 26)}"
        add_to_watchlist(u["id"], sym, db_path=iso_db)
    with pytest.raises(ValueError, match="limit reached"):
        add_to_watchlist(u["id"], "AAPL", db_path=iso_db)


def test_stage2_missing_user_dummy_verification(monkeypatch):
    from src.api import auth as auth_mod

    called = {"count": 0}
    real_verify = auth_mod.verify_password

    def spy_verify(plain, hashed):
        called["count"] += 1
        return real_verify(plain, hashed)

    monkeypatch.setattr(auth_mod, "verify_password", spy_verify)
    res = auth_mod.authenticate_user("no-such-user@stocksense.ai", "AnyPassword123!")
    assert res is None
    assert called["count"] == 1


def test_stage3_logout_revocation_expiry_and_security_headers(client):
    from datetime import timedelta
    from src.api.auth import create_access_token

    reg_res = client.post(
        "/api/auth/register",
        json={
            "name": "Logout Security User",
            "email": "logout.sec@stocksense.ai",
            "password": "LogoutPassword123!",
        },
    )
    assert reg_res.status_code == 201
    assert reg_res.headers.get("cache-control") == "no-store"
    assert reg_res.headers.get("x-content-type-options") == "nosniff"
    assert reg_res.headers.get("x-frame-options") == "DENY"

    token = reg_res.json()["token"]
    user_id = reg_res.json()["user"]["id"]
    headers = {"Authorization": f"Bearer {token}"}

    # Token valid before logout
    assert client.get("/api/auth/me", headers=headers).status_code == 200

    # Logout revokes token server-side
    logout_res = client.post("/api/auth/logout", headers=headers)
    assert logout_res.status_code == 200
    assert logout_res.json()["status"] == "logged_out"

    # Reusing revoked token fails with 401
    assert client.get("/api/auth/me", headers=headers).status_code == 401
    assert client.get("/api/auth/watchlist", headers=headers).status_code == 401

    # Expired token fails with 401
    expired_token = create_access_token(
        user_id,
        "logout.sec@stocksense.ai",
        "Logout Security User",
        expires_delta=timedelta(seconds=-10),
    )
    exp_res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {expired_token}"})
    assert exp_res.status_code == 401
    assert "expired" in exp_res.json()["detail"].lower()

    # Public research endpoints remain accessible without authentication
    assert client.get("/api/health").status_code == 200
    assert client.get("/api/model-info").status_code == 200
