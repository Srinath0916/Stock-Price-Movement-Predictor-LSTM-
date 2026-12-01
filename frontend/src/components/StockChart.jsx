import React, { useState, useMemo } from 'react';

export default function StockChart({ ticker, stockData }) {
  const [selectedRange, setSelectedRange] = useState('1Y'); // '1M' | '3M' | '6M' | '1Y' | '3Y' | 'ALL'
  const [showSma20, setShowSma20] = useState(true);
  const [showSma50, setShowSma50] = useState(true);
  const [showVolume, setShowVolume] = useState(true);
  const [hoverIndex, setHoverIndex] = useState(null);

  const { history = [], allTimeHistory = [] } = stockData || {};

  // Filter dataset by selected range
  const displayData = useMemo(() => {
    if (selectedRange === 'ALL') {
      return allTimeHistory.length ? allTimeHistory : history;
    }
    const countMap = {
      '1M': 21,
      '3M': 63,
      '6M': 126,
      '1Y': 252,
      '3Y': 756,
    };
    const count = countMap[selectedRange] || 252;
    return history.slice(-count);
  }, [selectedRange, history, allTimeHistory]);

  const isAllTime = selectedRange === 'ALL';

  const periodReturnPct = useMemo(() => {
    if (displayData.length < 2) return null;
    const first = displayData[0]?.close;
    const last = displayData[displayData.length - 1]?.close;
    if (!first || !last) return null;
    return ((last - first) / first) * 100;
  }, [displayData]);

  // SVG Chart Dimensions & Math
  const chartConfig = useMemo(() => {
    if (!displayData.length) return null;

    const width = 1100;
    const height = 430;
    const pad = { top: 24, right: 74, bottom: 38, left: 16 };
    const volumeHeight = showVolume ? 64 : 0;
    const volumeGap = showVolume ? 16 : 0;
    const priceHeight = height - pad.top - pad.bottom - volumeHeight - volumeGap;
    const innerW = width - pad.left - pad.right;

    const prices = displayData.map((d) => d.close).filter((v) => v !== null && v !== undefined);
    if (!prices.length) return null;

    const smas20 =
      !isAllTime && showSma20
        ? displayData.map((d) => d.sma20).filter((v) => v !== undefined && v !== null)
        : [];
    const smas50 =
      !isAllTime && showSma50
        ? displayData.map((d) => d.sma50).filter((v) => v !== undefined && v !== null)
        : [];
    const allVals = [...prices, ...smas20, ...smas50];

    const rawMin = Math.min(...allVals);
    const rawMax = Math.max(...allVals);
    const padSpan = Math.max((rawMax - rawMin) * 0.08, rawMax * 0.01);
    const minP = Math.max(0, rawMin - padSpan);
    const maxP = rawMax + padSpan;

    const volumes = displayData.map((d) => d.volume || 0);
    const maxVol = Math.max(...volumes, 1);

    const xScale = (idx) =>
      pad.left + (idx / Math.max(1, displayData.length - 1)) * innerW;
    const yScale = (val) =>
      pad.top +
      priceHeight -
      ((val - minP) / Math.max(0.001, maxP - minP)) * priceHeight;
    const yVolScale = (vol) => {
      const volBase = pad.top + priceHeight + volumeGap;
      return volBase + volumeHeight - (vol / maxVol) * volumeHeight;
    };

    // Contiguous segment path builder (handles null gaps cleanly)
    const buildPath = (accessor) => {
      let path = '';
      let penDown = false;
      for (let i = 0; i < displayData.length; i += 1) {
        const v = accessor(displayData[i]);
        if (v === null || v === undefined || Number.isNaN(v)) {
          penDown = false;
          continue;
        }
        const cmd = penDown ? 'L' : 'M';
        path += `${cmd} ${xScale(i).toFixed(1)},${yScale(v).toFixed(1)} `;
        penDown = true;
      }
      return path.trim();
    };

    const closeLine = buildPath((d) => d.close);
    const closeArea = closeLine
      ? `${closeLine} L ${xScale(displayData.length - 1).toFixed(1)},${(
          pad.top + priceHeight
        ).toFixed(1)} L ${pad.left.toFixed(1)},${(pad.top + priceHeight).toFixed(1)} Z`
      : '';

    const sma20Line = !isAllTime && showSma20 ? buildPath((d) => d.sma20) : '';
    const sma50Line = !isAllTime && showSma50 ? buildPath((d) => d.sma50) : '';

    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((pct) => minP + pct * (maxP - minP));

    const xTickIndices = Array.from(
      new Set([
        0,
        Math.floor(displayData.length * 0.25),
        Math.floor(displayData.length * 0.5),
        Math.floor(displayData.length * 0.75),
        displayData.length - 1,
      ])
    ).filter((idx) => idx >= 0 && idx < displayData.length);

    return {
      width,
      height,
      pad,
      innerW,
      priceHeight,
      volumeHeight,
      volumeGap,
      xScale,
      yScale,
      yVolScale,
      closeLine,
      closeArea,
      sma20Line,
      sma50Line,
      yTicks,
      xTickIndices,
    };
  }, [displayData, showSma20, showSma50, showVolume, isAllTime]);

  const activeRecord =
    hoverIndex !== null && displayData[hoverIndex]
      ? displayData[hoverIndex]
      : displayData[displayData.length - 1] || {};

  const hoverPct =
    hoverIndex !== null && displayData.length > 1
      ? (hoverIndex / (displayData.length - 1)) * 100
      : null;

  return (
    <section className="stock-chart-card" aria-label="Historical Price Chart">
      {/* Top Controls Bar */}
      <div className="chart-controls-bar">
        <div className="chart-controls-left">
          <div className="timeframe-group" role="group" aria-label="Chart timeframe">
            {['1M', '3M', '6M', '1Y', '3Y', 'ALL'].map((r) => (
              <button
                key={r}
                type="button"
                className={`tf-btn ${selectedRange === r ? 'active' : ''}`}
                onClick={() => {
                  setSelectedRange(r);
                  setHoverIndex(null);
                }}
              >
                {r}
              </button>
            ))}
          </div>

          {periodReturnPct !== null && (
            <span
              className={`chart-period-return font-mono ${
                periodReturnPct >= 0 ? 'up' : 'down'
              }`}
            >
              {selectedRange}: {periodReturnPct >= 0 ? '+' : ''}
              {periodReturnPct.toFixed(2)}%
            </span>
          )}
        </div>

        {/* Technical Indicator Toggles */}
        <div className="chart-indicators-group" role="group" aria-label="Chart overlays">
          {!isAllTime && (
            <>
              <button
                type="button"
                className={`indicator-toggle ${showSma20 ? 'active' : ''}`}
                onClick={() => setShowSma20(!showSma20)}
              >
                <span className="indicator-legend-line sma20" />
                <span>SMA 20</span>
              </button>
              <button
                type="button"
                className={`indicator-toggle ${showSma50 ? 'active' : ''}`}
                onClick={() => setShowSma50(!showSma50)}
              >
                <span className="indicator-legend-line sma50" />
                <span>SMA 50</span>
              </button>
            </>
          )}
          <button
            type="button"
            className={`indicator-toggle ${showVolume ? 'active' : ''}`}
            onClick={() => setShowVolume(!showVolume)}
          >
            <span className="indicator-legend-bar" />
            <span>Volume</span>
          </button>
        </div>
      </div>

      {/* Dynamic Hover HUD Bar */}
      <div className="chart-hud-row">
        <span className="hud-date font-mono">{activeRecord.date || '—'}</span>
        <div className="hud-item">
          <span className="hud-label">Close</span>
          <span className="hud-val font-mono">
            {activeRecord.close ? `$${Number(activeRecord.close).toFixed(2)}` : '—'}
          </span>
        </div>
        {!isAllTime && (
          <>
            <div className="hud-item">
              <span className="hud-label" style={{ color: 'var(--color-sma20)' }}>
                SMA 20
              </span>
              <span className="hud-val font-mono">
                {activeRecord.sma20 ? `$${Number(activeRecord.sma20).toFixed(2)}` : '—'}
              </span>
            </div>
            <div className="hud-item">
              <span className="hud-label" style={{ color: 'var(--color-sma50)' }}>
                SMA 50
              </span>
              <span className="hud-val font-mono">
                {activeRecord.sma50 ? `$${Number(activeRecord.sma50).toFixed(2)}` : '—'}
              </span>
            </div>
          </>
        )}
        <div className="hud-item">
          <span className="hud-label">Return</span>
          <span
            className={`hud-val font-mono ${
              (activeRecord.dailyReturn ?? 0) >= 0 ? 'text-up' : 'text-down'
            }`}
          >
            {activeRecord.dailyReturn !== undefined && activeRecord.dailyReturn !== null
              ? `${activeRecord.dailyReturn >= 0 ? '+' : ''}${Number(
                  activeRecord.dailyReturn
                ).toFixed(2)}%`
              : '—'}
          </span>
        </div>
        <div className="hud-item">
          <span className="hud-label">Vol</span>
          <span className="hud-val font-mono">
            {activeRecord.volume ? Number(activeRecord.volume).toLocaleString() : '—'}
          </span>
        </div>
        {activeRecord.rsi14 !== undefined && activeRecord.rsi14 !== null && (
          <div className="hud-item">
            <span className="hud-label" style={{ color: 'var(--accent-ai)' }}>
              RSI(14)
            </span>
            <span className="hud-val font-mono text-ai">
              {Number(activeRecord.rsi14).toFixed(1)}
            </span>
          </div>
        )}
      </div>

      {/* Main SVG Financial Chart */}
      {chartConfig ? (
        <div className="svg-chart-container">
          <svg
            viewBox={`0 0 ${chartConfig.width} ${chartConfig.height}`}
            className="financial-svg"
            onMouseLeave={() => setHoverIndex(null)}
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const xPos = e.clientX - rect.left;
              const relativeX =
                (xPos / rect.width) * chartConfig.width - chartConfig.pad.left;
              const fraction = Math.max(0, Math.min(1, relativeX / chartConfig.innerW));
              const idx = Math.round(fraction * (displayData.length - 1));
              setHoverIndex(idx);
            }}
          >
            <defs>
              <linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10b981" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
              </linearGradient>
            </defs>

            {/* Background Watermark */}
            <text
              x={chartConfig.width / 2 - 20}
              y={chartConfig.pad.top + chartConfig.priceHeight / 2 + 12}
              textAnchor="middle"
              className="watermark-text"
            >
              {ticker}
            </text>

            {/* Horizontal Gridlines & Price Ticks on Right */}
            {chartConfig.yTicks.map((val, i) => {
              const y = chartConfig.yScale(val);
              return (
                <g key={i}>
                  <line
                    x1={chartConfig.pad.left}
                    x2={chartConfig.width - chartConfig.pad.right}
                    y1={y}
                    y2={y}
                    className="chart-grid-line"
                  />
                  <text
                    x={chartConfig.width - chartConfig.pad.right + 10}
                    y={y + 4}
                    textAnchor="start"
                    className="axis-text"
                  >
                    ${val.toFixed(2)}
                  </text>
                </g>
              );
            })}

            {/* Volume Histogram Bars */}
            {showVolume &&
              displayData.map((d, i) => {
                const volY = chartConfig.yVolScale(d.volume || 0);
                const volFloor =
                  chartConfig.pad.top +
                  chartConfig.priceHeight +
                  chartConfig.volumeGap +
                  chartConfig.volumeHeight;
                const barH = volFloor - volY;
                const barW = Math.max(
                  1.5,
                  (chartConfig.innerW / displayData.length) * 0.72
                );
                const isUp = d.dailyReturn !== undefined ? d.dailyReturn >= 0 : true;
                return (
                  <rect
                    key={i}
                    x={chartConfig.xScale(i) - barW / 2}
                    y={volY}
                    width={barW}
                    height={Math.max(1, barH)}
                    fill={
                      isUp ? 'rgba(16, 185, 129, 0.35)' : 'rgba(244, 63, 94, 0.35)'
                    }
                    className="volume-bar"
                  />
                );
              })}

            {/* Price Area Fill */}
            {chartConfig.closeArea && (
              <path d={chartConfig.closeArea} fill="url(#chartGradient)" />
            )}

            {/* Technical Indicator Lines */}
            {chartConfig.sma50Line && (
              <path
                d={chartConfig.sma50Line}
                fill="none"
                className="chart-line-sma50"
                strokeWidth="1.6"
              />
            )}
            {chartConfig.sma20Line && (
              <path
                d={chartConfig.sma20Line}
                fill="none"
                className="chart-line-sma20"
                strokeWidth="1.6"
              />
            )}

            {/* Main Price Line */}
            {chartConfig.closeLine && (
              <path
                d={chartConfig.closeLine}
                fill="none"
                className="chart-line"
                strokeWidth="2.2"
              />
            )}

            {/* Interactive Hairline Crosshair */}
            {hoverIndex !== null && displayData[hoverIndex] && (
              <g>
                <line
                  x1={chartConfig.xScale(hoverIndex)}
                  x2={chartConfig.xScale(hoverIndex)}
                  y1={chartConfig.pad.top}
                  y2={chartConfig.height - chartConfig.pad.bottom}
                  className="crosshair-line"
                />
                <circle
                  cx={chartConfig.xScale(hoverIndex)}
                  cy={chartConfig.yScale(displayData[hoverIndex].close)}
                  r="4.5"
                  className="crosshair-point"
                />
              </g>
            )}

            {/* X-Axis Date Labels */}
            {chartConfig.xTickIndices.map((idx, i) => {
              const rec = displayData[idx];
              if (!rec) return null;
              return (
                <text
                  key={i}
                  x={chartConfig.xScale(idx)}
                  y={chartConfig.height - 10}
                  textAnchor={i === 0 ? 'start' : i === chartConfig.xTickIndices.length - 1 ? 'end' : 'middle'}
                  className="axis-text"
                >
                  {rec.date}
                </text>
              );
            })}
          </svg>

          {/* Floating Tooltip on Hover */}
          {hoverIndex !== null && displayData[hoverIndex] && hoverPct !== null && (
            <div
              className="chart-floating-tooltip"
              style={{
                left: hoverPct > 65 ? 'auto' : `calc(${Math.min(68, hoverPct)}% + 12px)`,
                right: hoverPct > 65 ? `calc(${100 - hoverPct}% + 24px)` : 'auto',
              }}
            >
              <div className="tooltip-date font-mono">{displayData[hoverIndex].date}</div>
              <div className="tooltip-row">
                <span>Close</span>
                <span className="font-mono font-bold">
                  ${Number(displayData[hoverIndex].close).toFixed(2)}
                </span>
              </div>
              {displayData[hoverIndex].dailyReturn !== undefined &&
                displayData[hoverIndex].dailyReturn !== null && (
                  <div className="tooltip-row">
                    <span>Return</span>
                    <span
                      className={`font-mono ${
                        displayData[hoverIndex].dailyReturn >= 0 ? 'text-up' : 'text-down'
                      }`}
                    >
                      {displayData[hoverIndex].dailyReturn >= 0 ? '+' : ''}
                      {Number(displayData[hoverIndex].dailyReturn).toFixed(2)}%
                    </span>
                  </div>
                )}
              {!isAllTime && displayData[hoverIndex].sma20 && (
                <div className="tooltip-row">
                  <span style={{ color: 'var(--color-sma20)' }}>SMA 20</span>
                  <span className="font-mono">
                    ${Number(displayData[hoverIndex].sma20).toFixed(2)}
                  </span>
                </div>
              )}
              {!isAllTime && displayData[hoverIndex].sma50 && (
                <div className="tooltip-row">
                  <span style={{ color: 'var(--color-sma50)' }}>SMA 50</span>
                  <span className="font-mono">
                    ${Number(displayData[hoverIndex].sma50).toFixed(2)}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="no-data-placeholder">
          <p>No chart sessions available for {ticker}.</p>
        </div>
      )}

      {/* Chart Footer Metadata */}
      <div className="chart-footer-meta font-mono">
        <span>{displayData.length.toLocaleString()} trading sessions shown</span>
        <span>
          {isAllTime
            ? 'All-time historical closing series (2000–Present)'
            : 'Historical Parquet + Yahoo Finance live spliced • Wilder RSI(14)'}
        </span>
      </div>
    </section>
  );
}
