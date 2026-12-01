import React from 'react';
import { TrendingUp, TrendingDown, Star, SlidersHorizontal } from 'lucide-react';

export default function StockSummary({
  ticker,
  stockData,
  isWatchlisted = false,
  onToggleWatchlist,
  onCompareClick,
}) {
  if (!stockData) return null;

  const { name, sector, dataSource, stats = {}, history = [] } = stockData;
  const latestSession = history[history.length - 1] || {};
  const previousSession = history.length > 1 ? history[history.length - 2] : null;

  const currentPrice = stats.latestPrice || latestSession.close || 0;
  const dailyReturn =
    latestSession.dailyReturn !== undefined && latestSession.dailyReturn !== null
      ? Number(latestSession.dailyReturn)
      : previousSession && previousSession.close
      ? ((currentPrice - previousSession.close) / previousSession.close) * 100
      : 0;

  const dollarChange =
    previousSession && previousSession.close
      ? currentPrice - previousSession.close
      : currentPrice * (dailyReturn / 100);

  const isUp = dailyReturn >= 0;
  const low52 = stats.low52w || currentPrice * 0.75;
  const high52 = stats.high52w || currentPrice * 1.25;
  const rangePercent = Math.max(
    0,
    Math.min(100, ((currentPrice - low52) / Math.max(0.01, high52 - low52)) * 100)
  );
  const latestDate = stats.endDate || latestSession.date || '—';

  return (
    <section className="stock-identity-card" aria-label="Stock Identity">
      {/* Left: Company Identity & Badges */}
      <div className="identity-left">
        <div className="identity-title-row">
          <span className="identity-ticker font-mono">{ticker}</span>
          <h1 className="identity-company">{name || ticker}</h1>

          {onToggleWatchlist && (
            <button
              type="button"
              className={`watchlist-star-btn ${isWatchlisted ? 'active' : ''}`}
              title={isWatchlisted ? 'Remove from Watchlist' : 'Add to Watchlist'}
              aria-label={isWatchlisted ? 'Remove from Watchlist' : 'Add to Watchlist'}
              onClick={onToggleWatchlist}
            >
              <Star
                size={16}
                fill={isWatchlisted ? '#F59E0B' : 'none'}
                color={isWatchlisted ? '#F59E0B' : '#64748B'}
              />
            </button>
          )}
        </div>

        <div className="identity-meta-row">
          <span className="identity-meta-pill font-mono">S&amp;P 500 Constituent</span>
          {sector && <span className="identity-meta-pill">{sector}</span>}
          {dataSource && (
            <span className="identity-meta-pill muted" title={dataSource}>
              {dataSource}
            </span>
          )}
        </div>
      </div>

      {/* Middle: 52-Week Range */}
      <div className="identity-range-block">
        <div className="range-header-row">
          <span className="stat-label">52-Week Price Range</span>
          <span className="range-pct font-mono">{rangePercent.toFixed(0)}%</span>
        </div>
        <div className="range-track">
          <div className="range-fill" style={{ width: `${rangePercent}%` }} />
          <div className="range-current-dot" style={{ left: `${rangePercent}%` }} />
        </div>
        <div className="range-labels font-mono">
          <span>${Number(low52).toFixed(2)}</span>
          <span>${Number(high52).toFixed(2)}</span>
        </div>
      </div>

      {/* Right: Latest Price & Daily Change */}
      <div className="identity-price-block">
        <div className="identity-price-row">
          <span className="identity-price font-mono">${Number(currentPrice).toFixed(2)}</span>
          <span className={`change-badge ${isUp ? 'up' : 'down'} font-mono`}>
            {isUp ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
            <span>
              {isUp ? '+' : ''}
              {dollarChange.toFixed(2)} ({isUp ? '+' : ''}
              {dailyReturn.toFixed(2)}%)
            </span>
          </span>
        </div>

        <div className="identity-price-footer">
          <span className="summary-date-tag font-mono">Close as of {latestDate}</span>
          {onCompareClick && (
            <button
              type="button"
              className="identity-compare-btn"
              onClick={onCompareClick}
              title={`Compare ${ticker} with peers`}
            >
              <SlidersHorizontal size={13} />
              <span>Compare</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
