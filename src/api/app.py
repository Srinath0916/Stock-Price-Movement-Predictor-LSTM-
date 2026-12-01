"""
FastAPI Application for StockSense AI.
Exposes endpoints for:
- Live/latest PyTorch inference (/api/predict)
- Historical OHLCV combined with live market data (/api/historical/{ticker})
- Market overview & breadth (/api/market/overview)
- Market indices (^GSPC, ^IXIC) (/api/market/indices)
- Live Server-Sent Events stream (/api/stream/market)
- Economic backtesting (/api/backtest)
- Walk-forward validation (/api/walk-forward)
- Model metadata (/api/model-info)
"""

import os
os.environ.setdefault("MPLCONFIGDIR", "/tmp/matplotlib")

import asyncio
from contextlib import asynccontextmanager
import json
from pathlib import Path
import sys
from typing import Any, Dict, List, Optional

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from fastapi import Depends, FastAPI, HTTPException, Query, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials
from starlette.responses import StreamingResponse

from src.api.auth import (
    add_to_watchlist,
    authenticate_user,
    create_access_token,
    create_user,
    enforce_auth_rate_limit,
    get_current_user,
    get_jwt_secret_key,
    get_runtime_environment,
    get_user_watchlist,
    init_db,
    is_production_env,
    login_rate_limiter,
    normalize_and_validate_ticker,
    register_rate_limiter,
    remove_from_watchlist,
    revoke_access_token,
    security_bearer,
    sync_user_watchlist,
)
from src.api.schemas import (
    AuthResponse,
    BacktestRequest,
    BacktestResponse,
    ExpandingWalkForwardFold,
    HealthResponse,
    HistoricalDataResponse,
    IndexItem,
    LoginRequest,
    MarketOverviewResponse,
    ModelInfoResponse,
    PredictRequest,
    PredictResponse,
    RegisterRequest,
    TickerItem,
    UserResponse,
    WalkForwardRegime,
    WatchlistResponse,
    WatchlistSyncRequest,
)
from src.api.services import PredictionService
from src.data.calendar import get_market_status


service: Optional[PredictionService] = None


DEV_CORS_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]


def get_allowed_cors_origins() -> List[str]:
    """
    Resolves CORS origins safely by environment:
    - Supports comma-separated FRONTEND_URL origins.
    - Rejects wildcard '*' in all environments.
    - Includes localhost origins only in non-production development mode.
    """
    raw_origins = os.environ.get("FRONTEND_URL", "")
    parsed: List[str] = []
    for item in raw_origins.split(","):
        origin = item.strip().rstrip("/")
        if not origin or origin == "*":
            continue
        if is_production_env() and (
            origin.startswith("http://localhost") or origin.startswith("http://127.0.0.1")
        ):
            continue
        if origin not in parsed:
            parsed.append(origin)

    if not is_production_env():
        for dev_origin in DEV_CORS_ORIGINS:
            if dev_origin not in parsed:
                parsed.append(dev_origin)

    return parsed


def validate_startup_security() -> None:
    """Validates critical security configuration and initializes auth storage at startup."""
    get_jwt_secret_key()
    init_db()


@asynccontextmanager
async def lifespan(app: FastAPI):
    global service
    print(f"Starting up StockSense AI API Service (env={get_runtime_environment()})...")
    validate_startup_security()
    service = PredictionService()
    yield
    print("Shutting down StockSense AI API Service...")


app = FastAPI(
    title="StockSense AI — Stock Market Intelligence & Quantitative Research API",
    description="FastAPI service serving PyTorch LSTM directional movement inference, live market data caching, SSE streaming, and quantitative backtesting.",
    version="2.0.0",
    lifespan=lifespan,
)

# Strict CORS configuration: no wildcard fallback in production; localhost limited to dev
allowed_origins = get_allowed_cors_origins()

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=bool(allowed_origins),
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    """Applies baseline HTTP security headers and prevents caching of auth responses."""
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    if request.url.path.startswith("/api/auth/"):
        response.headers["Cache-Control"] = "no-store"
        response.headers["Pragma"] = "no-cache"
    return response


