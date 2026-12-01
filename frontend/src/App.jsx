import React, { useState, useEffect, useCallback } from 'react';
import projectData from './data/projectData.json';
import ErrorBoundary from './components/ErrorBoundary';
import Header from './components/Header';
import StockSummary from './components/StockSummary';
import PredictionCard from './components/PredictionCard';
import StockChart from './components/StockChart';
import TechnicalIndicatorsCard from './components/TechnicalIndicatorsCard';
import HistoricalDataTable from './components/HistoricalDataTable';
import ModelDetailsSection from './components/ModelDetailsSection';
import LandingPage from './components/LandingPage';
import MarketOverviewView from './components/MarketOverviewView';
import StockExplorerView from './components/StockExplorerView';
import StockComparisonView from './components/StockComparisonView';
import WatchlistView from './components/WatchlistView';
import AuthModal from './components/AuthModal';
import { Lock, ArrowRight } from 'lucide-react';
import './App.css';

const staticTickerSamples = projectData?.tickerSamples || {};
const AUTH_TOKEN_KEY = 'stocksense_auth_token';
const GUEST_WATCHLIST_KEY = 'stocksense_watchlist';
const DEFAULT_GUEST_WATCHLIST = ['AAPL', 'NVDA', 'MSFT', 'AMZN'];
const VALID_VIEWS = new Set(['landing', 'market', 'explorer', 'analysis', 'compare', 'watchlist']);
const REMOVED_RESEARCH_VIEWS = new Set(['research', 'performance', 'backtest', 'how-it-works']);

function normalizeViewName(viewName) {
  const clean = (viewName || '').toLowerCase();
  if (clean === 'discovery') return 'explorer';
  if (clean === 'dashboard' || REMOVED_RESEARCH_VIEWS.has(clean)) return 'analysis';
  if (VALID_VIEWS.has(clean)) return clean;
  return 'landing';
}

