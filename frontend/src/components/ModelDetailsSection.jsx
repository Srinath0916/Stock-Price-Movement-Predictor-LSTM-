import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  BarChart3,
  Cpu,
  GitBranch,
  AlertTriangle,
  SlidersHorizontal,
} from 'lucide-react';
import BacktestView from './BacktestView';

export default function ModelDetailsSection({
  ticker,
  projectData,
  tickerSamples,
  predictionResult,
  onNavigate,
  defaultSection = null,
}) {
  const [openSection, setOpenSection] = useState(defaultSection); // null | 'performance' | 'details' | 'methodology'
  const [selectedExpTab, setSelectedExpTab] = useState('expC');

  const toggle = (key) => {
    setOpenSection((prev) => (prev === key ? null : key));
  };

  const evalData = projectData?.finalTestResults || {};
  const metrics = evalData.metrics || {};
  const baseline = evalData.baseline_comparison || {};
  const experiments = projectData?.experiments || [];
  const scalerFeatures = projectData?.scalerFeatures || [];

  const testAccuracyPct = metrics.accuracy ? (metrics.accuracy * 100).toFixed(2) : '51.75';
  const baselineAccuracyPct = baseline.baseline_accuracy
    ? (baseline.baseline_accuracy * 100).toFixed(2)
    : '51.64';
  const deltaPoints = baseline.delta_accuracy
    ? (baseline.delta_accuracy * 100).toFixed(2)
    : '0.11';
  const precisionPct = metrics.precision ? (metrics.precision * 100).toFixed(2) : '51.88';
  const recallPct = metrics.recall ? (metrics.recall * 100).toFixed(2) : '90.67';
  const f1Score = metrics.f1 ? metrics.f1.toFixed(4) : '0.6599';

  const expPlots = [
    {
      id: 'expC',
      name: 'Exp C: Hidden=128 (Selected Production Model)',
      path: '/plots/training_curves_expC.png',
    },
    {
      id: 'expA',
      name: 'Exp A: Baseline (LB=30, Hidden=64)',
      path: '/plots/training_curves_expA.png',
    },
    {
      id: 'expB',
      name: 'Exp B: Lookback=60 (LB=60, Hidden=64)',
      path: '/plots/training_curves_expB.png',
    },
    {
      id: 'expD',
      name: 'Exp D: Low LR (LB=30, Hidden=64, LR=0.0005)',
      path: '/plots/training_curves_expD.png',
    },
  ];

  return (
    <section
      id="model-evaluation"
      className="model-evaluation-section"
      aria-label="Model Performance and Evaluation"
    >
      {/* Section Header */}
      <div className="eval-section-header">
        <div>
          <h2 className="eval-section-title">Model Performance &amp; Evaluation</h2>
          <p className="eval-section-subtitle">
            Out-of-sample PyTorch StockLSTM validation metrics, training curves, and methodology across{' '}
            {metrics.total_samples ? metrics.total_samples.toLocaleString() : '458,428'} test sequences.
          </p>
        </div>

        <div className="eval-header-actions">
          <span className="eval-summary-pill font-mono">
            {testAccuracyPct}% Test Acc (+{deltaPoints} percentage points vs Baseline)
          </span>
          {onNavigate && (
            <button
              type="button"
              className="btn-secondary-sm"
              onClick={() => onNavigate('compare')}
            >
              <SlidersHorizontal size={13} />
              <span>Compare {ticker}</span>
            </button>
          )}
        </div>
      </div>

      {/* Expandable Accordions */}
      <div className="details-accordions-stack">
        {/* 1. MODEL PERFORMANCE */}
        <div className="details-accordion-card">
          <button
            type="button"
            className="details-accordion-trigger"
            onClick={() => toggle('performance')}
            aria-expanded={openSection === 'performance'}
          >
            <div className="details-accordion-title">
              <BarChart3 size={16} className="text-emerald" />
              <span>Model Performance</span>
              <span className="accordion-meta-badge font-mono">
                {testAccuracyPct}% Acc • {f1Score} F1 • 2&times;2 Confusion Matrix
              </span>
            </div>
            {openSection === 'performance' ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>

          {openSection === 'performance' && (
            <div className="details-accordion-body">
              <div className="metrics-grid">
                <div className="metric-cell">
                  <span className="metric-label">Test Accuracy</span>
                  <span className="metric-value font-mono">{testAccuracyPct}%</span>
                  <span className="metric-sublabel text-up font-mono">
                    +{deltaPoints} percentage points vs Majority Baseline
                  </span>
                  <p className="metric-plain-desc">
                    Correctly classified 237,231 of 458,428 unseen test sequences (2022–2026).
                  </p>
                </div>

                <div className="metric-cell">
                  <span className="metric-label">Majority Baseline</span>
                  <span className="metric-value font-mono">{baselineAccuracyPct}%</span>
                  <span className="metric-sublabel text-muted">Always-Predict-UP Benchmark</span>
                  <p className="metric-plain-desc">
                    Naive benchmark predicting UP every trading day across the same test window.
                  </p>
                </div>

                <div className="metric-cell">
                  <span className="metric-label">Precision</span>
                  <span className="metric-value font-mono">{precisionPct}%</span>
                  <span className="metric-sublabel text-muted">Positive Predictive Value</span>
                  <p className="metric-plain-desc">
                    Share of predicted UP sessions that closed higher on the target day.
                  </p>
                </div>

                <div className="metric-cell">
                  <span className="metric-label">Recall</span>
                  <span className="metric-value font-mono">{recallPct}%</span>
                  <span className="metric-sublabel text-muted">True Positive Sensitivity</span>
                  <p className="metric-plain-desc">
                    High UP capture rate accompanied by 199,101 false positives.
                  </p>
                </div>

                <div className="metric-cell">
                  <span className="metric-label">F1 Score</span>
                  <span className="metric-value font-mono">{f1Score}</span>
                  <span className="metric-sublabel text-muted">
                    Baseline F1: {baseline.baseline_f1 ? baseline.baseline_f1.toFixed(4) : '0.6811'}
                  </span>
                  <p className="metric-plain-desc">
                    Harmonic mean of test precision ({precisionPct}%) and recall ({recallPct}%).
                  </p>
                </div>
              </div>

              {/* 2x2 Confusion Matrix */}
              <div className="eval-subsection-block">
                <h4 className="eval-subsection-heading">
                  Out-of-Sample 2&times;2 Confusion Matrix (458,428 Sequences)
                </h4>
                <div className="confusion-matrix-wrapper">
                  <div className="confusion-table-container">
                    <table className="confusion-table">
                      <thead>
                        <tr>
                          <th className="diag-header">Actual \ Predicted</th>
                          <th>Predicted DOWN (0)</th>
                          <th>Predicted UP (1)</th>
                          <th>Total Actual</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <th className="row-header">Actual DOWN (0)</th>
                          <td className="cm-cell cm-tn">
                            <span className="cm-val font-mono">
                              {metrics.tn !== undefined ? metrics.tn.toLocaleString() : '22,597'}
                            </span>
                            <span className="cm-desc">True Negatives</span>
                          </td>
                          <td className="cm-cell cm-fp">
                            <span className="cm-val font-mono">
                              {metrics.fp !== undefined ? metrics.fp.toLocaleString() : '199,101'}
                            </span>
                            <span className="cm-desc">False Positives</span>
                          </td>
                          <td className="cm-total font-mono">
                            {((metrics.tn || 22597) + (metrics.fp || 199101)).toLocaleString()}
                          </td>
                        </tr>
                        <tr>
                          <th className="row-header">Actual UP (1)</th>
                          <td className="cm-cell cm-fn">
                            <span className="cm-val font-mono">
                              {metrics.fn !== undefined ? metrics.fn.toLocaleString() : '22,096'}
                            </span>
                            <span className="cm-desc">False Negatives</span>
                          </td>
                          <td className="cm-cell cm-tp">
                            <span className="cm-val font-mono">
                              {metrics.tp !== undefined ? metrics.tp.toLocaleString() : '214,634'}
                            </span>
                            <span className="cm-desc">True Positives</span>
                          </td>
                          <td className="cm-total font-mono">
                            {((metrics.fn || 22096) + (metrics.tp || 214634)).toLocaleString()}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <div className="research-callout">
                    <div className="callout-header-row">
                      <AlertTriangle size={16} className="text-amber" />
                      <h5 className="callout-title">Interpretation</h5>
                    </div>
                    <p className="callout-text">
                      While the LSTM achieves {testAccuracyPct}% directional accuracy — exceeding the{' '}
                      {baselineAccuracyPct}% majority baseline by +{deltaPoints} percentage points — this marginal
                      difference does not represent a guaranteed or profitable trading edge after transaction costs.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 2. MODEL DETAILS */}
        <div className="details-accordion-card">
          <button
            type="button"
            className="details-accordion-trigger"
            onClick={() => toggle('details')}
            aria-expanded={openSection === 'details'}
          >
            <div className="details-accordion-title">
              <Cpu size={16} className="text-ai" />
              <span>Model Details</span>
              <span className="accordion-meta-badge font-mono">
                StockLSTM 2-Layer (128 Hidden) • 4 Experiments • 8 Features
              </span>
            </div>
            {openSection === 'details' ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>

          {openSection === 'details' && (
            <div className="details-accordion-body">
              {/* LSTM Architecture */}
              <div className="eval-subsection-block">
                <h4 className="eval-subsection-heading">LSTM Architecture &amp; Active Checkpoint</h4>
                <div className="tech-specs-grid">
                  <div className="tech-spec-item">
                    <span className="spec-label">Model Version</span>
                    <span className="spec-val font-mono">
                      {predictionResult?.modelVersion || 'StockLSTM_ExpC_Hidden128'}
                    </span>
                  </div>
                  <div className="tech-spec-item">
                    <span className="spec-label">Architecture</span>
                    <span className="spec-val font-mono">
                      2-Layer LSTM (128 hidden, dropout 0.2) + Linear
                    </span>
                  </div>
                  <div className="tech-spec-item">
                    <span className="spec-label">Checkpoint &amp; Loss</span>
                    <code className="spec-code">
                      {predictionResult?.modelCheckpoint || 'models/best_lstm_model.pt'} (BCEWithLogitsLoss)
                    </code>
                  </div>
                  <div className="tech-spec-item">
                    <span className="spec-label">Lookback Window</span>
                    <span className="spec-val font-mono">
                      {predictionResult
                        ? `${predictionResult.inputStartDate} to ${predictionResult.inputEndDate} (30 sessions)`
                        : '30 consecutive trading sessions'}
                    </span>
                  </div>
                  <div className="tech-spec-item">
                    <span className="spec-label">Decision Cutoff</span>
                    <span className="spec-val font-mono">
                      {(predictionResult?.decisionThreshold ?? 0.5).toFixed(2)}
                    </span>
                  </div>
                  <div className="tech-spec-item">
                    <span className="spec-label">Latest Logit ({ticker})</span>
                    <span className="spec-val font-mono">
                      {predictionResult?.logit !== undefined ? predictionResult.logit : '—'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Hyperparameter Experiments */}
              <div className="eval-subsection-block">
                <h4 className="eval-subsection-heading">
                  Hyperparameter Experiments (Validation Partition)
                </h4>
                <div className="table-scroll-wrapper">
                  <table className="financial-table">
                    <thead>
                      <tr>
                        <th className="text-left">Experiment</th>
                        <th className="text-right">Window</th>
                        <th className="text-right">Hidden</th>
                        <th className="text-right">LR</th>
                        <th className="text-right">Best Epoch</th>
                        <th className="text-right">Val Loss</th>
                        <th className="text-right">Val Acc</th>
                        <th className="text-right">Val F1</th>
                        <th className="text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {experiments.map((exp, idx) => {
                        const isSelected = exp.Experiment.includes('Experiment C');
                        return (
                          <tr key={idx} className={isSelected ? 'selected-row' : ''}>
                            <td className="text-left font-medium">{exp.Experiment}</td>
                            <td className="text-right font-mono">{exp.Lookback}d</td>
                            <td className="text-right font-mono">{exp.Hidden}</td>
                            <td className="text-right font-mono">{exp.LR}</td>
                            <td className="text-right font-mono">
                              {exp.Best_Epoch}/{exp.Total_Epochs}
                            </td>
                            <td className="text-right font-mono">{exp.Val_Loss.toFixed(4)}</td>
                            <td className="text-right font-mono font-bold">
                              {exp.Val_Acc.toFixed(2)}%
                            </td>
                            <td className="text-right font-mono">{exp.Val_F1.toFixed(4)}</td>
                            <td className="text-center">
                              {isSelected ? (
                                <span className="status-badge-selected">Selected</span>
                              ) : (
                                <span className="status-badge-archived">Tested</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Training & Validation Loss Curves */}
              <div className="eval-subsection-block">
                <div className="section-title-row">
                  <h4 className="eval-subsection-heading" style={{ marginBottom: 0 }}>
                    Training &amp; Validation Loss Curves
                  </h4>
                  <div className="toggle-pill-group">
                    {expPlots.map((plot) => (
                      <button
                        key={plot.id}
                        type="button"
                        className={`toggle-pill ${selectedExpTab === plot.id ? 'active' : ''}`}
                        onClick={() => setSelectedExpTab(plot.id)}
                      >
                        {plot.id.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="plot-display-card">
                  {expPlots.map((plot) => {
                    if (plot.id !== selectedExpTab) return null;
                    return (
                      <div key={plot.id} className="plot-container">
                        <div className="plot-meta-header">
                          <span className="plot-title font-medium">{plot.name}</span>
                          <span className="plot-source font-mono text-muted">{plot.path}</span>
                        </div>
                        <div className="plot-image-wrapper">
                          <img
                            src={plot.path}
                            alt={`${plot.name} training and validation loss curves`}
                            className="research-plot-image"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Feature Information */}
              <div className="eval-subsection-block">
                <h4 className="eval-subsection-heading">
                  8 Standardized Model Features (Training StandardScaler)
                </h4>
                <div className="table-scroll-wrapper">
                  <table className="financial-table">
                    <thead>
                      <tr>
                        <th className="text-left">Feature</th>
                        <th className="text-right">Train Mean</th>
                        <th className="text-right">Train Std</th>
                        <th className="text-right">Latest ({ticker})</th>
                        <th className="text-left">Definition</th>
                      </tr>
                    </thead>
                    <tbody>
                      {scalerFeatures.map((feat, idx) => {
                        const latestVal = predictionResult?.latestFeatures?.[feat.feature];
                        return (
                          <tr key={idx}>
                            <td className="text-left font-mono font-medium">{feat.feature}</td>
                            <td className="text-right font-mono">{feat.mean.toFixed(4)}</td>
                            <td className="text-right font-mono">{feat.std.toFixed(4)}</td>
                            <td className="text-right font-mono">
                              {latestVal !== undefined && latestVal !== null ? latestVal : '—'}
                            </td>
                            <td className="text-left text-secondary">{feat.description}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 3. EVALUATION METHODOLOGY */}
        <div className="details-accordion-card">
          <button
            type="button"
            className="details-accordion-trigger"
            onClick={() => toggle('methodology')}
            aria-expanded={openSection === 'methodology'}
          >
            <div className="details-accordion-title">
              <GitBranch size={16} className="text-emerald" />
              <span>Evaluation Methodology</span>
              <span className="accordion-meta-badge font-mono">
                Chronological Split • Walk-Forward Validation • Economic Backtesting
              </span>
            </div>
            {openSection === 'methodology' ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>

          {openSection === 'methodology' && (
            <div className="details-accordion-body">
              {/* Chronological Train/Validation/Test Split */}
              <div className="eval-subsection-block">
                <h4 className="eval-subsection-heading">
                  Chronological Train / Validation / Test Split (Zero Leakage)
                </h4>
                <div className="tech-specs-grid">
                  <div className="tech-spec-item">
                    <span className="spec-label">Training Partition (70%)</span>
                    <span className="spec-val font-mono">2000–2018 • StandardScaler fitted strictly here</span>
                  </div>
                  <div className="tech-spec-item">
                    <span className="spec-label">Validation Partition (15%)</span>
                    <span className="spec-val font-mono">2018–2022 • Early stopping &amp; experiment selection</span>
                  </div>
                  <div className="tech-spec-item">
                    <span className="spec-label">Out-of-Sample Test (15%)</span>
                    <span className="spec-val font-mono">2022–2026 • 458,428 untouched test sequences</span>
                  </div>
                </div>
              </div>

              {/* Live Walk-Forward & Economic Backtesting (Reusing BacktestView) */}
              <div className="eval-subsection-block">
                <BacktestView
                  key={`bt-${ticker}`}
                  selectedTicker={ticker}
                  tickerSamples={tickerSamples}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