@app.get("/api/health", response_model=HealthResponse, tags=["System"])
def health_check():
    """Returns backend and model status, compute device, ticker count, live provider, and market status."""
    if service is None:
        raise HTTPException(status_code=503, detail="Prediction service not initialized")
    
    market_st = get_market_status()
    return {
        "status": "online",
        "model_loaded": service.model is not None,
        "model_version": service.model_version,
        "device": str(service.device),
        "available_tickers": len(service.tickers_list),
        "live_market_provider": "Yahoo Finance (yfinance)",
        "market_status": market_st["statusLabel"],
        "indices_cached": len(service.cache._indices_cache) > 0,
    }


# ==========================================
# Authentication & User Management Endpoints
# ==========================================

@app.post("/api/auth/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED, tags=["Authentication"])
def register_user(req: RegisterRequest, request: Request):
    """
    Registers a new user account with argon2 password hashing and returns an authenticated JWT session.
    """
    enforce_auth_rate_limit(request, register_rate_limiter, "registration")
    try:
        user = create_user(name=req.name, email=req.email, password=req.password)
    except ValueError as e:
        msg = str(e)
        code = status.HTTP_409_CONFLICT if "already exists" in msg else status.HTTP_422_UNPROCESSABLE_ENTITY
        raise HTTPException(status_code=code, detail=msg)
    
    token = create_access_token(user["id"], user["email"], user["name"])
    return AuthResponse(
        user=UserResponse(**user),
        token=token,
        tokenType="bearer",
    )


@app.post("/api/auth/login", response_model=AuthResponse, tags=["Authentication"])
def login_user(req: LoginRequest, request: Request):
    """
    Authenticates user credentials against Argon2 hash and returns an authenticated JWT session.
    """
    enforce_auth_rate_limit(request, login_rate_limiter, "login")
    user = authenticate_user(email=req.email, password=req.password)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    token = create_access_token(user["id"], user["email"], user["name"])
    return AuthResponse(
        user=UserResponse(**user),
        token=token,
        tokenType="bearer",
    )


@app.get("/api/auth/me", response_model=UserResponse, tags=["Authentication"])
def get_current_user_profile(user: Dict[str, Any] = Depends(get_current_user)):
    """
    Returns the authenticated user's profile. Requires valid Bearer JWT.
    """
    return UserResponse(**user)


@app.post("/api/auth/logout", tags=["Authentication"])
def logout_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security_bearer),
):
    """
    Revokes the caller's current JWT session token so it cannot be reused prior to expiry.
    """
    if credentials and credentials.credentials:
        revoke_access_token(credentials.credentials)
    return {"status": "logged_out"}


@app.get("/api/auth/watchlist", response_model=WatchlistResponse, tags=["Watchlist"])
def get_watchlist(user: Dict[str, Any] = Depends(get_current_user)):
    """
    Fetches the authenticated user's saved stock watchlist.
    """
    tickers = get_user_watchlist(user["id"])
    return WatchlistResponse(tickers=tickers)


@app.post("/api/auth/watchlist/{ticker}", response_model=WatchlistResponse, tags=["Watchlist"])
def add_watchlist_ticker(ticker: str, user: Dict[str, Any] = Depends(get_current_user)):
    """
    Adds a validated stock ticker to the user's saved watchlist.
    """
    try:
        clean_ticker = normalize_and_validate_ticker(ticker)
        if service is not None and clean_ticker not in service.ticker_slices:
            raise ValueError(f"Ticker '{clean_ticker}' is not in the supported S&P 500 universe.")
        tickers = add_to_watchlist(user["id"], clean_ticker)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    return WatchlistResponse(tickers=tickers)


@app.delete("/api/auth/watchlist/{ticker}", response_model=WatchlistResponse, tags=["Watchlist"])
def remove_watchlist_ticker(ticker: str, user: Dict[str, Any] = Depends(get_current_user)):
    """
    Removes a validated stock ticker from the user's saved watchlist.
    """
    try:
        clean_ticker = normalize_and_validate_ticker(ticker)
        tickers = remove_from_watchlist(user["id"], clean_ticker)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    return WatchlistResponse(tickers=tickers)


