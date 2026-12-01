import React, { useState, useEffect, useCallback } from 'react';
import {
  TrendingUp,
  TrendingDown,
  RefreshCw,
  XCircle,
  Globe,
  Database,
  Info,
  BrainCircuit,
} from 'lucide-react';

export default function PredictionCard({
  ticker,
  onPredictionLoaded,
}) {
  const [loading, setLoading] = useState(true);
  const [predictionResult, setPredictionResult] = useState(null);
  const [apiError, setApiError] = useState(null);
  const [useLiveMarketData, setUseLiveMarketData] = useState(true);

  const runFetch = useCallback(
    (isLive, signal) => {
      fetch('/api/predict', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        signal,
        body: JSON.stringify({
          ticker,
          threshold: 0.50,
          use_live_market_data: isLive,
        }),
      })
        .then(async (res) => {
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.detail || `HTTP ${res.status}: ${res.statusText}`);
          }
          return data;
        })
        .then((data) => {
          if (signal?.aborted) return;
          setPredictionResult(data);
          setApiError(null);
          setLoading(false);
          onPredictionLoaded?.(data);
        })
        .catch((err) => {
          if (err?.name === 'AbortError' || signal?.aborted) return;
          console.error('FastAPI Prediction Error:', err);
          setPredictionResult(null);
          setApiError(err.message || 'Failed to connect to backend prediction service.');
          setLoading(false);
          onPredictionLoaded?.(null);
        });
    },
    [ticker, onPredictionLoaded]
  );

  useEffect(() => {
    const controller = new AbortController();
    runFetch(useLiveMarketData, controller.signal);
    return () => controller.abort();
  }, [runFetch, useLiveMarketData]);

  const handleModeSwitch = (isLive) => {
    setLoading(true);
    setApiError(null);
    setUseLiveMarketData(isLive);
  };

  const handleManualRefresh = () => {
    setLoading(true);
    setApiError(null);
    runFetch(useLiveMarketData);
  };

  const isUp = predictionResult?.prediction === 'UP';
  const probPct =
    predictionResult?.probability !== undefined && predictionResult?.probability !== null
      ? (predictionResult.probability * 100).toFixed(1)
      : null;
  const lastClose = predictionResult?.baseClose ?? null;
  const targetSession = predictionResult?.targetSession || 'Next Trading Session';
  const decisionThreshold = predictionResult?.decisionThreshold ?? 0.50;
  const isLive = predictionResult?.isLiveMarketData ?? useLiveMarketData;
  const latestDate = predictionResult?.latestMarketDate || predictionResult?.inputEndDate || '—';

  return (
    <section className="prediction-highlight-card" aria-label="LSTM Next-Session Forecast">
      {/* Top Bar: Title + Data Source Mode + Refresh */}
      <div className="pred-header-bar">
        <div className="pred-title-group">
          <div className="pred-title-icon">
            <BrainCircuit size={17} />
          </div>
          <div>
            <h2 className="pred-card-heading">Next-Session Directional Forecast</h2>
            <span className="pred-card-sub font-mono">
              {isLive ? 'Live Market Feed (Yahoo Finance)' : 'Historical S&P 500 Benchmark Dataset'}
            </span>
          </div>
        </div>

        <div className="pred-controls-group">
          <div className="toggle-pill-group" role="group" aria-label="Market data source">
            <button
              type="button"
              className={`toggle-pill ${useLiveMarketData ? 'active' : ''}`}
              onClick={() => handleModeSwitch(true)}
              disabled={loading}
            >
              <Globe size={12} />
              <span>Live Data</span>
            </button>
            <button
              type="button"
              className={`toggle-pill ${!useLiveMarketData ? 'active' : ''}`}
              onClick={() => handleModeSwitch(false)}
              disabled={loading}
            >
              <Database size={12} />
              <span>Historical</span>
            </button>
          </div>

          <button
            type="button"
            className="pred-refresh-btn"
            onClick={handleManualRefresh}
            disabled={loading}
            title="Re-run LSTM inference"
          >
            <RefreshCw size={13} className={loading ? 'spin' : ''} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Main Content */}
      {loading ? (
        <div className="prediction-evaluating-state">
          <RefreshCw size={20} className="spin text-emerald" />
          <div className="evaluating-text-group">
            <span className="eval-headline">Computing LSTM forecast for {ticker}...</span>
            <span className="eval-subtext">
              Evaluating latest 30-session feature sequence ({useLiveMarketData ? 'Yahoo Finance' : 'Historical Parquet'})
            </span>
          </div>
        </div>
      ) : apiError ? (
        <div className="prediction-error-box">
          <div className="prediction-error-main">
            <XCircle size={20} className="text-down" />
            <div>
              <h4 className="unavailable-title">Prediction Unavailable for {ticker}</h4>
              <p className="unavailable-text">{apiError}</p>
            </div>
          </div>
          {useLiveMarketData && (
            <button
              type="button"
              className="btn-secondary-sm"
              onClick={() => handleModeSwitch(false)}
            >
              Switch to Historical Dataset
            </button>
          )}
        </div>
      ) : predictionResult ? (
        <>
          <div className="pred-metrics-grid">
            {/* 1. Predicted Direction */}
            <div className={`pred-metric-tile direction-tile ${isUp ? 'up' : 'down'}`}>
              <span className="pred-metric-label">Predicted Direction</span>
              <div className="pred-direction-value">
                {isUp ? <TrendingUp size={24} /> : <TrendingDown size={24} />}
                <span className="font-mono">{predictionResult.prediction}</span>
              </div>
              <span className="pred-metric-note font-mono">
                Decision cutoff: {decisionThreshold.toFixed(2)}
              </span>
            </div>

            {/* 2. Model Probability */}
            <div className="pred-metric-tile probability-tile">
              <span className="pred-metric-label">Model Probability</span>
              <div className="pred-probability-value font-mono">
                {probPct !== null ? `${probPct}%` : '—'}
              </div>
              <span className="pred-metric-note">
                Estimated probability of an UP outcome
              </span>
            </div>

            {/* 3. Target Session */}
            <div className="pred-metric-tile">
              <span className="pred-metric-label">Target Trading Session</span>
              <div className="pred-session-value">{targetSession}</div>
              <span className="pred-metric-note font-mono">
                Horizon: 1 trading day ahead
              </span>
            </div>

            {/* 4. Latest Available Closing Price */}
            <div className="pred-metric-tile">
              <span className="pred-metric-label">Latest Closing Price</span>
              <div className="pred-close-value font-mono">
                {lastClose !== null ? `$${Number(lastClose).toFixed(2)}` : '—'}
              </div>
              <span className="pred-metric-note font-mono">As of {latestDate}</span>
            </div>
          </div>

          {/* Concise Experimental Disclaimer */}
          <div className="pred-concise-disclaimer">
            <Info size={14} />
            <span>
              Experimental PyTorch LSTM model: 51.75% test directional accuracy vs. 51.64% majority baseline (+0.11 percentage points across 458,428 sequences). Research output only, not financial advice.
            </span>
          </div>
        </>
      ) : null}
    </section>
  );
}
