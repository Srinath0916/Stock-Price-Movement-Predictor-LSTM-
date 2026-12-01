import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  LineChart,
  Compass,
  BarChart3,
  TrendingUp,
  X,
  Home,
  SlidersHorizontal,
  LogIn,
  LogOut,
  Bookmark,
  ChevronDown,
  Menu,
} from 'lucide-react';

function getInitials(name) {
  if (!name || typeof name !== 'string') return 'U';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function Header({
  activeView,
  setActiveView,
  selectedTicker,
  setSelectedTicker,
  tickerSamples = {},
  watchlistCount = 0,
  marketStream = null,
  currentUser = null,
  onOpenAuth,
  onLogout,
}) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [apiTickers, setApiTickers] = useState([]);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const userMenuRef = useRef(null);

  useEffect(() => {
    if (!userMenuOpen) return;
    const handleClickOutside = (e) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [userMenuOpen]);

  useEffect(() => {
    fetch('/api/tickers')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setApiTickers(data);
        }
      })
      .catch((err) => console.warn('Header ticker fetch:', err));
  }, []);

  const safeTickers = tickerSamples || {};
  const tickerKeys = ['AAPL', 'NVDA', 'MSFT', 'AMZN', 'GOOGL', 'META', 'TSLA'];

  const tickerList =
    apiTickers.length > 0
      ? apiTickers.map((item) => ({
          ticker: item.ticker,
          name: item.name,
          sector: item.sector,
          price: item.latestPrice,
          change: item.changePct,
        }))
      : Object.keys(safeTickers).map((tk) => {
          const item = safeTickers[tk] || {};
          const hist = item.history || [];
          const latest = hist[hist.length - 1] || {};
          return {
            ticker: tk,
            name: item.name || tk,
            sector: item.sector || 'Equities',
            price: item.stats?.latestPrice || latest.close || 0,
            change: latest.dailyReturn !== undefined ? latest.dailyReturn : 0,
          };
        });

  const filteredTickers = tickerList.filter(
    (item) =>
      item.ticker.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.sector.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleSelect = (tk) => {
    setSelectedTicker(tk);
    setActiveView('analysis');
    setSearchOpen(false);
    setSearchQuery('');
  };

  const handleSearchKeyDown = (e) => {
    if (e.key === 'Escape') {
      setSearchOpen(false);
    } else if (e.key === 'Enter' && filteredTickers.length > 0) {
      e.preventDefault();
      handleSelect(filteredTickers[0].ticker);
    }
  };

  const navigateAndClose = (view) => {
    setMobileNavOpen(false);
    setActiveView(view);
  };

  return (
    <header className="app-header">
      {/* Primary Navigation Row */}
      <div className="header-container">
        {/* Left: Brand */}
        <div className="brand-area" onClick={() => navigateAndClose('landing')}>
          <div className="brand-symbol">
            <TrendingUp size={17} />
          </div>
          <div className="brand-text">
            <span className="brand-name">StockSense</span>
            <span className="brand-sub">S&amp;P 500 Analytics</span>
          </div>
        </div>

        {/* Center: Always-Visible Global Stock Search */}
        <div className="header-search-slot">
          <div className="search-container">
            <div className="search-input-wrap" onClick={() => setSearchOpen(true)}>
              <Search size={14} className="search-icon" />
              <input
                type="text"
                className="search-input"
                aria-label="Search S&P 500 stocks"
                placeholder={
                  searchOpen
                    ? 'Search by ticker, company, or sector...'
                    : `Search 472 stocks (${selectedTicker})`
                }
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (!searchOpen) setSearchOpen(true);
                }}
                onFocus={() => setSearchOpen(true)}
                onKeyDown={handleSearchKeyDown}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="search-clear"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSearchQuery('');
                  }}
                  aria-label="Clear search"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            {searchOpen && (
              <>
                <div
                  className="search-backdrop"
                  style={{ position: 'fixed', inset: 0, zIndex: 150 }}
                  onClick={() => setSearchOpen(false)}
                />
                <div className="search-dropdown">
                  <div className="dropdown-header">
                    S&amp;P 500 Universe ({tickerList.length})
                  </div>
                  <div className="search-results-list">
                    {filteredTickers.length > 0 ? (
                      filteredTickers.slice(0, 50).map((item) => (
                        <button
                          key={item.ticker}
                          type="button"
                          className={`search-result-item ${
                            selectedTicker === item.ticker ? 'selected' : ''
                          }`}
                          onClick={() => handleSelect(item.ticker)}
                        >
                          <div className="result-main">
                            <span className="result-ticker font-mono">{item.ticker}</span>
                            <span className="result-name">{item.name}</span>
                          </div>
                          <div className="result-side">
                            <span className="result-price font-mono">
                              ${item.price ? item.price.toFixed(2) : '—'}
                            </span>
                            <span
                              className={`result-sector font-mono ${
                                item.change >= 0 ? 'text-up' : 'text-down'
                              }`}
                            >
                              {item.change >= 0 ? '+' : ''}
                              {item.change ? item.change.toFixed(2) : '0.00'}%
                            </span>
                          </div>
                        </button>
                      ))
                    ) : (
                      <div className="no-results">
                        No constituents matching &ldquo;{searchQuery}&rdquo;
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Right: Primary Navigation + Account Controls */}
        <div className="header-right">
          <nav className="view-nav" aria-label="Primary navigation">
            <button
              type="button"
              className={`nav-tab ${activeView === 'landing' ? 'active' : ''}`}
              onClick={() => navigateAndClose('landing')}
            >
              <Home size={14} />
              <span>Home</span>
            </button>

            <button
              type="button"
              className={`nav-tab ${activeView === 'market' ? 'active' : ''}`}
              onClick={() => navigateAndClose('market')}
            >
              <BarChart3 size={14} />
              <span>Market</span>
            </button>

            <button
              type="button"
              className={`nav-tab ${
                activeView === 'explorer' || activeView === 'discovery' ? 'active' : ''
              }`}
              onClick={() => navigateAndClose('explorer')}
            >
              <Compass size={14} />
              <span>Explorer</span>
            </button>

            <button
              type="button"
              className={`nav-tab ${
                activeView === 'analysis' || activeView === 'dashboard' ? 'active' : ''
              }`}
              onClick={() => navigateAndClose('analysis')}
            >
              <LineChart size={14} />
              <span>Analysis</span>
            </button>

            <button
              type="button"
              className={`nav-tab ${activeView === 'compare' ? 'active' : ''}`}
              onClick={() => navigateAndClose('compare')}
            >
              <SlidersHorizontal size={14} />
              <span>Compare</span>
            </button>
          </nav>

          {/* Account Menu / Sign In (Always unclipped) */}
          <div className="header-account-slot">
            {currentUser ? (
              <div className="header-user-menu" ref={userMenuRef}>
                <button
                  type="button"
                  className="header-user-trigger"
                  onClick={() => setUserMenuOpen((prev) => !prev)}
                  aria-expanded={userMenuOpen}
                  title={`Signed in as ${currentUser.name} (${currentUser.email})`}
                >
                  <span className="header-user-avatar font-mono">
                    {getInitials(currentUser.name)}
                  </span>
                  <span className="header-user-name">{currentUser.name}</span>
                  <ChevronDown size={13} />
                </button>

                {userMenuOpen && (
                  <div className="header-user-dropdown">
                    <div className="header-user-info">
                      <div className="header-user-info-name">{currentUser.name}</div>
                      <div className="header-user-info-email">{currentUser.email}</div>
                    </div>
                    <button
                      type="button"
                      className="header-user-action"
                      onClick={() => {
                        setUserMenuOpen(false);
                        setActiveView('watchlist');
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                        <Bookmark size={14} />
                        <span>Personal Watchlist</span>
                      </span>
                      <span className="badge badge-emerald font-mono">{watchlistCount}</span>
                    </button>
                    <button
                      type="button"
                      className="header-user-action logout"
                      onClick={() => {
                        setUserMenuOpen(false);
                        onLogout?.();
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                        <LogOut size={14} />
                        <span>Log Out</span>
                      </span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                className="nav-tab nav-tab-login"
                onClick={() => onOpenAuth?.('login')}
                title="Sign In or Create Account"
              >
                <LogIn size={13} />
                <span>Log In</span>
              </button>
            )}

            <button
              type="button"
              className="header-mobile-toggle"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              aria-expanded={mobileNavOpen}
            >
              {mobileNavOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>
      </div>

      {/* Responsive Mobile Navigation Drawer */}
      {mobileNavOpen && (
        <div className="header-mobile-drawer">
          <button
            type="button"
            className={`header-mobile-link ${activeView === 'landing' ? 'active' : ''}`}
            onClick={() => navigateAndClose('landing')}
          >
            <Home size={14} />
            <span>Home</span>
          </button>
          <button
            type="button"
            className={`header-mobile-link ${activeView === 'market' ? 'active' : ''}`}
            onClick={() => navigateAndClose('market')}
          >
            <BarChart3 size={14} />
            <span>Market Overview</span>
          </button>
          <button
            type="button"
            className={`header-mobile-link ${
              activeView === 'explorer' || activeView === 'discovery' ? 'active' : ''
            }`}
            onClick={() => navigateAndClose('explorer')}
          >
            <Compass size={14} />
            <span>Stock Explorer</span>
          </button>
          <button
            type="button"
            className={`header-mobile-link ${
              activeView === 'analysis' || activeView === 'dashboard' ? 'active' : ''
            }`}
            onClick={() => navigateAndClose('analysis')}
          >
            <LineChart size={14} />
            <span>Stock Analysis</span>
          </button>
          <button
            type="button"
            className={`header-mobile-link ${activeView === 'compare' ? 'active' : ''}`}
            onClick={() => navigateAndClose('compare')}
          >
            <SlidersHorizontal size={14} />
            <span>Stock Comparison</span>
          </button>
          {currentUser && (
            <button
              type="button"
              className={`header-mobile-link ${activeView === 'watchlist' ? 'active' : ''}`}
              onClick={() => navigateAndClose('watchlist')}
            >
              <Bookmark size={14} />
              <span>Personal Watchlist ({watchlistCount})</span>
            </button>
          )}
        </div>
      )}

      {/* Secondary Market Telemetry & Quick Ticker Strip (Non-overlapping) */}
      <div className="header-telemetry-bar">
        <div className="header-telemetry-inner">
          <div className="header-live-tape">
            {marketStream ? (
              <>
                <div
                  className="header-market-pill"
                  title={`Status: ${marketStream.marketStatus || 'Market Closed'} (${
                    marketStream.timestamp || ''
                  })`}
                >
                  <span
                    className={`status-pulse ${
                      marketStream.isOpen
                        ? 'open'
                        : marketStream.marketStatus?.includes('Pre') ||
                          marketStream.marketStatus?.includes('After')
                        ? 'pre-post'
                        : 'closed'
                    }`}
                  />
                  <span>{marketStream.marketStatus || 'Market Closed'}</span>
                </div>

                {marketStream.indices && (
                  <div className="header-indices-strip">
                    {marketStream.indices['^GSPC'] && (
                      <button
                        type="button"
                        className="header-index-chip"
                        onClick={() => navigateAndClose('market')}
                        title="S&P 500 Index — Click to view Market Overview"
                      >
                        <span className="idx-sym">S&amp;P 500</span>
                        <span className="idx-price font-mono">
                          {marketStream.indices['^GSPC'].price
                            ? marketStream.indices['^GSPC'].price.toLocaleString('en-US', {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })
                            : '—'}
                        </span>
                        <span
                          className={`idx-chg font-mono ${
                            marketStream.indices['^GSPC'].changePct >= 0 ? 'text-up' : 'text-down'
                          }`}
                        >
                          {marketStream.indices['^GSPC'].changePct >= 0 ? '+' : ''}
                          {marketStream.indices['^GSPC'].changePct
                            ? marketStream.indices['^GSPC'].changePct.toFixed(2)
                            : '0.00'}
                          %
                        </span>
                      </button>
                    )}
                    {marketStream.indices['^IXIC'] && (
                      <button
                        type="button"
                        className="header-index-chip"
                        onClick={() => navigateAndClose('market')}
                        title="NASDAQ Composite — Click to view Market Overview"
                      >
                        <span className="idx-sym">NASDAQ</span>
                        <span className="idx-price font-mono">
                          {marketStream.indices['^IXIC'].price
                            ? marketStream.indices['^IXIC'].price.toLocaleString('en-US', {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })
                            : '—'}
                        </span>
                        <span
                          className={`idx-chg font-mono ${
                            marketStream.indices['^IXIC'].changePct >= 0 ? 'text-up' : 'text-down'
                          }`}
                        >
                          {marketStream.indices['^IXIC'].changePct >= 0 ? '+' : ''}
                          {marketStream.indices['^IXIC'].changePct
                            ? marketStream.indices['^IXIC'].changePct.toFixed(2)
                            : '0.00'}
                          %
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </>
            ) : (
              <span className="header-telemetry-hint font-mono">
                S&amp;P 500 Equity Research Terminal
              </span>
            )}
          </div>

          <div className="quick-chips" aria-label="Quick stock shortcuts">
            <span className="quick-chips-label font-mono">Quick:</span>
            {tickerKeys.map((tk) => (
              <button
                key={tk}
                type="button"
                className={`ticker-chip ${
                  selectedTicker === tk && activeView === 'analysis' ? 'active' : ''
                }`}
                onClick={() => {
                  setSelectedTicker(tk);
                  setActiveView('analysis');
                }}
              >
                {tk}
              </button>
            ))}
          </div>
        </div>
      </div>
    </header>
  );
}
