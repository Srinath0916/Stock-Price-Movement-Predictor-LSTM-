import React, { useState, useEffect } from 'react';
import {
  X,
  ShieldCheck,
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  AlertCircle,
  Loader2,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';

const EMAIL_REGEX = /^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+$/;

function AuthModalContent({
  initialMode = 'login',
  onClose,
  onAuthSuccess,
  reasonMessage = null,
}) {
  const [mode, setMode] = useState(initialMode); // 'login' | 'register'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) {
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [submitting, onClose]);

  const switchMode = (nextMode) => {
    if (submitting) return;
    setMode(nextMode);
    setError('');
  };

  const validateForm = () => {
    const cleanEmail = email.trim().toLowerCase();
    if (mode === 'register') {
      const cleanName = name.trim();
      if (cleanName.length < 2) {
        return 'Full name must be at least 2 characters.';
      }
      if (cleanName.length > 100) {
        return 'Full name must be 100 characters or fewer.';
      }
    }

    if (!EMAIL_REGEX.test(cleanEmail)) {
      return 'Please enter a valid email address.';
    }

    if (!password || !password.trim()) {
      return 'Password cannot be blank or whitespace only.';
    }

    if (password.length < 8) {
      return 'Password must be at least 8 characters long.';
    }

    if (mode === 'register' && password !== confirmPassword) {
      return 'Passwords do not match. Please verify both fields.';
    }

    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const bodyPayload =
        mode === 'register'
          ? {
              name: name.trim(),
              email: email.trim().toLowerCase(),
              password,
            }
          : {
              email: email.trim().toLowerCase(),
              password,
            };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        let message = 'Authentication failed. Please check your details and try again.';
        if (typeof data?.detail === 'string') {
          message = data.detail;
        } else if (Array.isArray(data?.detail) && data.detail.length > 0) {
          message = data.detail[0]?.msg || message;
        }
        setError(message);
        setSubmitting(false);
        return;
      }

      if (data?.token && data?.user) {
        onAuthSuccess?.(data);
        onClose?.();
      } else {
        setError('Unexpected response from authentication server.');
      }
    } catch {
      setError('Unable to reach the authentication server. Verify the backend API is running.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="auth-modal-backdrop"
      onClick={() => !submitting && onClose?.()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-heading"
    >
      <div className="auth-modal-card" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="auth-modal-header">
          <div className="auth-modal-brand">
            <div className="auth-modal-shield">
              <ShieldCheck size={17} />
            </div>
            <div>
              <h2 id="auth-modal-heading" className="auth-modal-title">
                {mode === 'login' ? 'Sign In to StockSense' : 'Create StockSense Account'}
              </h2>
              <p className="auth-modal-subtitle">
                {mode === 'login'
                  ? 'Access your synced watchlist and research workspace'
                  : 'Save S&P 500 watchlists across sessions with secure JWT auth'}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="auth-modal-close"
            onClick={() => !submitting && onClose?.()}
            aria-label="Close authentication modal"
            disabled={submitting}
          >
            <X size={16} />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="auth-modal-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            className={`auth-modal-tab ${mode === 'login' ? 'active' : ''}`}
            onClick={() => switchMode('login')}
          >
            Sign In
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            className={`auth-modal-tab ${mode === 'register' ? 'active' : ''}`}
            onClick={() => switchMode('register')}
          >
            Create Account
          </button>
        </div>

        {/* Form */}
        <form className="auth-modal-form" onSubmit={handleSubmit} noValidate>
          {reasonMessage && (
            <div className="auth-modal-info">
              <CheckCircle2 size={15} />
              <span>{reasonMessage}</span>
            </div>
          )}

          {error && (
            <div className="auth-modal-error" role="alert">
              <AlertCircle size={15} />
              <span>{error}</span>
            </div>
          )}

          {mode === 'register' && (
            <div className="auth-field-group">
              <label htmlFor="auth-name" className="auth-field-label">
                Full Name
              </label>
              <div className="auth-input-wrap">
                <User size={15} className="auth-input-icon" />
                <input
                  id="auth-name"
                  type="text"
                  className="auth-input"
                  placeholder="Alex Mercer"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                  disabled={submitting}
                  required
                />
              </div>
            </div>
          )}

          <div className="auth-field-group">
            <label htmlFor="auth-email" className="auth-field-label">
              Email Address
            </label>
            <div className="auth-input-wrap">
              <Mail size={15} className="auth-input-icon" />
              <input
                id="auth-email"
                type="email"
                className="auth-input"
                placeholder="researcher@firm.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                disabled={submitting}
                required
              />
            </div>
          </div>

          <div className="auth-field-group">
            <label htmlFor="auth-password" className="auth-field-label">
              Password
              {mode === 'register' && (
                <span className="auth-field-hint font-mono">Min. 8 chars</span>
              )}
            </label>
            <div className="auth-input-wrap">
              <Lock size={15} className="auth-input-icon" />
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                className="auth-input auth-input-pw"
                placeholder="Enter password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                disabled={submitting}
                required
              />
              <button
                type="button"
                className="auth-pw-toggle"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                tabIndex={-1}
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          {mode === 'register' && (
            <div className="auth-field-group">
              <label htmlFor="auth-confirm-password" className="auth-field-label">
                Confirm Password
              </label>
              <div className="auth-input-wrap">
                <Lock size={15} className="auth-input-icon" />
                <input
                  id="auth-confirm-password"
                  type={showConfirmPassword ? 'text' : 'password'}
                  className="auth-input auth-input-pw"
                  placeholder="Re-enter password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  disabled={submitting}
                  required
                />
                <button
                  type="button"
                  className="auth-pw-toggle"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={showConfirmPassword ? 'Hide confirmation password' : 'Show confirmation password'}
                  tabIndex={-1}
                >
                  {showConfirmPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>
          )}

          <button type="submit" className="auth-submit-btn" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 size={16} className="spin" />
                <span>{mode === 'login' ? 'Signing In...' : 'Creating Account...'}</span>
              </>
            ) : (
              <>
                <span>{mode === 'login' ? 'Sign In' : 'Create Account'}</span>
                <ArrowRight size={15} />
              </>
            )}
          </button>

          <p className="auth-modal-footer-note">
            Passwords are secured with Argon2id hashing. Public market research, stock comparison, and LSTM benchmarks remain open without login.
          </p>
        </form>
      </div>
    </div>
  );
}

export default function AuthModal({ isOpen, initialMode = 'login', ...props }) {
  if (!isOpen) return null;
  return <AuthModalContent key={initialMode} initialMode={initialMode} {...props} />;
}
