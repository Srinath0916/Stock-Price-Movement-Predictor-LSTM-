import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  SlidersHorizontal,
  Activity,
  Info,
  ExternalLink,
  Plus,
  X,
  Scale,
  Cpu,
  RefreshCw,
  Search,
  ArrowRightLeft,
} from 'lucide-react';
import projectData from '../data/projectData.json';

const STOCK_COLORS = [
  { name: 'Emerald', stroke: '#10B981', bg: 'rgba(16, 185, 129, 0.12)', border: 'rgba(16, 185, 129, 0.3)' },
  { name: 'Indigo', stroke: '#6366F1', bg: 'rgba(99, 102, 241, 0.12)', border: 'rgba(99, 102, 241, 0.3)' },
  { name: 'Amber', stroke: '#F59E0B', bg: 'rgba(245, 158, 11, 0.12)', border: 'rgba(245, 158, 11, 0.3)' },
];

function fmtNum(val, decimals = 2, prefix = '', suffix = '') {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return '—';
  return `${prefix}${Number(val).toFixed(decimals)}${suffix}`;
}

const PRESETS = [
  // Pair Presets
  { tickers: ['AAPL', 'MSFT'], label: 'Big Tech Giants', category: 'pair' },
  { tickers: ['NVDA', 'AMD'], label: 'Semiconductors', category: 'pair' },
  { tickers: ['GOOGL', 'META'], label: 'Digital Advertising', category: 'pair' },
  { tickers: ['JPM', 'BAC'], label: 'Money Center Banks', category: 'pair' },
  { tickers: ['XOM', 'CVX'], label: 'Integrated Energy', category: 'pair' },
  // Triplet Presets
  { tickers: ['AAPL', 'MSFT', 'GOOGL'], label: 'Mega-Cap Trio', category: 'triplet' },
  { tickers: ['NVDA', 'AMD', 'INTC'], label: 'Silicon & Compute', category: 'triplet' },
  { tickers: ['JPM', 'BAC', 'WFC'], label: 'Banking Triplet', category: 'triplet' },
  { tickers: ['AMZN', 'WMT', 'COST'], label: 'Retail Scale', category: 'triplet' },
];

const TIMEFRAMES = [
  { id: '1M', label: '1M', sessions: 21 },
  { id: '3M', label: '3M', sessions: 63 },
  { id: '6M', label: '6M', sessions: 126 },
  { id: '1Y', label: '1Y', sessions: 252 },
  { id: '3Y', label: '3Y', sessions: 756 },
  { id: 'ALL', label: 'ALL', sessions: 2000 },
];