@app.put("/api/auth/watchlist", response_model=WatchlistResponse, tags=["Watchlist"])
def sync_watchlist(req: WatchlistSyncRequest, user: Dict[str, Any] = Depends(get_current_user)):
    """
    Synchronizes / merges local watchlist items into the authenticated user's remote watchlist.
    """
    try:
        if service is not None:
            invalid = [t for t in req.tickers if t not in service.ticker_slices]
            if invalid:
                raise ValueError(
                    f"Unsupported ticker symbol(s) in watchlist: {', '.join(invalid[:5])}"
                )
        tickers = sync_user_watchlist(user["id"], req.tickers)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    return WatchlistResponse(tickers=tickers)


@app.get("/api/market/indices", response_model=Dict[str, IndexItem], tags=["Market Data"])
def get_indices():
    """Returns live/latest quotes for major indices: S&P 500 (^GSPC) and NASDAQ-100 (^IXIC)."""
    if service is None:
        raise HTTPException(status_code=503, detail="Service not initialized")
    return service.get_indices()


@app.get("/api/market/overview", response_model=MarketOverviewResponse, tags=["Market Data"])
def get_market_overview():
    """Returns structured market overview: major indices, top gainers, top losers, breadth, and sector breakdown."""
    if service is None:
        raise HTTPException(status_code=503, detail="Service not initialized")
    return service.get_market_overview()


@app.get("/api/stream/market", tags=["Streaming"])
async def stream_market_ticks(request: Request):
    """
    Server-Sent Events (SSE) endpoint pushing live market ticks, index quotes,
    and market status updates to connected frontend clients every 5 seconds.
    """
    if service is None:
        raise HTTPException(status_code=503, detail="Service not initialized")

    async def event_generator():
        while True:
            # Check if client disconnected
            if await request.is_disconnected():
                break

            try:
                indices = service.get_indices()
                market_st = get_market_status()
                all_tickers = service.get_all_tickers()
                
                # Active sample tickers (AAPL, NVDA, MSFT, TSLA, AMZN)
                sample_syms = ["AAPL", "NVDA", "MSFT", "TSLA", "AMZN"]
                sample_map = {t["ticker"]: t for t in all_tickers if t["ticker"] in sample_syms}

                payload = {
                    "type": "market_tick",
                    "timestamp": market_st["currentTimeET"],
                    "marketStatus": market_st["statusLabel"],
                    "isOpen": market_st["isOpen"],
                    "indices": indices,
                    "activeSample": list(sample_map.values()),
                }

                yield f"event: market_update\ndata: {json.dumps(payload)}\n\n"
            except Exception as e:
                yield f"event: error\ndata: {json.dumps({'error': str(e)})}\n\n"

            # Sleep 5 seconds before next tick
            await asyncio.sleep(5)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@app.get("/api/model-info", response_model=ModelInfoResponse, tags=["Model Information"])
def get_model_info():
    """Returns model architecture, version, features, training window, and out-of-sample metrics."""
    if service is None:
        raise HTTPException(status_code=503, detail="Service not initialized")
    return service.get_model_info()


@app.get("/api/tickers", response_model=List[TickerItem], tags=["Market Data"])
def get_tickers():
    """Returns list of supported S&P 500 tickers with latest cached price, 52-week range, and sector."""
    if service is None:
        raise HTTPException(status_code=503, detail="Service not initialized")
    return service.get_all_tickers()


@app.get("/api/historical/{ticker}", response_model=HistoricalDataResponse, tags=["Market Data"])
def get_historical_data(
    ticker: str,
    days: int = Query(756, ge=30, le=2000, description="Number of trading sessions"),
):
    """Returns combined historical OHLCV records, 8 engineered features, and 14-period RSI."""
    if service is None:
        raise HTTPException(status_code=503, detail="Service not initialized")
    try:
        return service.get_ticker_history(ticker, days=days)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/stock/{ticker}", response_model=HistoricalDataResponse, tags=["Market Data"], include_in_schema=False)
