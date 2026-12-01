import React from 'react';
import { Activity } from 'lucide-react';

export default function TechnicalIndicatorsCard({ stockData }) {
  if (!stockData || !stockData.history || stockData.history.length === 0) return null;

  const latest = stockData.history[stockData.history.length - 1];
  const close = latest.close ?? null;
  const rsi14 = latest.rsi14 ?? null;
  const sma20 = latest.sma20 ?? null;
  const sma50 = latest.sma50 ?? null;
  const rollingVol20 = latest.rollingVol20 ?? null;
  const highLowRange = latest.highLowRange ?? null;
  const volumeChange = latest.volumeChange ?? null;

  const rsiStatus =
    rsi14 === null
      ? '—'
      : rsi14 >= 70
      ? 'Overbought zone (>= 70)'
      : rsi14 <= 30
      ? 'Oversold zone (<= 30)'
      : 'Neutral range (30–70)';

  const sma20Spread =
    close !== null && sma20 ? ((close - sma20) / sma20) * 100 : null;
  const sma50Spread =
    close !== null && sma50 ? ((close - sma50) / sma50) * 100 : null;

  return (
    <section className="tech-indicators-card" aria-label="Key Technical Indicators">
      <div className="section-card-header">
        <div className="section-title-pair">
          <Activity size={16} className="text-emerald" />
          <h3 className="section-card-title">Key Technical Indicators</h3>
        </div>
        <span className="section-card-meta font-mono">Session: {latest.date || '—'}</span>
      </div>

      <div className="tech-indicators-grid">
        <div className="indicator-stat-tile">
          <span className="indicator-stat-label">RSI (14)</span>
          <span className="indicator-stat-value font-mono text-ai">
            {rsi14 !== null ? Number(rsi14).toFixed(1) : '—'}
          </span>
          <span className="indicator-stat-sub">{rsiStatus}</span>
        </div>

        <div className="indicator-stat-tile">
          <span className="indicator-stat-label">SMA 20</span>
          <span className="indicator-stat-value font-mono" style={{ color: 'var(--color-sma20)' }}>
            {sma20 !== null ? `$${Number(sma20).toFixed(2)}` : '—'}
          </span>
          <span className="indicator-stat-sub font-mono">
            {sma20Spread !== null
              ? `${sma20Spread >= 0 ? '+' : ''}${sma20Spread.toFixed(2)}% vs close`
              : '20-session moving avg'}
          </span>
        </div>

        <div className="indicator-stat-tile">
          <span className="indicator-stat-label">SMA 50</span>
          <span className="indicator-stat-value font-mono" style={{ color: 'var(--color-sma50)' }}>
            {sma50 !== null ? `$${Number(sma50).toFixed(2)}` : '—'}
          </span>
          <span className="indicator-stat-sub font-mono">
            {sma50Spread !== null
              ? `${sma50Spread >= 0 ? '+' : ''}${sma50Spread.toFixed(2)}% vs close`
              : '50-session moving avg'}
          </span>
        </div>

        <div className="indicator-stat-tile">
          <span className="indicator-stat-label">20D Rolling Volatility</span>
          <span className="indicator-stat-value font-mono">
            {rollingVol20 !== null ? `${Number(rollingVol20).toFixed(2)}%` : '—'}
          </span>
          <span className="indicator-stat-sub">Daily return std dev (20D)</span>
        </div>

        <div className="indicator-stat-tile">
          <span className="indicator-stat-label">Intraday High–Low Range</span>
          <span className="indicator-stat-value font-mono">
            {highLowRange !== null ? `${Number(highLowRange).toFixed(2)}%` : '—'}
          </span>
          <span className="indicator-stat-sub">(High - Low) / Close</span>
        </div>

        <div className="indicator-stat-tile">
          <span className="indicator-stat-label">Volume Change</span>
          <span
            className={`indicator-stat-value font-mono ${
              volumeChange !== null ? (volumeChange >= 0 ? 'text-up' : 'text-down') : ''
            }`}
          >
            {volumeChange !== null
              ? `${volumeChange >= 0 ? '+' : ''}${Number(volumeChange).toFixed(1)}%`
              : '—'}
          </span>
          <span className="indicator-stat-sub">Session-over-session</span>
        </div>
      </div>
    </section>
  );
}