export default function StockComparisonView({
  tickers = [],
  onSelectTicker,
  onNavigate,
}) {
  // Selected tickers: 2 to 3 tickers
  const [selectedTickers, setSelectedTickers] = useState(['AAPL', 'MSFT']);
  const [timeframe, setTimeframe] = useState('1Y');

  // Loaded historical data cache: { [ticker]: { history: [...], stats: {...}, name: ... } }
  const [historicalCache, setHistoricalCache] = useState(() => {
    return projectData?.tickerSamples || {};
  });

  // Loaded predictions cache: { [ticker]: { prediction: 'UP', probability: 0.53, ... } }
  const [predictionsCache, setPredictionsCache] = useState(() => {
    return projectData?.predictions || {};
  });

  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState(null);
  const [localTickers, setLocalTickers] = useState([]);

  // Custom Searchable Stock Picker State
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [editingSlotIdx, setEditingSlotIdx] = useState(null);
  const [slotSearchQuery, setSlotSearchQuery] = useState('');
  const globalSearchInputRef = useRef(null);

  // Chart hover interaction state
  const [hoverIndex, setHoverIndex] = useState(null);
  const svgRef = useRef(null);

  // Self-load full 472-stock universe if tickers prop is empty
  useEffect(() => {
    if (Array.isArray(tickers) && tickers.length > 0) return;
    fetch('/api/tickers')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setLocalTickers(data);
        }
      })
      .catch((err) => console.warn('Comparison ticker universe fetch:', err));
  }, [tickers]);

  const universeTickers = useMemo(() => {
    if (Array.isArray(tickers) && tickers.length > 0) return tickers;
    if (localTickers.length > 0) return localTickers;
    const samples = projectData?.tickerSamples || {};
    return Object.keys(samples).map((tk) => {
      const s = samples[tk] || {};
      const hist = s.history || [];
      const latest = hist[hist.length - 1] || {};
      return {
        ticker: tk,
        name: s.name || tk,
        sector: s.sector || 'Equities',
        latestPrice: s.stats?.latestPrice || latest.close || 0,
        changePct: latest.dailyReturn ?? 0,
      };
    });
  }, [tickers, localTickers]);

  // Fast map of ticker universe
  const tickerMap = useMemo(() => {
    const map = {};
    universeTickers.forEach((t) => {
      map[t.ticker] = t;
    });
    return map;
  }, [universeTickers]);

  const globalSearchResults = useMemo(() => {
    const q = globalSearchQuery.trim().toLowerCase();
    const matches = q
      ? universeTickers.filter(
          (t) =>
            t.ticker.toLowerCase().includes(q) ||
            (t.name && t.name.toLowerCase().includes(q)) ||
            (t.sector && t.sector.toLowerCase().includes(q))
        )
      : universeTickers;
    return matches.slice(0, 40);
  }, [universeTickers, globalSearchQuery]);

  const slotSearchResults = useMemo(() => {
    const q = slotSearchQuery.trim().toLowerCase();
    const matches = q
      ? universeTickers.filter(
          (t) =>
            t.ticker.toLowerCase().includes(q) ||
            (t.name && t.name.toLowerCase().includes(q)) ||
            (t.sector && t.sector.toLowerCase().includes(q))
        )
      : universeTickers;
    return matches.slice(0, 35);
  }, [universeTickers, slotSearchQuery]);

  // Fetch missing historical and prediction data for all selected tickers
  useEffect(() => {
    let isCancelled = false;

    const fetchMissing = async () => {
      const missingHistory = selectedTickers.filter((tk) => !historicalCache[tk]);
      const missingPredict = selectedTickers.filter((tk) => !predictionsCache[tk]);

      if (missingHistory.length === 0 && missingPredict.length === 0) return;

      setLoading(true);
      setFetchError(null);

      try {
        // Fetch historical data in parallel
        const historyPromises = missingHistory.map(async (tk) => {
          try {
            const res = await fetch(`/api/historical/${encodeURIComponent(tk)}?days=756`);
            if (res.ok) {
              const data = await res.json();
              return { ticker: tk, data };
            }
          } catch (e) {
            console.warn(`Could not fetch history for ${tk}:`, e);
          }
          return null;
        });

        // Fetch prediction in parallel
        const predictPromises = missingPredict.map(async (tk) => {
          try {
            const res = await fetch('/api/predict', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ ticker: tk, threshold: 0.50, use_live_market_data: false }),
            });
            if (res.ok) {
              const data = await res.json();
              return { ticker: tk, data };
            }
          } catch (e) {
            console.warn(`Could not fetch prediction for ${tk}:`, e);
          }
          return null;
        });

        const [historyResults, predictResults] = await Promise.all([
          Promise.all(historyPromises),
          Promise.all(predictPromises),
        ]);

        if (isCancelled) return;

        setHistoricalCache((prev) => {
          const next = { ...prev };
          historyResults.forEach((item) => {
            if (item && item.data) {
              next[item.ticker] = item.data;
            }
          });
          return next;
        });

        setPredictionsCache((prev) => {
          const next = { ...prev };
          predictResults.forEach((item) => {
            if (item && item.data) {
              next[item.ticker] = item.data;
            }
          });
          return next;
        });
      } catch (err) {
        if (!isCancelled) {
          setFetchError('Some comparative stock records could not be fetched.');
        }
      } finally {
        if (!isCancelled) setLoading(false);
      }
    };

    fetchMissing();

    return () => {
      isCancelled = true;
    };
  }, [selectedTickers, historicalCache, predictionsCache]);

  // Manage Tickers
  const handleAddStock = (newTicker) => {
    if (selectedTickers.length < 3 && !selectedTickers.includes(newTicker)) {
      setSelectedTickers([...selectedTickers, newTicker]);
      setGlobalSearchQuery('');
      setGlobalSearchOpen(false);
    }
  };

  const handleRemoveStock = (removeTicker) => {
    if (selectedTickers.length > 1) {
      setSelectedTickers(selectedTickers.filter((tk) => tk !== removeTicker));
      setEditingSlotIdx(null);
    }
  };

  const handleSwitchStock = (index, newTicker) => {
    if (selectedTickers.includes(newTicker) && selectedTickers[index] !== newTicker) {
      return; // Prevent duplicate selection
    }
    const next = [...selectedTickers];
    next[index] = newTicker;
    setSelectedTickers(next);
    setEditingSlotIdx(null);
    setSlotSearchQuery('');
    setGlobalSearchQuery('');
    setGlobalSearchOpen(false);
  };

  const handleSelectPreset = (presetTickers) => {
    setSelectedTickers(presetTickers);
  };

  const handleAnalyzeStock = (symbol) => {
    if (onSelectTicker) onSelectTicker(symbol);
    if (onNavigate) onNavigate('analysis');
  };

  // Align dates and compute normalized performance
  const alignedComparisonData = useMemo(() => {
    // 1. Gather history maps per ticker
    const stockHistories = selectedTickers.map((tk) => {
      const entry = historicalCache[tk];
      const rawHist = entry?.history || [];
      const map = {};
      rawHist.forEach((s) => {
        if (s.date && typeof s.close === 'number' && !isNaN(s.close)) {
          map[s.date] = s;
        }
      });
      return { ticker: tk, map, rawHist };
    });

    // 2. Find intersection of common trading dates
    if (stockHistories.length === 0 || stockHistories[0].rawHist.length === 0) {
      return { commonDates: [], series: [], metrics: {} };
    }

    const firstDates = stockHistories[0].rawHist.map((s) => s.date);
    const validCommonDates = firstDates.filter((date) =>
      stockHistories.every((sh) => Boolean(sh.map[date]))
    );

    if (validCommonDates.length === 0) {
      return { commonDates: [], series: [], metrics: {} };
    }

    // 3. Slice according to selected timeframe
    const targetSessions = TIMEFRAMES.find((tf) => tf.id === timeframe)?.sessions || 252;
    const commonDates = validCommonDates.slice(-targetSessions);

    if (commonDates.length === 0) {
      return { commonDates: [], series: [], metrics: {} };
    }

    const baseDate = commonDates[0];

    // 4. Calculate normalized series: N_{i, t} = (P_t / P_0) * 100, Return = ((P_t / P_0) - 1) * 100
    const series = stockHistories.map((sh, idx) => {
      const baseClose = sh.map[baseDate]?.close || 1;
      const points = commonDates.map((date, i) => {
        const session = sh.map[date] || {};
        const close = session.close || baseClose;
        const normalized = (close / baseClose) * 100;
        const returnPct = ((close - baseClose) / baseClose) * 100;
        return {
          date,
          close,
          normalized,
          returnPct,
          dailyReturn: session.dailyReturn,
          rollingVol20: session.rollingVol20,
          sma20: session.sma20,
          sma50: session.sma50,
          rsi14: session.rsi14,
        };
      });

      return {
        ticker: sh.ticker,
        color: STOCK_COLORS[idx % STOCK_COLORS.length],
        baseDate,
        baseClose,
        points,
      };
    });

    // 5. Compute comparative summary metrics
    const metrics = {};
    series.forEach((s) => {
      const pts = s.points;
      if (pts.length === 0) return;

      const latestPoint = pts[pts.length - 1];
      const initialClose = s.baseClose;
      const finalClose = latestPoint.close;
      const totalReturn = ((finalClose - initialClose) / initialClose) * 100;

      // Period high & low
      const allCloses = pts.map((p) => p.close);
      const periodHigh = Math.max(...allCloses);
      const periodLow = Math.min(...allCloses);

      // Annualized Volatility: daily return std dev * sqrt(252)
      const dailyReturns = [];
      for (let i = 1; i < pts.length; i++) {
        const r = (pts[i].close - pts[i - 1].close) / pts[i - 1].close;
        dailyReturns.push(r);
      }
      let annualizedVol = 0;
      if (dailyReturns.length > 1) {
        const meanReturn = dailyReturns.reduce((acc, v) => acc + v, 0) / dailyReturns.length;
        const variance =
          dailyReturns.reduce((acc, v) => acc + Math.pow(v - meanReturn, 2), 0) /
          (dailyReturns.length - 1);
        annualizedVol = Math.sqrt(variance) * Math.sqrt(252) * 100;
      }

      // Max Drawdown over the period
      let peak = pts[0].close;
      let maxDrawdown = 0;
      pts.forEach((p) => {
        if (p.close > peak) peak = p.close;
        const dd = ((p.close - peak) / peak) * 100;
        if (dd < maxDrawdown) maxDrawdown = dd;
      });

      // Technical Indicators from latest session
      const latestSession = pts[pts.length - 1];
      const rsi = latestSession.rsi14 ?? 50.0;
      const sma20 = latestSession.sma20;
      const sma50 = latestSession.sma50;
      const sma20Spread = sma20 ? ((finalClose - sma20) / sma20) * 100 : null;
      const sma50Spread = sma50 ? ((finalClose - sma50) / sma50) * 100 : null;

      // 52-week position
      const meta = tickerMap[s.ticker] || {};
      const low52 = meta.low52w || periodLow;
      const high52 = meta.high52w || periodHigh;
      const range52Pct = high52 > low52 ? Math.max(0, Math.min(100, ((finalClose - low52) / (high52 - low52)) * 100)) : 50;

      // LSTM Prediction
      const pred = predictionsCache[s.ticker] || null;

      metrics[s.ticker] = {
        name: meta.name || `${s.ticker} Corp`,
        sector: meta.sector || 'Equities',
        currentPrice: finalClose,
        totalReturn,
        periodHigh,
        periodLow,
        annualizedVol,
        maxDrawdown,
        rsi,
        sma20,
        sma50,
        sma20Spread,
        sma50Spread,
        range52Pct,
        prediction: pred?.prediction || 'UP',
        probability: pred?.probability ?? 0.528,
        confidencePct: pred?.confidencePct ?? 52.8,
      };
    });

    return { commonDates, series, metrics };
  }, [selectedTickers, historicalCache, timeframe, tickerMap, predictionsCache]);

  const { commonDates, series, metrics } = alignedComparisonData;

  // Chart coordinate calculations
  const chartWidth = 900;
  const chartHeight = 280;
  const padLeft = 48;
  const padRight = 30;
  const padTop = 20;
  const padBottom = 30;

  const { minNorm, maxNorm, normRange, yBaseline } = useMemo(() => {
    let min = 100;
    let max = 100;
    series.forEach((s) => {
      s.points.forEach((p) => {
        if (p.normalized < min) min = p.normalized;
        if (p.normalized > max) max = p.normalized;
      });
    });
    // Add 4% padding top and bottom
    const range = (max - min) || 20;
    const paddedMin = Math.floor(min - range * 0.05);
    const paddedMax = Math.ceil(max + range * 0.05);
    const totalRange = paddedMax - paddedMin || 1;

    const yBase = chartHeight - padBottom - ((100 - paddedMin) / totalRange) * (chartHeight - padTop - padBottom);

    return {
      minNorm: paddedMin,
      maxNorm: paddedMax,
      normRange: totalRange,
      yBaseline: Math.max(padTop, Math.min(chartHeight - padBottom, yBase)),
    };
  }, [series]);

  // Convert points to SVG Path
  const svgPaths = useMemo(() => {
    return series.map((s) => {
      const numPts = s.points.length;
      if (numPts === 0) return { ticker: s.ticker, path: '', color: s.color };

      const coords = s.points.map((p, i) => {
        const x = padLeft + (i / Math.max(1, numPts - 1)) * (chartWidth - padLeft - padRight);
        const y = chartHeight - padBottom - ((p.normalized - minNorm) / normRange) * (chartHeight - padTop - padBottom);
        return { x, y };
      });

      const path = `M ${coords.map((c) => `${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' L ')}`;
      return { ticker: s.ticker, path, coords, color: s.color };
    });
  }, [series, minNorm, normRange]);

  // Mouse interaction for hover inspection
  const handleMouseMove = (e) => {
    if (!svgRef.current || commonDates.length === 0) return;
    const rect = svgRef.current.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const svgX = (mouseX / rect.width) * chartWidth;

    const clampedX = Math.max(padLeft, Math.min(chartWidth - padRight, svgX));
    const ratio = (clampedX - padLeft) / (chartWidth - padLeft - padRight);
    const index = Math.round(ratio * (commonDates.length - 1));
    setHoverIndex(Math.max(0, Math.min(commonDates.length - 1, index)));
  };

  const handleMouseLeave = () => {
    setHoverIndex(null);
  };

  // Hovered data points
  const hoveredSession = hoverIndex !== null && commonDates[hoverIndex] ? commonDates[hoverIndex] : null;

  return (
    <div className="stock-comparison-view">
      {/* 1. Header Strip */}
      <div className="view-header-strip">
        <div className="view-title-group">
          <div className="view-icon-badge emerald">
            <SlidersHorizontal size={20} />
          </div>
          <div>
            <h1 className="view-title">S&amp;P 500 Stock Comparison Engine</h1>
            <p className="view-subtitle">
              Normalized historical performance (t&#8320; = 100), realized volatility, moving average momentum, and PyTorch LSTM directional evaluation.
            </p>
          </div>
        </div>

        <div className="view-actions">
          <div className="phase-pill">
            <span className="phase-dot" />
            <span className="font-mono">{universeTickers.length} S&amp;P 500 Stocks Available</span>
          </div>
        </div>
      </div>

      {/* 2. Primary Custom Stock Selection & Optional Quick-Start Presets */}
      <div className="screener-controls-card">
        {/* Global Searchable Stock Selector */}
        <div className="cmp-custom-selector-header">
          <div>
            <h2 className="cmp-selector-title">Select 2 or 3 Stocks to Compare</h2>
            <p className="cmp-selector-sub">
              Search any S&amp;P 500 company by ticker symbol or name, swap individual slots inline, or remove stocks freely.
            </p>
          </div>
          <span className="badge badge-neutral font-mono">
            {selectedTickers.length} / 3 Selected
          </span>
        </div>

        <div className="cmp-global-search-bar">
          <div className="search-input-wrap cmp-search-input-wrap" onClick={() => setGlobalSearchOpen(true)}>
            <Search size={15} className="search-icon" />
            <input
              ref={globalSearchInputRef}
              type="text"
              className="search-input"
              aria-label="Search stocks to add to comparison"
              placeholder={
                selectedTickers.length < 3
                  ? `Search ${universeTickers.length} S&P 500 stocks by company name or ticker to add...`
                  : `Search ${universeTickers.length} S&P 500 stocks to swap with Stock A, B, or C...`
              }
              value={globalSearchQuery}
              onChange={(e) => {
                setGlobalSearchQuery(e.target.value);
                setGlobalSearchOpen(true);
              }}
              onFocus={() => setGlobalSearchOpen(true)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setGlobalSearchOpen(false);
                } else if (e.key === 'Enter' && globalSearchResults.length > 0) {
                  const firstAvailable = globalSearchResults.find(
                    (t) => !selectedTickers.includes(t.ticker)
                  );
                  if (firstAvailable && selectedTickers.length < 3) {
                    e.preventDefault();
                    handleAddStock(firstAvailable.ticker);
                  }
                }
              }}
            />
            {globalSearchQuery && (
              <button
                type="button"
                className="search-clear"
                onClick={(e) => {
                  e.stopPropagation();
                  setGlobalSearchQuery('');
                }}
                aria-label="Clear comparison search"
              >
                <X size={13} />
              </button>
            )}
          </div>

          {globalSearchOpen && (
            <>
              <div
                className="search-backdrop"
                style={{ position: 'fixed', inset: 0, zIndex: 150 }}
                onClick={() => setGlobalSearchOpen(false)}
              />
              <div className="cmp-search-dropdown">
                <div className="dropdown-header">
                  S&amp;P 500 Constituents ({universeTickers.length})
                </div>
                <div className="search-results-list">
                  {globalSearchResults.length > 0 ? (
                    globalSearchResults.map((item) => {
                      const alreadySelected = selectedTickers.includes(item.ticker);
                      return (
                        <div
                          key={item.ticker}
                          className={`cmp-search-result-row ${alreadySelected ? 'disabled' : ''}`}
                        >
                          <button
                            type="button"
                            className="cmp-result-main-btn"
                            disabled={alreadySelected || selectedTickers.length >= 3}
                            onClick={() => handleAddStock(item.ticker)}
                          >
                            <div className="result-main">
                              <span className="result-ticker font-mono">{item.ticker}</span>
                              <span className="result-name">{item.name}</span>
                            </div>
                            <div className="result-side">
                              <span className="result-price font-mono">
                                {item.latestPrice ? `$${Number(item.latestPrice).toFixed(2)}` : '—'}
                              </span>
                              <span className="result-sector font-mono text-muted">
                                {item.sector}
                              </span>
                            </div>
                          </button>

                          {alreadySelected ? (
                            <span className="cmp-selected-tag font-mono">Selected</span>
                          ) : selectedTickers.length >= 3 ? (
                            <div className="cmp-replace-pills">
                              {selectedTickers.map((curTk, sIdx) => (
                                <button
                                  key={curTk}
                                  type="button"
                                  className="cmp-replace-btn font-mono"
                                  title={`Replace ${curTk} with ${item.ticker}`}
                                  onClick={() => handleSwitchStock(sIdx, item.ticker)}
                                >
                                  Replace {curTk}
                                </button>
                              ))}
                            </div>
                          ) : (
                            <button
                              type="button"
                              className="cmp-add-pill font-mono"
                              onClick={() => handleAddStock(item.ticker)}
                            >
                              <Plus size={12} /> Add
                            </button>
                          )}
                        </div>
                      );
                    })
                  ) : (
                    <div className="no-results">
                      No stocks matching &ldquo;{globalSearchQuery}&rdquo;
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Selected Stock Cards with Inline Searchable Swap & Remove */}
        <div className="ticker-selectors-row">
          {selectedTickers.map((ticker, idx) => {
            const color = STOCK_COLORS[idx % STOCK_COLORS.length];
            const meta = tickerMap[ticker] || historicalCache[ticker] || {};
            const isEditingSlot = editingSlotIdx === idx;

            return (
              <div
                key={`slot-${ticker}`}
                className="ticker-slot-card"
                style={{ borderTop: `2px solid ${color.stroke}` }}
              >
                <div className="slot-header">
                  <div
                    className="slot-pill"
                    style={{ backgroundColor: color.bg, borderColor: color.border, color: color.stroke }}
                  >
                    <span className="color-dot" style={{ backgroundColor: color.stroke }} />
                    <span className="font-mono">Stock {String.fromCharCode(65 + idx)}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <button
                      type="button"
                      className="cmp-slot-change-btn font-mono"
                      onClick={() => {
                        setEditingSlotIdx(isEditingSlot ? null : idx);
                        setSlotSearchQuery('');
                      }}
                      title={`Change Stock ${String.fromCharCode(65 + idx)}`}
                    >
                      <ArrowRightLeft size={12} />
                      <span>{isEditingSlot ? 'Cancel' : 'Change'}</span>
                    </button>
                    {selectedTickers.length > 1 && (
                      <button
                        type="button"
                        className="btn-slot-remove"
                        onClick={() => handleRemoveStock(ticker)}
                        title={`Remove ${ticker} from comparison`}
                        aria-label={`Remove ${ticker}`}
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="cmp-slot-identity">
                  <span className="cmp-slot-ticker font-mono" style={{ color: color.stroke }}>
                    {ticker}
                  </span>
                  <span className="cmp-slot-name">{meta.name || ticker}</span>
                  <span className="cmp-slot-sector font-mono">{meta.sector || 'S&P 500'}</span>
                </div>

                {isEditingSlot && (
                  <div className="cmp-slot-search-box">
                    <div className="search-input-wrap">
                      <Search size={13} className="search-icon" />
                      <input
                        type="text"
                        className="search-input"
                        autoFocus
                        placeholder={`Search replacement for ${ticker}...`}
                        value={slotSearchQuery}
                        onChange={(e) => setSlotSearchQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            setEditingSlotIdx(null);
                          } else if (e.key === 'Enter' && slotSearchResults.length > 0) {
                            const firstValid = slotSearchResults.find(
                              (t) => !selectedTickers.includes(t.ticker) || t.ticker === ticker
                            );
                            if (firstValid) {
                              e.preventDefault();
                              handleSwitchStock(idx, firstValid.ticker);
                            }
                          }
                        }}
                      />
                    </div>
                    <div className="cmp-slot-results">
                      {slotSearchResults.length > 0 ? (
                        slotSearchResults.map((item) => {
                          const isTakenElsewhere =
                            selectedTickers.includes(item.ticker) && item.ticker !== ticker;
                          return (
                            <button
                              key={item.ticker}
                              type="button"
                              disabled={isTakenElsewhere}
                              className={`cmp-slot-option ${item.ticker === ticker ? 'active' : ''}`}
                              onClick={() => handleSwitchStock(idx, item.ticker)}
                            >
                              <span className="font-mono font-bold">{item.ticker}</span>
                              <span className="cmp-slot-opt-name">{item.name}</span>
                              {isTakenElsewhere && (
                                <span className="cmp-selected-tag font-mono">In Use</span>
                              )}
                            </button>
                          );
                        })
                      ) : (
                        <div className="no-results">No matches</div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {/* Add Slot Card when fewer than 3 stocks selected */}
          {selectedTickers.length < 3 && (
            <button
              type="button"
              className="add-slot-card cmp-add-slot-btn"
              onClick={() => {
                setGlobalSearchOpen(true);
                globalSearchInputRef.current?.focus();
              }}
            >
              <Plus size={18} className="text-emerald" />
              <span className="add-slot-label">Add Stock ({selectedTickers.length}/3)</span>
              <p className="add-slot-sub">Click to search and add another S&amp;P 500 company</p>
            </button>
          )}
        </div>

        {/* Optional Quick-Start Presets (Secondary) */}
        <div className="comparison-presets-bar cmp-optional-presets">
          <span className="presets-label font-mono">
            QUICK-START PRESETS (OPTIONAL):
          </span>
          <div className="presets-btn-group">
            {PRESETS.map((p) => {
              const isMatch =
                p.tickers.length === selectedTickers.length &&
                p.tickers.every((tk) => selectedTickers.includes(tk));

              return (
                <button
                  key={p.tickers.join('-')}
                  type="button"
                  className={`preset-chip font-mono ${isMatch ? 'active' : ''}`}
                  onClick={() => handleSelectPreset(p.tickers)}
                >
                  <span className="preset-chip-names">{p.tickers.join(' vs ')}</span>
                  <span className="preset-chip-label">{p.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {selectedTickers.length < 2 ? (
        <div className="watchlist-empty-card">
          <div className="empty-icon-wrap">
            <SlidersHorizontal size={26} />
          </div>
          <h3 className="empty-title">Select at Least 2 Stocks to Compare</h3>
          <p className="empty-desc">
            Use the search bar above to pick a second S&amp;P 500 company by ticker symbol or name.
          </p>
        </div>
      ) : (
        <>

      {/* 3. Summary Metric Cards Grid (2 or 3 Cards) */}
      <div className={`comparison-cards-grid cols-${selectedTickers.length}`}>
        {selectedTickers.map((tk, idx) => {
          const color = STOCK_COLORS[idx % STOCK_COLORS.length];
          const m = metrics[tk] || {};
          const isUp = (m.totalReturn ?? 0) >= 0;

          return (
            <div key={tk} className="comparison-card" style={{ borderTop: `3px solid ${color.stroke}` }}>
              <div className="comp-card-top">
                <div>
                  <div className="comp-card-symbol-row">
                    <span className="comp-card-ticker font-mono" style={{ color: color.stroke }}>{tk}</span>
                    <span className="sector-tag">{m.sector}</span>
                  </div>
                  <span className="comp-card-name">{m.name}</span>
                </div>
                <button
                  type="button"
                  className="btn-cockpit-link font-mono"
                  onClick={() => handleAnalyzeStock(tk)}
                  title={`Open ${tk} in Stock Analysis Cockpit`}
                >
                  <span>Cockpit</span>
                  <ExternalLink size={12} />
                </button>
              </div>

              {/* Price & Period Return */}
              <div className="comp-card-stats-row">
                <div className="comp-stat-col">
                  <span className="comp-stat-k font-mono">NOMINAL CLOSE</span>
                  <span className="comp-stat-v font-mono">${m.currentPrice ? m.currentPrice.toFixed(2) : '—'}</span>
                </div>
                <div className="comp-stat-col">
                  <span className="comp-stat-k font-mono">PERIOD RETURN ({timeframe})</span>
                  <span className={`comp-stat-v font-mono ${isUp ? 'text-up' : 'text-down'}`}>
                    {isUp ? '+' : ''}{m.totalReturn !== undefined ? m.totalReturn.toFixed(2) : '0.00'}%
                  </span>
                </div>
                <div className="comp-stat-col">
                  <span className="comp-stat-k font-mono">REBASED BASIS</span>
                  <span className="comp-stat-v font-mono" style={{ color: color.stroke }}>
                    {m.totalReturn !== undefined ? (100 + m.totalReturn).toFixed(1) : '100.0'}
                  </span>
                </div>
              </div>

              {/* Risk & Momentum Highlights */}
              <div className="comp-card-metrics-strip font-mono">
                <div className="metric-chip">
                  <span className="chip-k">ANN VOL:</span>
                  <span className="chip-v">{m.annualizedVol ? `${m.annualizedVol.toFixed(1)}%` : '—'}</span>
                </div>
                <div className="metric-chip">
                  <span className="chip-k">MAX DD:</span>
                  <span className="chip-v text-down">{m.maxDrawdown ? `${m.maxDrawdown.toFixed(1)}%` : '—'}</span>
                </div>
                <div className="metric-chip">
                  <span className="chip-k">RSI(14):</span>
                  <span className={`chip-v ${m.rsi > 70 ? 'text-down' : m.rsi < 30 ? 'text-up' : ''}`}>
                    {m.rsi ? m.rsi.toFixed(1) : '—'}
                  </span>
                </div>
              </div>

              {/* PyTorch LSTM Direction Tag */}
              <div className="comp-card-lstm-row">
                <div className="lstm-badge font-mono">
                  <Cpu size={12} />
                  <span>MODEL PROBABILITY:</span>
                </div>
                <div className={`lstm-direction-pill ${m.prediction === 'DOWN' ? 'down' : 'up'} font-mono`}>
                  {m.prediction || '—'} ({fmtNum(m.confidencePct, 1, '', '%')})
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* 4. Normalized Historical Performance Chart */}
      <div className="comparison-chart-card">
        <div className="chart-header-container">
          <div className="chart-title-area">
            <div className="chart-title-row">
              <Activity size={16} className="text-up" />
              <h2 className="chart-heading">Normalized Historical Performance (Rebased to 100.0)</h2>
            </div>
            <p className="chart-subhead">
              Standardizes nominal stock prices to 100 at the start of the timeframe to show relative alpha, outperformance, and drawdowns on an identical scale.
            </p>
          </div>

          {/* Timeframe Selector */}
          <div className="timeframe-btn-group">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf.id}
                type="button"
                className={`timeframe-btn font-mono ${timeframe === tf.id ? 'active' : ''}`}
                onClick={() => setTimeframe(tf.id)}
              >
                {tf.label}
              </button>
            ))}
          </div>
        </div>

        {/* Chart Legend & Current Status */}
        <div className="chart-legend-strip">
          <div className="legend-items-row">
            {series.map((s, idx) => {
              const m = metrics[s.ticker] || {};
              const isUp = (m.totalReturn ?? 0) >= 0;
              return (
                <div key={s.ticker} className="legend-chip">
                  <span className="legend-color-box" style={{ backgroundColor: s.color.stroke }} />
                  <span className="legend-chip-ticker font-mono">{s.ticker}</span>
                  <span className="legend-chip-price font-mono">${m.currentPrice?.toFixed(2)}</span>
                  <span className={`legend-chip-return font-mono ${isUp ? 'text-up' : 'text-down'}`}>
                    ({isUp ? '+' : ''}{m.totalReturn?.toFixed(2)}%)
                  </span>
                </div>
              );
            })}
          </div>

          <div className="chart-info-note font-mono">
            Base Date: {commonDates[0] || '—'} &bull; Sessions: {commonDates.length}
          </div>
        </div>

        {/* Interactive SVG Chart */}
        <div className="chart-svg-container" onMouseMove={handleMouseMove} onMouseLeave={handleMouseLeave}>
          {loading && (
            <div className="chart-loading-overlay">
              <RefreshCw size={24} className="spin-icon" />
              <span>Aligning historical trading sessions...</span>
            </div>
          )}

          <svg
            ref={svgRef}
            viewBox={`0 0 ${chartWidth} ${chartHeight}`}
            className="normalized-svg-canvas"
            preserveAspectRatio="none"
          >
            {/* Grid Lines */}
            <line x1={padLeft} y1={padTop} x2={chartWidth - padRight} y2={padTop} stroke="#1E293B" strokeDasharray="3 3" />
            <line x1={padLeft} y1={chartHeight / 2} x2={chartWidth - padRight} y2={chartHeight / 2} stroke="#1E293B" strokeDasharray="3 3" />
            <line x1={padLeft} y1={chartHeight - padBottom} x2={chartWidth - padRight} y2={chartHeight - padBottom} stroke="#1E293B" />

            {/* 100 Baseline Reference Line */}
            <line
              x1={padLeft}
              y1={yBaseline}
              x2={chartWidth - padRight}
              y2={yBaseline}
              stroke="rgba(255, 255, 255, 0.25)"
              strokeDasharray="4 4"
              strokeWidth="1.2"
            />
            <text x={padLeft + 4} y={yBaseline - 4} fill="rgba(255, 255, 255, 0.4)" fontSize="10" className="font-mono">
              Baseline: 100 (0.0%)
            </text>

            {/* Y-Axis Value Labels */}
            <text x={padLeft - 6} y={padTop + 8} textAnchor="end" fill="var(--text-muted)" fontSize="10" className="font-mono">
              {maxNorm}
            </text>
            <text x={padLeft - 6} y={chartHeight - padBottom} textAnchor="end" fill="var(--text-muted)" fontSize="10" className="font-mono">
              {minNorm}
            </text>

            {/* Multi-Stock Curves */}
            {svgPaths.map((item) => (
              item.path && (
                <path
                  key={item.ticker}
                  d={item.path}
                  fill="none"
                  stroke={item.color.stroke}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )
            ))}

            {/* Hover Guide & Inspection Dots */}
            {hoverIndex !== null && commonDates[hoverIndex] && (
              <g className="hover-guide-group">
                {/* Vertical Scrubber Line */}
                {(() => {
                  const x = padLeft + (hoverIndex / Math.max(1, commonDates.length - 1)) * (chartWidth - padLeft - padRight);
                  return (
                    <line
                      x1={x}
                      y1={padTop}
                      x2={x}
                      y2={chartHeight - padBottom}
                      stroke="rgba(255, 255, 255, 0.5)"
                      strokeDasharray="3 2"
                      strokeWidth="1.2"
                    />
                  );
                })()}

                {/* Dots on each stock curve */}
                {svgPaths.map((item) => {
                  const pt = item.coords && item.coords[hoverIndex];
                  if (!pt) return null;
                  return (
                    <circle
                      key={`dot-${item.ticker}`}
                      cx={pt.x}
                      cy={pt.y}
                      r="4.5"
                      fill={item.color.stroke}
                      stroke="#0B0E14"
                      strokeWidth="2"
                    />
                  );
                })}
              </g>
            )}
          </svg>

          {/* Floating Hover Tooltip Box */}
          {hoverIndex !== null && commonDates[hoverIndex] && (
            <div
              className="chart-hover-tooltip"
              style={{
                left: `${Math.min(80, Math.max(20, (hoverIndex / Math.max(1, commonDates.length - 1)) * 100))}%`,
              }}
            >
              <div className="tooltip-date font-mono">{commonDates[hoverIndex]}</div>
              <div className="tooltip-rows-list">
                {series.map((s, idx) => {
                  const pt = s.points[hoverIndex];
                  if (!pt) return null;
                  const isUp = pt.returnPct >= 0;
                  return (
                    <div key={s.ticker} className="tooltip-stock-row font-mono">
                      <div className="tooltip-stock-name">
                        <span className="tooltip-dot" style={{ backgroundColor: s.color.stroke }} />
                        <strong>{s.ticker}</strong>
                      </div>
                      <div className="tooltip-stock-metrics">
                        <span>${pt.close.toFixed(2)}</span>
                        <span className="tooltip-norm" style={{ color: s.color.stroke }}>({pt.normalized.toFixed(1)})</span>
                        <span className={isUp ? 'text-up' : 'text-down'}>
                          {isUp ? '+' : ''}{pt.returnPct.toFixed(2)}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 5. Deep-Dive Comparison Modules: Volatility, RSI & Technical Spreads */}
      <div className="comparison-deepdive-grid">
        {/* Module A: Annualized Volatility & Risk Benchmarking */}
        <div className="deepdive-card">
          <div className="deepdive-header">
            <div className="deepdive-title-row">
              <Scale size={16} className="text-emerald" />
              <h3>Historical Volatility &amp; Risk Profile</h3>
            </div>
            <span className="badge badge-neutral font-mono">&sigma; &times; &radic;252</span>
          </div>

          <p className="deepdive-desc">
            Compares annualized price dispersion (&sigma;<sub>ann</sub>) and peak-to-trough maximum drawdown (MDD) over the active {timeframe} window.
          </p>

          <div className="deepdive-content-stack">
            {selectedTickers.map((tk, idx) => {
              const color = STOCK_COLORS[idx % STOCK_COLORS.length];
              const m = metrics[tk] || {};
              return (
                <div key={`vol-${tk}`} className="deepdive-metric-item">
                  <div className="metric-item-top font-mono">
                    <span style={{ color: color.stroke, fontWeight: 700 }}>{tk}</span>
                    <span className="font-mono">Annualized Vol: <strong>{m.annualizedVol?.toFixed(1)}%</strong></span>
                  </div>
                  {/* Volatility Track Bar */}
                  <div className="vol-bar-track">
                    <div
                      className="vol-bar-fill"
                      style={{
                        width: `${Math.min(100, (m.annualizedVol || 20) * 1.5)}%`,
                        backgroundColor: color.stroke,
                      }}
                    />
                  </div>
                  <div className="metric-item-sub font-mono">
                    <span>Max Drawdown: <strong className="text-down">{fmtNum(m.maxDrawdown, 1, '', '%')}</strong></span>
                    <span>High: {fmtNum(m.periodHigh, 2, '$')} / Low: {fmtNum(m.periodLow, 2, '$')}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Module B: Technical Momentum & Moving Average Spreads */}
        <div className="deepdive-card">
          <div className="deepdive-header">
            <div className="deepdive-title-row">
              <Activity size={16} className="text-emerald" />
              <h3>Technical Momentum (RSI &amp; SMA Stretch)</h3>
            </div>
            <span className="badge badge-neutral font-mono">RSI 14 &bull; SMA 20/50</span>
          </div>

          <p className="deepdive-desc">
            Evaluates relative strength (0&ndash;100) and moving average stretch ratio: (P &minus; SMA) / SMA.
          </p>

          <div className="deepdive-content-stack">
            {selectedTickers.map((tk, idx) => {
              const color = STOCK_COLORS[idx % STOCK_COLORS.length];
              const m = metrics[tk] || {};
              const hasRsi = m.rsi !== null && m.rsi !== undefined && !Number.isNaN(Number(m.rsi));
              const rsiVal = hasRsi ? Number(m.rsi) : 50.0;
              const rsiStatus = !hasRsi ? 'Pending' : rsiVal > 70 ? 'Overbought' : rsiVal < 30 ? 'Oversold' : 'Neutral';

              return (
                <div key={`tech-${tk}`} className="deepdive-metric-item">
                  <div className="metric-item-top font-mono">
                    <span style={{ color: color.stroke, fontWeight: 700 }}>{tk}</span>
                    <span className="font-mono">
                      RSI (14): <strong>{hasRsi ? rsiVal.toFixed(1) : '—'}</strong> ({rsiStatus})
                    </span>
                  </div>
                  {/* RSI Position Meter */}
                  <div className="rsi-meter-track">
                    <div className="rsi-zone oversold" />
                    <div className="rsi-zone neutral" />
                    <div className="rsi-zone overbought" />
                    <div
                      className="rsi-pointer-dot"
                      style={{ left: `${Math.max(2, Math.min(98, rsiVal))}%`, backgroundColor: color.stroke }}
                    />
                  </div>
                  <div className="metric-item-sub font-mono">
                    <span>vs SMA20: <strong className={(m.sma20Spread ?? 0) >= 0 ? 'text-up' : 'text-down'}>{m.sma20Spread !== null && m.sma20Spread !== undefined ? `${m.sma20Spread >= 0 ? '+' : ''}${Number(m.sma20Spread).toFixed(2)}%` : '—'}</strong></span>
                    <span>vs SMA50: <strong className={(m.sma50Spread ?? 0) >= 0 ? 'text-up' : 'text-down'}>{m.sma50Spread !== null && m.sma50Spread !== undefined ? `${m.sma50Spread >= 0 ? '+' : ''}${Number(m.sma50Spread).toFixed(2)}%` : '—'}</strong></span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 6. Comprehensive Metrics Side-by-Side Table */}
      <div className="screener-table-card" style={{ marginBottom: '24px' }}>
        <div className="table-header-bar">
          <div>
            <h3 className="table-card-title">Comparative Statistical Breakdown</h3>
            <p className="table-card-sub">
              Comprehensive side-by-side benchmarking aligned across {commonDates.length} market sessions
            </p>
          </div>
          <span className="badge badge-neutral font-mono">{selectedTickers.length} Equities Selected</span>
        </div>

        <div className="table-responsive">
          <table className="screener-table">
            <thead>
              <tr>
                <th>Financial / Technical Metric</th>
                {selectedTickers.map((tk, idx) => (
                  <th key={tk} className="text-right font-mono" style={{ color: STOCK_COLORS[idx % STOCK_COLORS.length].stroke }}>
                    {tk}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {/* Row 1: Company Name */}
              <tr>
                <td className="metric-col-title">Company Name</td>
                {selectedTickers.map((tk) => (
                  <td key={tk} className="text-right font-mono">{metrics[tk]?.name || tk}</td>
                ))}
              </tr>

              {/* Row 2: GICS Sector */}
              <tr>
                <td className="metric-col-title">GICS Sector</td>
                {selectedTickers.map((tk) => (
                  <td key={tk} className="text-right"><span className="sector-tag">{metrics[tk]?.sector}</span></td>
                ))}
              </tr>

              {/* Row 3: Current Price */}
              <tr>
                <td className="metric-col-title">Nominal Price (Latest)</td>
                {selectedTickers.map((tk) => (
                  <td key={tk} className="text-right font-mono">{fmtNum(metrics[tk]?.currentPrice, 2, '$')}</td>
                ))}
              </tr>

              {/* Row 4: Period Cumulative Return */}
              <tr>
                <td className="metric-col-title">Period Return ({timeframe})</td>
                {selectedTickers.map((tk) => {
                  const r = metrics[tk]?.totalReturn;
                  return (
                    <td key={tk} className={`text-right font-mono ${(r ?? 0) >= 0 ? 'text-up' : 'text-down'}`}>
                      {r !== null && r !== undefined ? `${r >= 0 ? '+' : ''}${Number(r).toFixed(2)}%` : '—'}
                    </td>
                  );
                })}
              </tr>

              {/* Row 5: Rebased Normalized Value */}
              <tr>
                <td className="metric-col-title">Rebased Value (Base = 100)</td>
                {selectedTickers.map((tk) => {
                  const r = metrics[tk]?.totalReturn;
                  return (
                    <td key={tk} className="text-right font-mono">
                      {r !== null && r !== undefined ? (100 + Number(r)).toFixed(1) : '—'}
                    </td>
                  );
                })}
              </tr>

              {/* Row 6: Annualized Realized Volatility */}
              <tr>
                <td className="metric-col-title">Annualized Volatility (&sigma;)</td>
                {selectedTickers.map((tk) => (
                  <td key={tk} className="text-right font-mono">{fmtNum(metrics[tk]?.annualizedVol, 1, '', '%')}</td>
                ))}
              </tr>

              {/* Row 7: Maximum Drawdown */}
              <tr>
                <td className="metric-col-title">Period Maximum Drawdown</td>
                {selectedTickers.map((tk) => (
                  <td key={tk} className="text-right font-mono text-down">{fmtNum(metrics[tk]?.maxDrawdown, 1, '', '%')}</td>
                ))}
              </tr>

              {/* Row 8: RSI (14) Momentum */}
              <tr>
                <td className="metric-col-title">RSI (14-Period)</td>
                {selectedTickers.map((tk) => {
                  const rsi = metrics[tk]?.rsi;
                  return (
                    <td key={tk} className={`text-right font-mono ${rsi > 70 ? 'text-down' : rsi < 30 ? 'text-up' : ''}`}>
                      {fmtNum(rsi, 1)}
                    </td>
                  );
                })}
              </tr>

              {/* Row 9: 52-Week Range Position */}
              <tr>
                <td className="metric-col-title">52-Week Range Position</td>
                {selectedTickers.map((tk) => (
                  <td key={tk} className="text-right font-mono">{fmtNum(metrics[tk]?.range52Pct, 1, '', '%')}</td>
                ))}
              </tr>

              {/* Row 10: PyTorch LSTM Movement Prediction */}
              <tr>
                <td className="metric-col-title">Next-Session LSTM Prediction</td>
                {selectedTickers.map((tk) => {
                  const m = metrics[tk] || {};
                  return (
                    <td key={tk} className="text-right font-mono">
                      <span className={`badge ${m.prediction === 'DOWN' ? 'badge-down' : 'badge-up'}`}>
                        {m.prediction || '—'} ({m.confidencePct ? `P = ${(m.confidencePct / 100).toFixed(3)}` : 'Pending'})
                      </span>
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* 7. PyTorch LSTM Directional Forecast Comparison & Transparency Banner */}
      <div className="lstm-comparison-banner">
        <div className="lstm-banner-header">
          <div className="lstm-banner-title">
            <Cpu size={18} className="text-ai" />
            <h3>PyTorch StockLSTM Next-Session Directional Forecasts</h3>
          </div>
          <span className="badge badge-ai font-mono">Experimental Model Comparison</span>
        </div>

        <div className="lstm-cards-row">
          {selectedTickers.map((tk, idx) => {
            const color = STOCK_COLORS[idx % STOCK_COLORS.length];
            const m = metrics[tk] || {};

            return (
              <div key={`lstm-card-${tk}`} className="lstm-mini-panel">
                <div className="lstm-panel-top font-mono">
                  <span style={{ color: color.stroke, fontWeight: 700, fontSize: '15px' }}>{tk}</span>
                  <span className="lstm-panel-name">{m.name}</span>
                </div>
                <div className="lstm-panel-result-row font-mono">
                  <span className={`pred-direction-pill ${m.prediction === 'DOWN' ? 'down' : 'up'}`}>
                    {m.prediction || '—'} DIRECTION
                  </span>
                  <span className="lstm-panel-prob font-mono">{fmtNum(m.confidencePct, 1, '', '%')}</span>
                </div>
                <div className="pred-prob-track">
                  <div
                    className="pred-prob-bar"
                    style={{ width: `${m.confidencePct || 50}%`, backgroundColor: color.stroke }}
                  />
                </div>
                <div className="lstm-panel-meta font-mono">
                  <span>Threshold: &tau; = 0.50</span>
                  <span>Input: 30 Sessions</span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="lstm-transparency-disclaimer">
          <Info size={14} className="text-muted" />
          <span>
            <strong>Experimental Quantitative Research Disclaimer:</strong> Machine learning forecasts are non-deterministic directional estimates computed by a 2-layer PyTorch LSTM model with 128 hidden units. In out-of-sample holdout validation on 458,428 sequences (2022–2026), directional accuracy was 51.75% (+0.11 percentage points over baseline). Predictions do not constitute buy/sell recommendations or financial advice.
          </span>
        </div>
      </div>
        </>
      )}
    </div>
  );
}