def get_stock_alias(ticker: str, days: int = Query(756, ge=30, le=2000)):
    """Alias for /api/historical/{ticker} to maintain backward compatibility."""
    return get_historical_data(ticker, days=days)


@app.post("/api/predict", response_model=PredictResponse, tags=["Inference"])
def predict_post(req: PredictRequest):
    """
    Executes actual PyTorch LSTM forward pass for requested ticker on trailing 30-session window.
    Defaults to live market data from Yahoo Finance; set use_live_market_data=False for historical dataset.
    """
    if service is None:
        raise HTTPException(status_code=503, detail="Service not initialized")
    try:
        return service.predict(
            ticker=req.ticker,
            threshold=req.threshold,
            use_live_market_data=req.use_live_market_data,
        )
    except (ValueError, RuntimeError) as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.get("/api/predict", response_model=PredictResponse, tags=["Inference"])
def predict_get(
    ticker: str = Query("AAPL", description="Stock ticker symbol"),
    threshold: float = Query(0.50, ge=0.0, le=1.0, description="Decision probability cutoff"),
    live: bool = Query(True, description="Fetch live recent market data via yfinance"),
):
    """GET variant of the predict endpoint."""
    if service is None:
        raise HTTPException(status_code=503, detail="Service not initialized")
    try:
        return service.predict(
            ticker=ticker,
            threshold=threshold,
            use_live_market_data=live,
        )
    except (ValueError, RuntimeError) as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/api/backtest", response_model=BacktestResponse, tags=["Backtesting"])
def backtest_post(req: BacktestRequest):
    """
    Executes historical economic backtest evaluating simulated trading performance
    against the Buy-and-Hold benchmark with transaction costs and slippage.
    """
    if service is None:
        raise HTTPException(status_code=503, detail="Service not initialized")
    try:
        return service.run_backtest(
            ticker=req.ticker,
            start_date=req.start_date,
            end_date=req.end_date,
            strategy_mode=req.strategy_mode,
            threshold=req.threshold,
            initial_capital=req.initial_capital,
            transaction_cost_bps=req.transaction_cost_bps,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.get("/api/backtest", response_model=BacktestResponse, tags=["Backtesting"])
def backtest_get(
    ticker: str = Query("AAPL", description="Stock ticker symbol"),
    start_date: str = Query("2022-03-25", description="Start date YYYY-MM-DD"),
    end_date: str = Query("2026-02-19", description="End date YYYY-MM-DD"),
    strategy_mode: str = Query("long_only", description="'long_only' or 'long_short'"),
    threshold: float = Query(0.50, ge=0.0, le=1.0, description="Decision threshold"),
    initial_capital: float = Query(10000.0, ge=100.0, description="Initial investment capital"),
    fee_bps: float = Query(5.0, ge=0.0, le=100.0, description="Transaction fee in basis points"),
):
    """GET variant of the backtest endpoint."""
    if service is None:
        raise HTTPException(status_code=503, detail="Service not initialized")
    try:
        return service.run_backtest(
            ticker=ticker,
            start_date=start_date,
            end_date=end_date,
            strategy_mode=strategy_mode,
            threshold=threshold,
            initial_capital=initial_capital,
            transaction_cost_bps=fee_bps,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.get("/api/walk-forward", response_model=List[WalkForwardRegime], tags=["Walk-Forward Validation"])
def get_walk_forward_regimes():
    """Returns chronological walk-forward validation results across 5 distinct market regimes."""
    if service is None:
        raise HTTPException(status_code=503, detail="Service not initialized")
    return service.get_walk_forward_results()


@app.get("/api/walk-forward/expanding", response_model=List[ExpandingWalkForwardFold], tags=["Walk-Forward Validation"])
def get_expanding_walk_forward():
    """
    Returns genuine expanding-window walk-forward validation results where a separate
    LSTM model and StandardScaler were trained and fitted from scratch per chronological fold.
    """
    if service is None:
        raise HTTPException(status_code=503, detail="Service not initialized")
    return service.get_expanding_walk_forward_results()


if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PORT", 8000))
    is_dev = not is_production_env()
    uvicorn.run("src.api.app:app", host="0.0.0.0", port=port, reload=is_dev)
