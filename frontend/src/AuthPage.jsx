import React, { useState } from 'react';
import { User, Mail, Lock, Eye, EyeOff, ArrowRight, Sparkles, CheckCircle2, ShieldCheck } from 'lucide-react';

export default function AuthPage({ initialMode = 'login', onAuthSuccess, onNavigate }) {
  const [isSignUp, setIsSignUp] = useState(initialMode === 'signup');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    if (isSignUp) {
      if (!name.trim()) {
        setErrorMessage('Please enter your full name.');
        return;
      }
      if (password.length < 6) {
        setErrorMessage('Password must be at least 6 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMessage('Passwords do not match. Please verify.');
        return;
      }
    }

    setLoading(true);
    const endpoint = isSignUp ? '/api/auth/signup' : '/api/auth/login';
    const payload = isSignUp
      ? { name: name.trim(), email: email.trim(), password }
      : { email: email.trim(), password };

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Authentication failed. Please check your credentials.');
      }

      setSuccessMessage(isSignUp ? 'Account created successfully! Welcome to OOTD.' : 'Welcome back!');
      if (data.token) {
        localStorage.setItem('ootd_auth_token', data.token);
      }
      
      setTimeout(() => {
        if (onAuthSuccess) {
          onAuthSuccess(data.user, data.token);
        } else if (onNavigate) {
          onNavigate('studio');
        }
      }, 500);

    } catch (err) {
      setErrorMessage(err.message || 'Network error connecting to auth server.');
    } finally {
      setLoading(false);
    }
  };

  const fillDemoAccount = () => {
    setIsSignUp(false);
    setEmail('shopper@ootd.ai');
    setPassword('style123');
    setErrorMessage('');
  };

  return (
    <main className="auth-page-container">
      <div className="auth-card-wrapper">
        {/* Top Tag */}
        <div className="auth-brand-kicker">
          <span className="auth-kicker-dot"></span>
          <span>{isSignUp ? 'New Member Registration' : 'Member Sign In'}</span>
          <span className="auth-kicker-badge">OOTD Account</span>
        </div>

        {/* Card Body */}
        <div className="auth-card">
          <div className="auth-header">
            <h1 className="auth-title">
              {isSignUp ? 'Create your style profile' : 'Welcome back to OOTD'}
            </h1>
            <p className="auth-subtitle">
              {isSignUp
                ? 'Save your virtual try-on looks, sync wardrobe pieces, and get personalized advice.'
                : 'Sign in to access your saved fits, wardrobe items, and custom stylist notes.'}
            </p>
          </div>

          {/* Mode Switcher Tabs */}
          <div className="auth-tabs">
            <button
              type="button"
              className={`auth-tab ${!isSignUp ? 'is-active' : ''}`}
              onClick={() => {
                setIsSignUp(false);
                setErrorMessage('');
                setSuccessMessage('');
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              className={`auth-tab ${isSignUp ? 'is-active' : ''}`}
              onClick={() => {
                setIsSignUp(true);
                setErrorMessage('');
                setSuccessMessage('');
              }}
            >
              Create Account
            </button>
          </div>

          {/* Alerts */}
          {errorMessage && (
            <div className="auth-alert error">
              <span>{errorMessage}</span>
            </div>
          )}
          {successMessage && (
            <div className="auth-alert success">
              <CheckCircle2 size={16} />
              <span>{successMessage}</span>
            </div>
          )}

          {/* Form */}
          <form className="auth-form" onSubmit={handleSubmit}>
            {isSignUp && (
              <div className="auth-field">
                <label htmlFor="auth-name">Full Name</label>
                <div className="auth-input-wrap">
                  <User size={16} className="auth-field-icon" />
                  <input
                    id="auth-name"
                    type="text"
                    required
                    placeholder="e.g. Alex Morgan"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                  />
                </div>
              </div>
            )}

            <div className="auth-field">
              <label htmlFor="auth-email">Email Address</label>
              <div className="auth-input-wrap">
                <Mail size={16} className="auth-field-icon" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  placeholder="name@domain.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                />
              </div>
            </div>

            <div className="auth-field">
              <label htmlFor="auth-password">Password</label>
              <div className="auth-input-wrap">
                <Lock size={16} className="auth-field-icon" />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  placeholder={isSignUp ? 'Minimum 6 characters' : 'Enter your password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={isSignUp ? 'new-password' : 'current-password'}
                />
                <button
                  type="button"
                  className="auth-password-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {isSignUp && (
              <div className="auth-field">
                <label htmlFor="auth-confirm-password">Confirm Password</label>
                <div className="auth-input-wrap">
                  <ShieldCheck size={16} className="auth-field-icon" />
                  <input
                    id="auth-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    placeholder="Re-enter your password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    autoComplete="new-password"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              className="btn-ink auth-submit-btn"
              disabled={loading}
            >
              {loading && <span className="spinner"></span>}
              <span>{isSignUp ? 'Create My Account' : 'Sign In to OOTD'}</span>
              <ArrowRight size={16} />
            </button>
          </form>

          {/* Quick Demo Fill */}
          <div className="auth-demo-divider">
            <span>or explore with demo</span>
          </div>

          <div className="auth-demo-actions">
            <button
              type="button"
              className="btn-demo-quickfill"
              onClick={fillDemoAccount}
            >
              <Sparkles size={14} />
              <span>Fill Quick Demo Account</span>
            </button>
            <button
              type="button"
              className="btn-guest-continue"
              onClick={() => onNavigate && onNavigate('studio')}
            >
              <span>Continue as Guest →</span>
            </button>
          </div>

          <div className="auth-privacy-note">
            <p>100% on-device virtual try-on · Your fitting photos remain private</p>
          </div>
        </div>
      </div>
    </main>
  );
}
