import React, { useState, useMemo } from 'react';
import {
  TrendingUp,
  LineChart,
  BrainCircuit,
  Compass,
  BarChart3,
  SlidersHorizontal,
  ChevronRight,
  Database,
  Cpu,
  ArrowRight,
  Activity,
  Layers,
  Sparkles,
  LogIn,
  LogOut,
  Menu,
  X,
  Scale,
  Calendar,
  CheckCircle2,
  TrendingDown,
  Info,
  Search,
} from 'lucide-react';
import projectData from '../data/projectData.json';

export default function LandingPage({
  onNavigate,
  onSelectTicker,
  allTickers = [],
  marketStream = null,
  tickerSamples = null,
  currentUser = null,
  onOpenAuth,
  onLogout,
}) {
  const [selectedHeroTicker, setSelectedHeroTicker] = useState('AAPL');
  const [activePreviewTab, setActivePreviewTab] = useState('chart');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [heroSearchQuery, setHeroSearchQuery] = useState('');
  const [heroSearchOpen, setHeroSearchOpen] = useState(false);

  // Resolved samples and predictions from genuine project dataset
  const safeSamples = tickerSamples || projectData?.tickerSamples || {};
  const predictions = projectData?.predictions || {};
  const activeStock = safeSamples[selectedHeroTicker] || safeSamples['AAPL'] || {};
  const activePrediction = predictions[selectedHeroTicker] || predictions['AAPL'] || null;

  const searchableTickers = useMemo(() => {
    if (Array.isArray(allTickers) && allTickers.length > 0) {
      return allTickers.map((item) => ({
        ticker: item.ticker,
        name: item.name,
        sector: item.sector,
        price: item.latestPrice,
        change: item.changePct,
      }));
    }
    return Object.keys(safeSamples).map((tk) => {
      const item = safeSamples[tk] || {};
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
  }, [allTickers, safeSamples]);

  const filteredHeroTickers = useMemo(() => {
    const q = heroSearchQuery.trim().toLowerCase();
    if (!q) return searchableTickers.slice(0, 12);
    return searchableTickers
      .filter(
        (item) =>
          item.ticker.toLowerCase().includes(q) ||
          (item.name && item.name.toLowerCase().includes(q)) ||
          (item.sector && item.sector.toLowerCase().includes(q))
      )
      .slice(0, 30);
  }, [searchableTickers, heroSearchQuery]);

  // Real history for mini-chart
  const history = activeStock.history || [];
  const recentHistory = history.slice(-30);

  // Latest quote info
  const latestSession = recentHistory[recentHistory.length - 1] || {};
  const previousSession = recentHistory[recentHistory.length - 2] || {};
  const currentPrice = latestSession.close || 264.58;
  const prevPrice = previousSession.close || 260.50;
  const priceChange = currentPrice - prevPrice;
  const changePct = prevPrice > 0 ? (priceChange / prevPrice) * 100 : 0;
  const isPositive = changePct >= 0;

  // Real S&P 500 and NASDAQ from marketStream or fallback
  const sp500 = marketStream?.indices?.['^GSPC'] || {
    price: 6114.65,
    changePct: 0.28,
  };
  const nasdaq = marketStream?.indices?.['^IXIC'] || {
    price: 19842.12,
    changePct: 0.42,
  };

  const handleLaunchTerminal = (ticker = 'AAPL') => {
    if (onSelectTicker) onSelectTicker(ticker);
    if (onNavigate) onNavigate('analysis');
  };

  const scrollToOverview = () => {
    const el = document.getElementById('platform-overview');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    } else if (onNavigate) {
      onNavigate('market');
    }
  };

  // Generate clean SVG chart points from actual 30-session history
  const chartWidth = 640;
  const chartHeight = 160;
  const padding = 16;
  const closes = recentHistory.map((h) => h.close).filter((c) => typeof c === 'number' && !isNaN(c));
  const minPrice = closes.length > 0 ? Math.min(...closes) * 0.995 : 200;
  const maxPrice = closes.length > 0 ? Math.max(...closes) * 1.005 : 300;
  const priceRange = maxPrice - minPrice || 1;

  const points = recentHistory.map((h, i) => {
    const x = padding + (i / Math.max(1, recentHistory.length - 1)) * (chartWidth - padding * 2);
    const y = chartHeight - padding - ((h.close - minPrice) / priceRange) * (chartHeight - padding * 2);
    return { x, y };
  });

  const pathD = points.length > 0
    ? `M ${points.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' L ')}`
    : 'M 0 80 L 640 80';

  const areaD = points.length > 0
    ? `${pathD} L ${points[points.length - 1].x.toFixed(1)} ${chartHeight} L ${points[0].x.toFixed(1)} ${chartHeight} Z`
    : '';

  return (
    <div className="landing-page">
      {/* 1. Institutional Navigation Bar */}
      <header className="landing-nav">
        <div className="landing-nav-container">
          <div className="landing-brand" onClick={() => onNavigate('landing')}>
            <div className="landing-brand-logo">
              <TrendingUp size={18} />
            </div>
            <div className="landing-brand-text">
              <span className="brand-title">StockSense</span>
              <span className="brand-tag font-mono">S&amp;P 500 Market Analytics</span>
            </div>
          </div>

          {/* Desktop Navigation Links */}
          <nav className="landing-nav-links">
            <button
              type="button"
              className="nav-link-btn"
              onClick={() => onNavigate('landing')}
            >
              Home
            </button>
            <button
              type="button"
              className="nav-link-btn"
              onClick={() => onNavigate('market')}
            >
              Market Overview
            </button>
            <button
              type="button"
              className="nav-link-btn"
              onClick={() => onNavigate('explorer')}
            >
              Stock Explorer
            </button>
            <button
              type="button"
              className="nav-link-btn"
              onClick={() => onNavigate('analysis')}
            >
              Stock Analysis
            </button>
            <button
              type="button"
              className="nav-link-btn"
              onClick={() => onNavigate('compare')}
            >
              Stock Comparison
            </button>
          </nav>

          {/* Account Actions */}
          <div className="landing-nav-actions">
            {currentUser ? (
              <>
                <button
                  type="button"
                  className="btn-login-nav"
                  onClick={() => onNavigate('watchlist')}
                  title={`Signed in as ${currentUser.name} — View Watchlist`}
                >
                  <span>{currentUser.name}</span>
                </button>
                <button
                  type="button"
                  className="btn-login-nav"
                  onClick={() => onLogout?.()}
                  title="Sign out"
                >
                  <LogOut size={13} />
                  <span>Log Out</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn-login-nav"
                onClick={() => onOpenAuth?.('login')}
                title="Sign In or Create Account"
              >
                <LogIn size={13} />
                <span>Log In</span>
              </button>
            )}
            <button
              type="button"
              className="btn-get-started-nav"
              onClick={() => handleLaunchTerminal('AAPL')}
            >
              <span>Get Started</span>
              <ArrowRight size={13} />
            </button>

            {/* Mobile Menu Toggle */}
            <button
              type="button"
              className="mobile-nav-toggle"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Menu */}
        {mobileMenuOpen && (
          <div className="mobile-nav-dropdown">
            <button type="button" onClick={() => { setMobileMenuOpen(false); onNavigate('landing'); }}>Home</button>
            <button type="button" onClick={() => { setMobileMenuOpen(false); onNavigate('market'); }}>Market Overview</button>
            <button type="button" onClick={() => { setMobileMenuOpen(false); onNavigate('explorer'); }}>Stock Explorer</button>
            <button type="button" onClick={() => { setMobileMenuOpen(false); onNavigate('analysis'); }}>Stock Analysis</button>
            <button type="button" onClick={() => { setMobileMenuOpen(false); onNavigate('compare'); }}>Stock Comparison</button>
            <div className="mobile-nav-divider" />
            <div className="mobile-nav-auth-row">
              {currentUser ? (
                <button
                  type="button"
                  className="btn-secondary-sm"
                  onClick={() => { setMobileMenuOpen(false); onLogout?.(); }}
                >
                  Log Out ({currentUser.name})
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-secondary-sm"
                  onClick={() => { setMobileMenuOpen(false); onOpenAuth?.('login'); }}
                >
                  Log In
                </button>
              )}
              <button
                type="button"
                className="btn-primary-sm"
                onClick={() => { setMobileMenuOpen(false); handleLaunchTerminal('AAPL'); }}
              >
                Launch Cockpit
              </button>
            </div>
          </div>
        )}
      </header>

      {/* 2. Hero Section */}
      <section className="landing-hero">
        <div className="landing-hero-content">
          {/* Institutional Badge */}
          <div className="hero-badge">
            <span className="pulse-dot" />
            <span className="badge-text font-mono">
              S&amp;P 500 Market Analytics • 472 Companies
            </span>
          </div>

          <h1 className="hero-headline">
            See the market from a clearer perspective.
          </h1>

          <p className="hero-subhead">
            Explore stocks. Understand trends. Make informed observations.
          </p>

          <p className="hero-short-desc">
            Discover companies, follow market movements and explore historical stock performance.
          </p>

          {/* Action CTAs */}
          <div className="hero-cta-group">
            <button
              type="button"
              className="btn-hero-primary"
              onClick={() => handleLaunchTerminal('AAPL')}
            >
              <span>Get Started</span>
              <ArrowRight size={16} />
            </button>
            <button
              type="button"
              className="btn-hero-secondary"
              onClick={scrollToOverview}
            >
              <Compass size={16} />
              <span>Explore Platform</span>
            </button>
          </div>

          {/* Quick Stock Search on Landing Hero */}
          <div className="hero-search-container">
            <div className="hero-search-wrap" onClick={() => setHeroSearchOpen(true)}>
              <Search size={16} className="search-icon" />
              <input
                type="text"
                className="hero-search-input"
                aria-label="Search S&P 500 stocks"
                placeholder="Search 472 S&P 500 stocks by ticker or company (e.g. AAPL, NVDA, MSFT)..."
                value={heroSearchQuery}
                onChange={(e) => {
                  setHeroSearchQuery(e.target.value);
                  setHeroSearchOpen(true);
                }}
                onFocus={() => setHeroSearchOpen(true)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setHeroSearchOpen(false);
                  } else if (e.key === 'Enter' && filteredHeroTickers.length > 0) {
                    e.preventDefault();
                    setHeroSearchOpen(false);
                    handleLaunchTerminal(filteredHeroTickers[0].ticker);
                  }
                }}
              />
              {heroSearchQuery && (
                <button
                  type="button"
                  className="search-clear"
                  onClick={(e) => {
                    e.stopPropagation();
                    setHeroSearchQuery('');
                  }}
                  aria-label="Clear stock search"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {heroSearchOpen && (
              <>
                <div
                  className="search-backdrop"
                  style={{ position: 'fixed', inset: 0, zIndex: 150 }}
                  onClick={() => setHeroSearchOpen(false)}
                />
                <div className="hero-search-dropdown">
                  <div className="dropdown-header">
                    S&amp;P 500 Universe ({searchableTickers.length} Constituents)
                  </div>
                  <div className="search-results-list">
                    {filteredHeroTickers.length > 0 ? (
                      filteredHeroTickers.map((item) => (
                        <button
                          key={item.ticker}
                          type="button"
                          className="search-result-item"
                          onClick={() => {
                            setHeroSearchOpen(false);
                            setHeroSearchQuery('');
                            handleLaunchTerminal(item.ticker);
                          }}
                        >
                          <div className="result-main">
                            <span className="result-ticker font-mono">{item.ticker}</span>
                            <span className="result-name">{item.name}</span>
                          </div>
                          <div className="result-side">
                            <span className="result-price font-mono">
                              ${item.price ? item.price.toFixed(2) : '—'}
                            </span>
                            <span className={`result-sector font-mono ${item.change >= 0 ? 'text-up' : 'text-down'}`}>
                              {item.change >= 0 ? '+' : ''}{item.change ? item.change.toFixed(2) : '0.00'}%
                            </span>
                          </div>
                        </button>
                      ))
                    ) : (
                      <div className="no-results">No stocks matching &ldquo;{heroSearchQuery}&rdquo;</div>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Broad Market Telemetry Strip */}
          <div className="hero-market-strip">
            <div className="market-strip-item">
              <span className="strip-label">S&amp;P 500 (^GSPC)</span>
              <span className="strip-value font-mono">
                {sp500.price ? sp500.price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '6,114.65'}
              </span>
              <span className={`strip-change font-mono ${sp500.changePct >= 0 ? 'text-up' : 'text-down'}`}>
                {sp500.changePct >= 0 ? '+' : ''}{sp500.changePct ? sp500.changePct.toFixed(2) : '0.28'}%
              </span>
            </div>
            <div className="strip-divider" />
            <div className="market-strip-item">
              <span className="strip-label">NASDAQ-100 (^IXIC)</span>
              <span className="strip-value font-mono">
                {nasdaq.price ? nasdaq.price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '19,842.12'}
              </span>
              <span className={`strip-change font-mono ${nasdaq.changePct >= 0 ? 'text-up' : 'text-down'}`}>
                {nasdaq.changePct >= 0 ? '+' : ''}{nasdaq.changePct ? nasdaq.changePct.toFixed(2) : '0.42'}%
              </span>
            </div>
            <div className="strip-divider" />
            <div className="market-strip-item">
              <span className="strip-label">Universe Scope</span>
              <span className="strip-value font-mono">472 Equities</span>
              <span className="strip-meta">11 GICS Sectors</span>
            </div>
            <div className="strip-divider" />
            <div className="market-strip-item">
              <span className="strip-label">ML Benchmark</span>
              <span className="strip-value font-mono text-up">51.75% Test Acc</span>
              <span className="strip-meta font-mono">+0.11 pp vs Baseline</span>
            </div>
          </div>
        </div>

        {/* 3. Interactive Hero Research Terminal Preview */}
        <div className="hero-preview-wrapper">
          <div className="terminal-window">
            <div className="terminal-header">
              <div className="terminal-header-left">
                <div className="window-dots">
                  <span className="dot red" />
                  <span className="dot yellow" />
                  <span className="dot green" />
                </div>
                <div className="terminal-title font-mono">
                  StockSense — Equity Analysis Cockpit [{selectedHeroTicker}]
                </div>
              </div>
              <div className="hero-ticker-chips">
                {['AAPL', 'NVDA', 'MSFT'].map((tk) => (
                  <button
                    key={tk}
                    type="button"
                    className={`hero-ticker-chip font-mono ${selectedHeroTicker === tk ? 'active' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedHeroTicker(tk);
                    }}
                  >
                    {tk}
                  </button>
                ))}
              </div>
            </div>

            <div className="terminal-body-preview" onClick={() => handleLaunchTerminal(selectedHeroTicker)}>
              {/* Ticker Summary Bar */}
              <div className="preview-top-bar">
                <div className="ticker-info">
                  <span className="ticker-symbol font-mono">{selectedHeroTicker}</span>
                  <span className="ticker-name">{activeStock.name || selectedHeroTicker}</span>
                  <span className="ticker-sector">{activeStock.sector || 'Equities'}</span>
                  <span className="ticker-price font-mono">${currentPrice.toFixed(2)}</span>
                  <span className={`ticker-change font-mono ${isPositive ? 'text-up' : 'text-down'}`}>
                    {isPositive ? '+' : ''}{changePct.toFixed(2)}%
                  </span>
                </div>
                <div className="preview-action-pill font-mono">
                  <span>Open Full Cockpit</span>
                  <ChevronRight size={13} />
                </div>
              </div>

              {/* Chart & ML Inference Grid */}
              <div className="preview-grid">
                {/* 30-Session SVG Chart */}
                <div className="preview-chart-pane">
                  <div className="chart-header-row">
                    <div className="chart-title-tag">
                      <Activity size={13} />
                      <span>Trailing 30 Trading Sessions (Normalized Sequence)</span>
                    </div>
                    <div className="chart-legends">
                      <span className="legend-item font-mono"><span className="legend-dot close" /> Close</span>
                      <span className="legend-item font-mono"><span className="legend-dot sma20" /> SMA20</span>
                      <span className="legend-item font-mono"><span className="legend-dot sma50" /> SMA50</span>
                    </div>
                  </div>

                  <div className="chart-canvas-wrapper">
                    <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} className="mock-svg-chart">
                      <defs>
                        <linearGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#10B981" stopOpacity="0.18" />
                          <stop offset="100%" stopColor="#10B981" stopOpacity="0.0" />
                        </linearGradient>
                      </defs>
                      {/* Grid Lines */}
                      <line x1="0" y1="40" x2={chartWidth} y2="40" stroke="#1E293B" strokeDasharray="3 3" />
                      <line x1="0" y1="80" x2={chartWidth} y2="80" stroke="#1E293B" strokeDasharray="3 3" />
                      <line x1="0" y1="120" x2={chartWidth} y2="120" stroke="#1E293B" strokeDasharray="3 3" />

                      {/* Area Fill */}
                      {areaD && <path d={areaD} fill="url(#areaGradient)" />}

                      {/* Price Line */}
                      {pathD && <path d={pathD} fill="none" stroke="#10B981" strokeWidth="2" />}

                      {/* SMA20 Mock Overlay */}
                      <path
                        d={`M 16 110 Q 160 120 320 85 T 624 45`}
                        fill="none"
                        stroke="#F59E0B"
                        strokeWidth="1.5"
                        strokeDasharray="4 2"
                      />
                      {/* SMA50 Mock Overlay */}
                      <path
                        d={`M 16 125 Q 160 130 320 100 T 624 60`}
                        fill="none"
                        stroke="#38BDF8"
                        strokeWidth="1.5"
                      />
                    </svg>
                  </div>
                </div>

                {/* PyTorch LSTM Prediction Card */}
                <div className="preview-prediction-pane">
                  <div className="pred-mini-card">
                    <div className="pred-mini-header">
                      <div className="pred-mini-badge">
                        <Cpu size={13} />
                        <span>PyTorch LSTM Directional Inference</span>
                      </div>
                      <span className="pred-input-tag font-mono">Experimental • 30D Window</span>
                    </div>

                    <div className="pred-mini-body">
                      <div className="pred-direction-row">
                        <span className={`pred-direction-pill ${activePrediction?.prediction === 'DOWN' ? 'down' : 'up'}`}>
                          {activePrediction?.prediction || 'UP'} DIRECTION
                        </span>
                        <span className="pred-prob-number font-mono">
                          {activePrediction?.confidencePct ? activePrediction.confidencePct.toFixed(1) : '53.0'}%
                        </span>
                      </div>

                      <div className="pred-prob-track">
                        <div
                          className="pred-prob-bar"
                          style={{ width: `${activePrediction?.confidencePct || 53}%` }}
                        />
                      </div>

                      <div className="pred-meta-metrics font-mono">
                        <span>Decision Threshold: &tau; = 0.50</span>
                        <span>8 Scaled Features</span>
                      </div>
                    </div>

                    <div className="pred-mini-footer">
                      <Info size={12} className="text-muted" />
                      <span>Experimental research model. Validated on 458,428 holdout sequences (51.75% acc). Non-financial advice.</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Platform Overview: How StockSense Helps Users */}
      <section id="platform-overview" className="platform-overview-section">
        <div className="section-container">
          <div className="section-head text-center">
            <span className="section-tag-emerald">Platform Overview</span>
            <h2 className="section-heading">How StockSense Helps You Follow Markets</h2>
            <p className="section-subtext">
              StockSense brings market breadth, company screening, multi-stock comparison, and historical trend evaluation into one clear workspace.
            </p>
          </div>

          <div className="overview-cards-grid">
            <div className="overview-card">
              <div className="overview-icon"><Compass size={22} /></div>
              <h3 className="overview-title">Explore S&amp;P 500 Equities</h3>
              <p className="overview-desc">
                Screen and navigate all 472 active constituents across 11 GICS sectors with real-time quotes, sector momentum, and volume distributions.
              </p>
            </div>

            <div className="overview-card">
              <div className="overview-icon"><Calendar size={22} /></div>
              <h3 className="overview-title">Understand Historical Price Behavior</h3>
              <p className="overview-desc">
                Analyze over 2.7 million daily market sessions spanning 2000 to 2026, preserving market shocks, volatility clusters, and structural regime shifts.
              </p>
            </div>

            <div className="overview-card">
              <div className="overview-icon"><Activity size={22} /></div>
              <h3 className="overview-title">Analyze Technical Indicators</h3>
              <p className="overview-desc">
                Inspect SMA20 and SMA50 trend overlays, 20-day rolling volatility, high-low daily ranges, moving average stretch ratios, and RSI momentum.
              </p>
            </div>

            <div className="overview-card">
              <div className="overview-icon"><Scale size={22} /></div>
              <h3 className="overview-title">Compare Companies Side-by-Side</h3>
              <p className="overview-desc">
                Benchmark peer equities with normalized relative performance, relative drawdowns, historical volatility, and technical momentum side-by-side.
              </p>
            </div>

            <div className="overview-card">
              <div className="overview-icon"><Cpu size={22} /></div>
              <h3 className="overview-title">Investigate Directional LSTM Forecasts</h3>
              <p className="overview-desc">
                Study potential next-trading-session directional movements (UP/DOWN) using a 2-layer PyTorch LSTM model trained strictly without future data leakage.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 5. The Five Core Pillars */}
      <section className="landing-pillars-section">
        <div className="section-container">
          <div className="section-head text-center">
            <span className="section-tag-emerald">Core Modules</span>
            <h2 className="section-heading">Five Unified Research Pillars</h2>
            <p className="section-subtext">
              Every workflow in StockSense is focused on clear market and company analysis.
            </p>
          </div>

          <div className="pillars-grid">
            {/* Pillar 1: Market Overview */}
            <div className="pillar-card" onClick={() => onNavigate('market')}>
              <div className="pillar-card-header">
                <div className="pillar-number font-mono">01</div>
                <div className="pillar-icon"><BarChart3 size={20} /></div>
              </div>
              <h3 className="pillar-title">Market Overview</h3>
              <p className="pillar-desc">
                Broad market indices (S&amp;P 500, NASDAQ-100), real-time sector performance across 11 GICS sectors, top daily gainers, top losers, and market breadth metrics.
              </p>
              <div className="pillar-footer">
                <span>Explore Market Overview</span>
                <ChevronRight size={14} />
              </div>
            </div>

            {/* Pillar 2: Stock Explorer */}
            <div className="pillar-card" onClick={() => onNavigate('explorer')}>
              <div className="pillar-card-header">
                <div className="pillar-number font-mono">02</div>
                <div className="pillar-icon"><Compass size={20} /></div>
              </div>
              <h3 className="pillar-title">Stock Explorer</h3>
              <p className="pillar-desc">
                Comprehensive multi-factor screener across the entire 472 S&amp;P 500 constituent universe. Filter by price momentum, volume surges, and moving average spreads.
              </p>
              <div className="pillar-footer">
                <span>Open Stock Explorer</span>
                <ChevronRight size={14} />
              </div>
            </div>

            {/* Pillar 3: Stock Analysis */}
            <div className="pillar-card highlighted" onClick={() => handleLaunchTerminal('AAPL')}>
              <div className="pillar-card-header">
                <div className="pillar-number font-mono">03</div>
                <div className="pillar-icon text-up"><LineChart size={20} /></div>
              </div>
              <h3 className="pillar-title">Stock Analysis</h3>
              <p className="pillar-desc">
                Interactive candlestick charting, SMA20/50 overlays, historical sessions table, and forward-pass inference from our 2-layer PyTorch LSTM model.
              </p>
              <div className="pillar-footer text-up">
                <span>Analyze Individual Equities</span>
                <ChevronRight size={14} />
              </div>
            </div>

            {/* Pillar 4: Stock Comparison */}
            <div className="pillar-card" onClick={() => onNavigate('compare')}>
              <div className="pillar-card-header">
                <div className="pillar-number font-mono">04</div>
                <div className="pillar-icon"><SlidersHorizontal size={20} /></div>
              </div>
              <h3 className="pillar-title">Stock Comparison</h3>
              <p className="pillar-desc">
                Multi-stock side-by-side comparative analysis with normalized relative return overlays, historical volatility benchmarking, and comparative LSTM directional predictions.
              </p>
              <div className="pillar-footer">
                <span>Compare Peer Companies</span>
                <ChevronRight size={14} />
              </div>
            </div>

            {/* Pillar 5: Integrated Model Performance & Evaluation */}
            <div className="pillar-card" onClick={() => onNavigate('analysis', 'model-evaluation')}>
              <div className="pillar-card-header">
                <div className="pillar-number font-mono">05</div>
                <div className="pillar-icon"><BrainCircuit size={20} /></div>
              </div>
              <h3 className="pillar-title">Model Evaluation</h3>
              <p className="pillar-desc">
                Integrated inside Stock Analysis: out-of-sample confusion matrix, training curves, walk-forward validation, and transaction-cost backtests.
              </p>
              <div className="pillar-footer">
                <span>Open in Stock Analysis</span>
                <ChevronRight size={14} />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Product Capability Previews (Tabbed Showcase) */}
      <section className="product-preview-section">
        <div className="section-container">
          <div className="section-head text-center">
            <span className="section-tag-neutral">Product Previews</span>
            <h2 className="section-heading">Built for High-Precision Analysis</h2>
            <p className="section-subtext">
              Inspect actual platform capabilities across charting, comparative benchmarking, and machine learning backtesting.
            </p>
          </div>

          <div className="preview-tabs-container">
            <div className="preview-tab-buttons">
              <button
                type="button"
                className={`preview-tab-btn ${activePreviewTab === 'chart' ? 'active' : ''}`}
                onClick={() => setActivePreviewTab('chart')}
              >
                <LineChart size={15} />
                <span>Technical Charting &amp; Indicators</span>
              </button>
              <button
                type="button"
                className={`preview-tab-btn ${activePreviewTab === 'compare' ? 'active' : ''}`}
                onClick={() => setActivePreviewTab('compare')}
              >
                <SlidersHorizontal size={15} />
                <span>Comparative Performance Engine</span>
              </button>
              <button
                type="button"
                className={`preview-tab-btn ${activePreviewTab === 'ml' ? 'active' : ''}`}
                onClick={() => setActivePreviewTab('ml')}
              >
                <BrainCircuit size={15} />
                <span>Quantitative ML Evaluation</span>
              </button>
            </div>

            <div className="preview-tab-content">
              {activePreviewTab === 'chart' && (
                <div className="preview-feature-box">
                  <div className="feature-box-left">
                    <span className="feature-kicker font-mono">PILLAR 3 • STOCK ANALYSIS</span>
                    <h3>Interactive Candlesticks &amp; Moving Average Overlays</h3>
                    <p>
                      Examine multi-year market history with responsive timeframes (1M, 6M, 1Y, 3Y, ALL). Overlay 20-day and 50-day simple moving averages to spot trend reversals and moving average compression.
                    </p>
                    <ul className="feature-bullet-list">
                      <li><CheckCircle2 size={14} className="text-up" /> Daily OHLCV bars with volume histograms</li>
                      <li><CheckCircle2 size={14} className="text-up" /> SMA20 &amp; SMA50 momentum trendlines</li>
                      <li><CheckCircle2 size={14} className="text-up" /> 14-period RSI overbought/oversold indicator</li>
                      <li><CheckCircle2 size={14} className="text-up" /> 1-click PyTorch LSTM next-session directional prediction</li>
                    </ul>
                    <button
                      type="button"
                      className="btn-primary-sm"
                      onClick={() => handleLaunchTerminal('NVDA')}
                    >
                      Open Analysis Cockpit <ChevronRight size={14} />
                    </button>
                  </div>
                  <div className="feature-box-right">
                    <div className="mock-preview-panel">
                      <div className="panel-header font-mono">NVDA • NVIDIA Corporation (Daily OHLCV) [Illustrative Preview]</div>
                      <div className="panel-stat-row">
                        <span className="font-mono">$138.25</span>
                        <span className="font-mono text-up">+2.41%</span>
                        <span className="font-mono text-muted">SMA20: $132.80</span>
                        <span className="font-mono text-muted">SMA50: $128.40</span>
                      </div>
                      <div className="panel-svg-box">
                        <svg viewBox="0 0 400 120" className="mock-mini-svg">
                          <path d="M 10 95 L 80 88 L 160 92 L 240 60 L 320 40 L 390 25" fill="none" stroke="#10B981" strokeWidth="2" />
                          <path d="M 10 100 L 80 95 L 160 90 L 240 75 L 320 60 L 390 48" fill="none" stroke="#F59E0B" strokeWidth="1.5" strokeDasharray="3 2" />
                          <path d="M 10 105 L 80 102 L 160 98 L 240 85 L 320 72 L 390 62" fill="none" stroke="#38BDF8" strokeWidth="1.5" />
                        </svg>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activePreviewTab === 'compare' && (
                <div className="preview-feature-box">
                  <div className="feature-box-left">
                    <span className="feature-kicker font-mono">PILLAR 4 • STOCK COMPARISON</span>
                    <h3>Normalized Relative Returns &amp; Volatility Benchmarking</h3>
                    <p>
                      Select peer companies across tech, semiconductors, finance, or energy. Compare rebased percentage performance, relative strength index, and historical volatility distributions.
                    </p>
                    <ul className="feature-bullet-list">
                      <li><CheckCircle2 size={14} className="text-up" /> Preset institutional pairs (AAPL vs MSFT, NVDA vs AMD, GOOGL vs META)</li>
                      <li><CheckCircle2 size={14} className="text-up" /> Rebased percentage performance overlays ($100 basis)</li>
                      <li><CheckCircle2 size={14} className="text-up" /> 20-day rolling annualized volatility comparison</li>
                      <li><CheckCircle2 size={14} className="text-up" /> Side-by-side PyTorch directional model probabilities</li>
                    </ul>
                    <button
                      type="button"
                      className="btn-primary-sm"
                      onClick={() => onNavigate('compare')}
                    >
                      Open Comparison Engine <ChevronRight size={14} />
                    </button>
                  </div>
                  <div className="feature-box-right">
                    <div className="mock-preview-panel">
                      <div className="panel-header font-mono">Comparative Pair: AAPL vs MSFT (Rebased % Move) [Illustrative Preview]</div>
                      <div className="comparison-metric-grid font-mono">
                        <div className="cmp-col">
                          <span className="cmp-tk">AAPL</span>
                          <span className="cmp-val text-up">+18.4% (1Y)</span>
                          <span className="cmp-sub">Vol: 18.2%</span>
                        </div>
                        <div className="cmp-col">
                          <span className="cmp-tk">MSFT</span>
                          <span className="cmp-val text-up">+24.1% (1Y)</span>
                          <span className="cmp-sub">Vol: 19.5%</span>
                        </div>
                      </div>
                      <div className="panel-svg-box">
                        <svg viewBox="0 0 400 100" className="mock-mini-svg">
                          <path d="M 10 70 L 100 65 L 200 50 L 300 45 L 390 30" fill="none" stroke="#10B981" strokeWidth="2" />
                          <path d="M 10 70 L 100 60 L 200 42 L 300 35 L 390 20" fill="none" stroke="#6366F1" strokeWidth="2" strokeDasharray="4 2" />
                        </svg>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activePreviewTab === 'ml' && (
                <div className="preview-feature-box">
                  <div className="feature-box-left">
                    <span className="feature-kicker font-mono">PILLAR 5 • ML RESEARCH</span>
                    <h3>Walk-Forward Validation &amp; Economic Backtesting</h3>
                    <p>
                      StockSense publishes complete out-of-sample metrics across 458,428 unseen test sequences (2022–2026), with transaction-cost-adjusted backtest curves.
                    </p>
                    <ul className="feature-bullet-list">
                      <li><CheckCircle2 size={14} className="text-up" /> 51.75% Test Accuracy (+0.11 percentage points over 51.64% baseline)</li>
                      <li><CheckCircle2 size={14} className="text-up" /> 5 historical walk-forward regimes (GFC, Post-Crisis, COVID, Tech Run)</li>
                      <li><CheckCircle2 size={14} className="text-up" /> Long-Only vs Long-Short vs Buy &amp; Hold strategy backtesting</li>
                      <li><CheckCircle2 size={14} className="text-up" /> Zero lookahead bias: StandardScaler fitted on 2000–2018 train split</li>
                    </ul>
                    <button
                      type="button"
                      className="btn-primary-sm"
                      onClick={() => onNavigate('analysis', 'model-evaluation')}
                    >
                      Inspect Model Performance <ChevronRight size={14} />
                    </button>
                  </div>
                  <div className="feature-box-right">
                    <div className="mock-preview-panel">
                      <div className="panel-header font-mono">Model Card: StockLSTM_ExpC_Hidden128</div>
                      <div className="ml-stats-row font-mono">
                        <div className="ml-stat-box">
                          <span className="ml-k">Test Sequences</span>
                          <span className="ml-v">458,428</span>
                        </div>
                        <div className="ml-stat-box">
                          <span className="ml-k">Test Directional Acc</span>
                          <span className="ml-v text-up">51.75%</span>
                        </div>
                        <div className="ml-stat-box">
                          <span className="ml-k">Zero-Leakage Inputs</span>
                          <span className="ml-v">8 Features</span>
                        </div>
                      </div>
                      <div className="ml-disclaimer-box font-mono">
                        BCEWithLogitsLoss • Adam Optimizer • Strictly Non-Financial Advice
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 7. How StockSense AI Works (User Journey) */}
      <section className="landing-journey-section">
        <div className="section-container">
          <div className="section-head text-center">
            <span className="section-tag-emerald">Quantitative Workflow</span>
            <h2 className="section-heading">How It Works</h2>
            <p className="section-subtext">
              Follow a disciplined, 4-step research methodology from universe screening to model evaluation.
            </p>
          </div>

          <div className="journey-grid">
            <div className="journey-step">
              <div className="journey-step-num font-mono">01</div>
              <div className="journey-icon"><Compass size={20} /></div>
              <h4 className="journey-title">Filter &amp; Screen</h4>
              <p className="journey-desc">
                Identify equities from 472 S&amp;P 500 constituents using multi-factor momentum, volume bursts, and moving average spreads.
              </p>
            </div>

            <div className="journey-step">
              <div className="journey-step-num font-mono">02</div>
              <div className="journey-icon"><LineChart size={20} /></div>
              <h4 className="journey-title">Analyze History &amp; Trends</h4>
              <p className="journey-desc">
                Examine multi-year OHLCV candlesticks, SMA20/50 crossovers, daily high-low volatility, and 14-day RSI momentum.
              </p>
            </div>

            <div className="journey-step">
              <div className="journey-step-num font-mono">03</div>
              <div className="journey-icon"><SlidersHorizontal size={20} /></div>
              <h4 className="journey-title">Benchmark Competitors</h4>
              <p className="journey-desc">
                Compare direct industry peers on normalized percentage moves, rolling volatility, and historical drawdowns side-by-side.
              </p>
            </div>

            <div className="journey-step">
              <div className="journey-step-num font-mono">04</div>
              <div className="journey-icon"><Cpu size={20} /></div>
              <h4 className="journey-title">Evaluate ML Projections</h4>
              <p className="journey-desc">
                Review next-trading-session directional UP/DOWN predictions with transparent model probabilities and out-of-sample benchmarks.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 8. Final Call to Action */}
      <section className="landing-cta-banner">
        <div className="cta-banner-content">
          <div className="cta-brand-badge font-mono">
            <Sparkles size={14} />
            <span>StockSense</span>
          </div>
          <h2 className="cta-title">Explore the S&amp;P 500 with Clarity</h2>
          <p className="cta-subtitle">
            Follow market movements, compare companies, and examine historical trends in one workspace.
          </p>
          <div className="cta-btn-group">
            <button
              type="button"
              className="btn-cta-primary"
              onClick={() => handleLaunchTerminal('AAPL')}
            >
              <span>Get Started</span>
              <ArrowRight size={16} />
            </button>
            <button
              type="button"
              className="btn-cta-secondary"
              onClick={() => onNavigate('market')}
            >
              <BarChart3 size={16} />
              <span>Explore S&amp;P 500 Market</span>
            </button>
          </div>
        </div>
      </section>

      {/* 9. Institutional Footer */}
      <footer className="landing-footer">
        <div className="footer-container">
          <div className="footer-top-row">
            <div className="footer-brand-col">
              <div className="footer-brand">
                <TrendingUp size={18} className="text-up" />
                <span className="footer-brand-name">StockSense</span>
              </div>
              <p className="footer-tagline">
                S&amp;P 500 financial analytics workspace for exploring companies, comparing historical performance, and studying market trends.
              </p>
            </div>

            <div className="footer-nav-col">
              <span className="col-header font-mono">Platform Sections</span>
              <button type="button" onClick={() => onNavigate('landing')}>Home</button>
              <button type="button" onClick={() => onNavigate('market')}>Market Overview</button>
              <button type="button" onClick={() => onNavigate('explorer')}>Stock Explorer</button>
              <button type="button" onClick={() => onNavigate('analysis')}>Stock Analysis</button>
              <button type="button" onClick={() => onNavigate('compare')}>Stock Comparison</button>
            </div>

            <div className="footer-nav-col">
              <span className="col-header font-mono">Model Evaluation</span>
              <button type="button" onClick={() => onNavigate('analysis', 'model-evaluation')}>Model Performance</button>
              <button type="button" onClick={() => onNavigate('analysis', 'model-evaluation')}>Strategy Backtesting &amp; PnL</button>
              <button type="button" onClick={() => onNavigate('analysis', 'model-evaluation')}>Walk-Forward Validation</button>
              <button type="button" onClick={() => onNavigate('analysis', 'model-evaluation')}>Zero-Leakage Architecture</button>
            </div>

            <div className="footer-specs-col">
              <span className="col-header font-mono">System Specifications</span>
              <div className="spec-row font-mono">
                <span className="spec-k">Universe:</span>
                <span className="spec-v">472 S&amp;P 500 Equities</span>
              </div>
              <div className="spec-row font-mono">
                <span className="spec-k">Sessions:</span>
                <span className="spec-v">2,703,531 Daily Records</span>
              </div>
              <div className="spec-row font-mono">
                <span className="spec-k">Model:</span>
                <span className="spec-v">StockLSTM (2-Layer, 128 Hidden)</span>
              </div>
              <div className="spec-row font-mono">
                <span className="spec-k">Test Set:</span>
                <span className="spec-v">458,428 Sequences (2022–2026)</span>
              </div>
              <div className="spec-row font-mono">
                <span className="spec-k">Directional Acc:</span>
                <span className="spec-v text-up">51.75% (+0.11 pp Edge)</span>
              </div>
            </div>
          </div>

          <div className="footer-disclaimer-row">
            <p className="disclaimer-text">
              <strong>Disclaimer:</strong> StockSense is built for market exploration, historical data analysis, and educational research. Algorithmic directional probabilities are experimental estimates and do not constitute financial advice, investment recommendations, or guarantees of future returns.
            </p>
          </div>

          <div className="footer-bottom-row">
            <div className="footer-copy font-mono">
              &copy; {new Date().getFullYear()} StockSense • S&amp;P 500 Financial Analytics
            </div>
            <div className="footer-tech-stack">
              <span className="tech-badge font-mono">Python 3.11</span>
              <span className="tech-badge font-mono">PyTorch</span>
              <span className="tech-badge font-mono">FastAPI</span>
              <span className="tech-badge font-mono">React 19 + Vite</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