function parseViewFromLocation() {
  try {
    const rawHash = window.location.hash.replace(/^#\/?/, '').trim().toLowerCase();
    const viewPart = rawHash.split('?')[0];
    if (!viewPart) return 'landing';
    return normalizeViewName(viewPart);
  } catch {
    return 'landing';
  }
}

function readGuestWatchlist() {
  try {
    const saved = localStorage.getItem(GUEST_WATCHLIST_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {
    console.warn('Could not read watchlist from localStorage:', e);
  }
  return DEFAULT_GUEST_WATCHLIST;
}

export default function App() {
  const [activeView, setActiveView] = useState(parseViewFromLocation); // Default to Landing Page or URL hash
  const [selectedTicker, setSelectedTicker] = useState('AAPL');
  const [latestPredictionResult, setLatestPredictionResult] = useState(null);
  const [evalDefaultSection, setEvalDefaultSection] = useState(null);
  const [dynamicStocks, setDynamicStocks] = useState({});
  const [loadingDynamic, setLoadingDynamic] = useState(false);
  const [allTickers, setAllTickers] = useState([]);
  const [marketStream, setMarketStream] = useState(null);

  // Phase 4: Authentication & Session State
  const [authToken, setAuthToken] = useState(() => {
    try {
      return localStorage.getItem(AUTH_TOKEN_KEY) || null;
    } catch {
      return null;
    }
  });
  const [currentUser, setCurrentUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(() => {
    try {
      return Boolean(localStorage.getItem(AUTH_TOKEN_KEY));
    } catch {
      return false;
    }
  });
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState('login');
  const [authReasonMessage, setAuthReasonMessage] = useState(null);
  const [pendingProtectedView, setPendingProtectedView] = useState(null);

  // Watchlist state (guest localStorage or authenticated backend-synced)
  const [watchlist, setWatchlist] = useState(readGuestWatchlist);

  // Restore authenticated session and fetch saved watchlist on mount
  useEffect(() => {
    if (!authToken) {
      return;
    }

    let cancelled = false;
    const headers = { Authorization: `Bearer ${authToken}` };

    Promise.all([
      fetch('/api/auth/me', { headers }),
      fetch('/api/auth/watchlist', { headers }),
    ])
      .then(async ([meRes, wlRes]) => {
        if (cancelled) return;
        if (!meRes.ok) {
          throw new Error(`Session validation failed: HTTP ${meRes.status}`);
        }
        const user = await meRes.json();
        setCurrentUser(user);

        if (wlRes.ok) {
          const wlData = await wlRes.json();
          if (Array.isArray(wlData?.tickers)) {
            setWatchlist(wlData.tickers);
          }
        }
      })
      .catch((err) => {
        if (cancelled) return;
        console.warn('Could not restore auth session:', err);
        try {
          localStorage.removeItem(AUTH_TOKEN_KEY);
        } catch {
          // ignore storage errors
        }
        setAuthToken(null);
        setCurrentUser(null);
      })
      .finally(() => {
        if (!cancelled) {
          setAuthChecking(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authToken]);

  // Persist guest watchlist in localStorage when signed out
  useEffect(() => {
    if (currentUser) return;
    try {
      localStorage.setItem(GUEST_WATCHLIST_KEY, JSON.stringify(watchlist));
    } catch (e) {
      console.warn('Could not save watchlist to localStorage:', e);
    }
  }, [watchlist, currentUser]);

  // Server-Sent Events (SSE) connection for live market ticks & index quotes
  useEffect(() => {
    let evtSource = null;
    try {
      evtSource = new EventSource('/api/stream/market');
      evtSource.addEventListener('market_update', (e) => {
        try {
          const payload = JSON.parse(e.data);
          setMarketStream(payload);
        } catch (err) {
          console.warn('Failed to parse SSE market update:', err);
        }
      });
      evtSource.onerror = (err) => {
        console.debug('SSE market stream reconnecting...', err);
      };
    } catch (e) {
      console.warn('Could not initialize EventSource for /api/stream/market:', e);
    }

    return () => {
      if (evtSource) {
        evtSource.close();
      }
    };
  }, []);

  const openAuthModal = useCallback((mode = 'login', reason = null) => {
    setAuthModalMode(mode);
    setAuthReasonMessage(reason);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
    setAuthReasonMessage(null);
    setPendingProtectedView(null);
  }, []);

  const handleAuthSuccess = useCallback(
    async ({ user, token }) => {
      try {
        localStorage.setItem(AUTH_TOKEN_KEY, token);
      } catch (e) {
        console.warn('Failed to persist auth token:', e);
      }
      setAuthToken(token);
      setCurrentUser(user);
      setAuthChecking(false);
      setAuthModalOpen(false);
      setAuthReasonMessage(null);

      // Load user's backend watchlist (or initialize on first registration)
      try {
        const res = await fetch('/api/auth/watchlist', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data?.tickers)) {
            setWatchlist(data.tickers);
          }
        }
      } catch (e) {
        console.warn('Could not load user watchlist:', e);
      }

      if (pendingProtectedView) {
        const nextView = normalizeViewName(pendingProtectedView);
        setActiveView(nextView);
        setPendingProtectedView(null);
        try {
          window.history.pushState({ view: nextView }, '', `#/${nextView}`);
        } catch {
          // ignore
        }
      }
    },
    [pendingProtectedView]
  );

  const handleUnauthorizedSession = useCallback(
    (message = 'Your session expired or was signed out. Please sign in again.') => {
      try {
        localStorage.removeItem(AUTH_TOKEN_KEY);
      } catch {
        // ignore storage errors
      }
      setAuthToken(null);
      setCurrentUser(null);
      setAuthChecking(false);
      setWatchlist(readGuestWatchlist());
      if (activeView === 'watchlist') {
        setActiveView('market');
        try {
          window.history.replaceState({ view: 'market' }, '', '#/market');
        } catch {
          // ignore
        }
      }
      openAuthModal('login', message);
    },
    [activeView, openAuthModal]
  );

  const handleLogout = useCallback(() => {
    const tokenToRevoke = authToken;
    try {
      localStorage.removeItem(AUTH_TOKEN_KEY);
    } catch {
      // ignore storage errors
    }
    setAuthToken(null);
    setCurrentUser(null);
    setAuthChecking(false);
    setPendingProtectedView(null);
    setAuthReasonMessage(null);
    setWatchlist(readGuestWatchlist());
    if (activeView === 'watchlist') {
      setActiveView('market');
      try {
        window.history.replaceState({ view: 'market' }, '', '#/market');
      } catch {
        // ignore
      }
    }
    if (tokenToRevoke) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenToRevoke}` },
      }).catch(() => {});
    }
  }, [activeView, authToken]);

  const handleNavigate = useCallback(
    (nextView, scrollTargetId = null) => {
      const normalized = normalizeViewName(nextView);
      if (normalized === 'watchlist' && !currentUser && !authChecking) {
        setPendingProtectedView('watchlist');
        openAuthModal(
          'login',
          'Sign in or create an account to access your personal synced watchlist.'
        );
        return;
      }

      if (scrollTargetId === 'model-evaluation') {
        setEvalDefaultSection('performance');
      } else {
        setEvalDefaultSection(null);
      }

      setActiveView(normalized);
      const targetHash = `#/${normalized}`;
      try {
        if (window.location.hash !== targetHash) {
          window.history.pushState({ view: normalized }, '', targetHash);
        }
      } catch {
        // ignore history errors
      }

      if (scrollTargetId) {
        setTimeout(() => {
          const el = document.getElementById(scrollTargetId);
          if (el) el.scrollIntoView({ behavior: 'smooth' });
        }, 80);
      } else {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    [currentUser, authChecking, openAuthModal]
  );

  // Normalize initial hash on mount (e.g., redirect removed #/research to #/analysis)
  useEffect(() => {
    try {
      const rawHash = window.location.hash.replace(/^#\/?/, '').trim().toLowerCase().split('?')[0];
      if (REMOVED_RESEARCH_VIEWS.has(rawHash)) {
        window.history.replaceState({ view: 'analysis' }, '', '#/analysis');
      } else if (!window.location.hash) {
        window.history.replaceState({ view: activeView }, '', `#/${activeView}`);
      }
    } catch {
      // ignore history errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync browser Back / Forward navigation cleanly
  useEffect(() => {
    const handlePopState = () => {
      const raw = window.location.hash.replace(/^#\/?/, '').trim().toLowerCase().split('?')[0];
      const next = parseViewFromLocation();
      if (REMOVED_RESEARCH_VIEWS.has(raw)) {
        try {
          window.history.replaceState({ view: 'analysis' }, '', '#/analysis');
        } catch {
          // ignore
        }
      }
      if (next === 'watchlist' && !currentUser && !authChecking) {
        setPendingProtectedView('watchlist');
        setActiveView('market');
        try {
          window.history.replaceState({ view: 'market' }, '', '#/market');
        } catch {
          // ignore
        }
        openAuthModal(
          'login',
          'Sign in or create an account to access your personal synced watchlist.'
        );
        return;
      }
      setActiveView(next);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [currentUser, authChecking, openAuthModal]);

  const addToWatchlist = async (symbol) => {
    const upper = symbol.toUpperCase();
    if (!watchlist.includes(upper)) {
      setWatchlist((prev) => [...prev, upper]);
    }
    if (authToken) {
      try {
        const res = await fetch(`/api/auth/watchlist/${encodeURIComponent(upper)}`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (res.status === 401) {
          handleUnauthorizedSession();
          return;
        }
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data?.tickers)) {
            setWatchlist(data.tickers);
          }
        }
      } catch (e) {
        console.warn(`Could not sync addToWatchlist(${upper}):`, e);
      }
    }
  };

  const removeFromWatchlist = async (symbol) => {
    const upper = symbol.toUpperCase();
    setWatchlist((prev) => prev.filter((s) => s !== upper));
    if (authToken) {
      try {
        const res = await fetch(`/api/auth/watchlist/${encodeURIComponent(upper)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (res.status === 401) {
          handleUnauthorizedSession();
          return;
        }
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data?.tickers)) {
            setWatchlist(data.tickers);
          }
        }
      } catch (e) {
        console.warn(`Could not sync removeFromWatchlist(${upper}):`, e);
      }
    }
  };

  const toggleWatchlist = (symbol) => {
    if (watchlist.includes(symbol)) {
      removeFromWatchlist(symbol);
    } else {
      addToWatchlist(symbol);
    }
  };

  // Fetch full 472 S&P 500 universe for Market, Discovery, and Watchlist
  useEffect(() => {
    fetch('/api/tickers')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setAllTickers(data);
        }
      })
      .catch((err) => console.warn('Could not fetch all tickers:', err));
  }, []);

  const tickerSamples = staticTickerSamples;

  // Resolve stockData (real backend data first, graceful fallback to sample while loading)
  const stockData = dynamicStocks[selectedTicker] || tickerSamples[selectedTicker] || null;

  // Dynamically fetch historical data from FastAPI backend for selected ticker
  useEffect(() => {
    if (dynamicStocks[selectedTicker]) return;

    fetch(`/api/historical/${encodeURIComponent(selectedTicker)}?days=756`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        setDynamicStocks((prev) => ({ ...prev, [selectedTicker]: data }));
        setLoadingDynamic(false);
      })
      .catch((err) => {
        console.warn(`Could not dynamically fetch stock data for ${selectedTicker}:`, err);
        setLoadingDynamic(false);
      });
  }, [selectedTicker, dynamicStocks]);

  const handleTickerChange = (ticker) => {
    if (!dynamicStocks[ticker] && !tickerSamples[ticker]) {
      setLoadingDynamic(true);
    } else {
      setLoadingDynamic(false);
    }
    setSelectedTicker(ticker);
    setLatestPredictionResult(null);
  };

  const authModalElement = (
    <AuthModal
      isOpen={authModalOpen}
      initialMode={authModalMode}
      reasonMessage={authReasonMessage}
      onClose={closeAuthModal}
      onAuthSuccess={handleAuthSuccess}
    />
  );

  // If user requests landing page, render LandingPage directly
  if (activeView === 'landing') {
    return (
      <ErrorBoundary>
        <LandingPage
          onNavigate={handleNavigate}
          onSelectTicker={handleTickerChange}
          allTickers={allTickers}
          marketStream={marketStream}
          tickerSamples={tickerSamples}
          currentUser={currentUser}
          onOpenAuth={openAuthModal}
          onLogout={handleLogout}
        />
        {authModalElement}
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <div className="app-shell">
        <Header
          activeView={activeView}
          setActiveView={handleNavigate}
          selectedTicker={selectedTicker}
          setSelectedTicker={handleTickerChange}
          tickerSamples={tickerSamples}
          watchlistCount={watchlist.length}
          marketStream={marketStream}
          currentUser={currentUser}
          onOpenAuth={openAuthModal}
          onLogout={handleLogout}
        />

        <main className="main-viewport">
          {/* Section A: Market Overview */}
          {activeView === 'market' && (
            <MarketOverviewView
              tickers={allTickers}
              onSelectTicker={handleTickerChange}
              onNavigate={handleNavigate}
              marketStream={marketStream}
            />
          )}

          {/* Section B: Pillar 2 - Stock Explorer */}
          {(activeView === 'explorer' || activeView === 'discovery') && (
            <StockExplorerView
              tickers={allTickers}
              onSelectTicker={handleTickerChange}
              onNavigate={handleNavigate}
            />
          )}

          {/* Section C: Pillar 3 - Stock Analysis & Existing LSTM (Default / Primary Workspace) */}
          {(activeView === 'analysis' || activeView === 'dashboard') && (
            <div className="explorer-view">
              {loadingDynamic ? (
                <div className="no-data-placeholder">
                  <p>Loading market data and indicators for &ldquo;{selectedTicker}&rdquo; via FastAPI...</p>
                </div>
              ) : stockData ? (
                <>
                  {/* A. Stock Identity Section */}
                  <StockSummary
                    ticker={selectedTicker}
                    stockData={stockData}
                    isWatchlisted={watchlist.includes(selectedTicker)}
                    onToggleWatchlist={() => toggleWatchlist(selectedTicker)}
                    onCompareClick={() => handleNavigate('compare')}
                  />

                  {/* B. Prediction Highlight Section (Live PyTorch Inference via FastAPI /api/predict) */}
                  <PredictionCard
                    key={`pred-${selectedTicker}`}
                    ticker={selectedTicker}
                    onPredictionLoaded={setLatestPredictionResult}
                  />

                  {/* C. Price Chart Section */}
                  <StockChart key={`chart-${selectedTicker}`} ticker={selectedTicker} stockData={stockData} />

                  {/* D. Key Technical Indicators Section */}
                  <TechnicalIndicatorsCard stockData={stockData} />

                  {/* E. Historical Data Table */}
                  <HistoricalDataTable key={`table-${selectedTicker}`} ticker={selectedTicker} stockData={stockData} />

                  {/* F. Integrated Model Performance & Evaluation (Expandable Sections) */}
                  <ModelDetailsSection
                    key={`eval-${selectedTicker}-${evalDefaultSection || 'closed'}`}
                    ticker={selectedTicker}
                    projectData={projectData}
                    tickerSamples={tickerSamples}
                    predictionResult={latestPredictionResult}
                    onNavigate={handleNavigate}
                    defaultSection={evalDefaultSection}
                  />
                </>
              ) : (
                <div className="no-data-placeholder">
                  <p>No historical market data found for ticker &ldquo;{selectedTicker}&rdquo;.</p>
                </div>
              )}
            </div>
          )}

          {/* Section D: Pillar 4 - Stock Comparison */}
          {activeView === 'compare' && (
            <StockComparisonView
              tickers={allTickers}
              onSelectTicker={handleTickerChange}
              onNavigate={handleNavigate}
            />
          )}

          {/* Section E: Protected Watchlist Route */}
          {activeView === 'watchlist' && (
            authChecking ? (
              <div className="no-data-placeholder">
                <p>Verifying authenticated session...</p>
              </div>
            ) : currentUser ? (
              <WatchlistView
                watchlist={watchlist}
                tickers={allTickers}
                onRemoveFromWatchlist={removeFromWatchlist}
                onAddToWatchlist={addToWatchlist}
                onSelectTicker={handleTickerChange}
                onNavigate={handleNavigate}
              />
            ) : (
              <div className="watchlist-empty-card">
                <div className="empty-icon-wrap">
                  <Lock size={28} />
                </div>
                <h3 className="empty-title">Authentication Required for Personal Watchlist</h3>
                <p className="empty-desc">
                  Sign in or create a StockSense account to persist and synchronize your personal S&amp;P 500 watchlist across sessions. Public research tools remain open without login.
                </p>
                <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', marginTop: '8px' }}>
                  <button
                    type="button"
                    className="btn-primary-sm"
                    onClick={() => openAuthModal('login', 'Sign in to access your synced watchlist.')}
                  >
                    <span>Sign In / Create Account</span>
                    <ArrowRight size={14} />
                  </button>
                  <button
                    type="button"
                    className="btn-secondary-sm"
                    onClick={() => handleNavigate('market')}
                  >
                    Back to Market Overview
                  </button>
                </div>
              </div>
            )
          )}
        </main>

        <footer className="app-footer">
          <div className="footer-content">
            <div className="footer-left">
              <span className="footer-title">StockSense</span>
              <span className="footer-sep">•</span>
              <span className="footer-desc">
                S&amp;P 500 Market Analytics &amp; Historical Equity Research
              </span>
            </div>
            <div className="footer-right">
              <span className="footer-stat">472 S&amp;P 500 Equities</span>
              <span className="footer-sep">•</span>
              <span className="footer-stat">458,428 Test Sequences</span>
              <span className="footer-sep">•</span>
              <span className="footer-stat">51.75% Test Accuracy</span>
            </div>
          </div>
        </footer>
      </div>
      {authModalElement}
    </ErrorBoundary>
  );
}
