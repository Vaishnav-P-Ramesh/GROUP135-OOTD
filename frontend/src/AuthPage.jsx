import React, { useState } from 'react';
import { User, Mail, Lock, Eye, EyeOff, ArrowRight, Sparkles, CheckCircle2, ShieldCheck, Database, Settings } from 'lucide-react';
import { supabase, isSupabaseConfigured } from './supabaseClient';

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

  // Supabase connection configuration panel toggle
  const [showConfig, setShowConfig] = useState(false);
  const [customSupabaseUrl, setCustomSupabaseUrl] = useState(() => localStorage.getItem('ootd_supabase_url') || '');
  const [customSupabaseKey, setCustomSupabaseKey] = useState(() => localStorage.getItem('ootd_supabase_key') || '');
  const [configSaved, setConfigSaved] = useState(false);

  const handleSaveConfig = (e) => {
    e.preventDefault();
    if (customSupabaseUrl.trim() && customSupabaseKey.trim()) {
      localStorage.setItem('ootd_supabase_url', customSupabaseUrl.trim());
      localStorage.setItem('ootd_supabase_key', customSupabaseKey.trim());
    } else {
      localStorage.removeItem('ootd_supabase_url');
      localStorage.removeItem('ootd_supabase_key');
    }
    setConfigSaved(true);
    setTimeout(() => {
      window.location.reload();
    }, 600);
  };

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

    try {
      // 1. If Supabase client is configured, authenticate directly with Supabase
      if (isSupabaseConfigured && supabase) {
        if (isSignUp) {
          const { data, error } = await supabase.auth.signUp({
            email: email.trim(),
            password: password,
            options: {
              data: { name: name.trim() }
            }
          });

          if (error) throw error;

          const userObj = {
            id: data.user?.id || 'supabase-user',
            name: name.trim(),
            email: email.trim()
          };

          const token = data.session?.access_token || 'supabase-session';
          localStorage.setItem('ootd_auth_token', token);
          setSuccessMessage('Supabase registration successful! Welcome to OOTD.');
          
          setTimeout(() => {
            if (onAuthSuccess) onAuthSuccess(userObj, token);
            else if (onNavigate) onNavigate('studio');
          }, 500);
          return;
        } else {
          const { data, error } = await supabase.auth.signInWithPassword({
            email: email.trim(),
            password: password
          });

          if (error) throw error;

          const userName = data.user?.user_metadata?.name || email.trim().split('@')[0];
          const userObj = {
            id: data.user.id,
            name: userName,
            email: data.user.email
          };

          const token = data.session.access_token;
          localStorage.setItem('ootd_auth_token', token);
          setSuccessMessage('Supabase sign in successful! Welcome back.');

          setTimeout(() => {
            if (onAuthSuccess) onAuthSuccess(userObj, token);
            else if (onNavigate) onNavigate('studio');
          }, 500);
          return;
        }
      }

      // 2. Otherwise communicate through the backend API
      const endpoint = isSignUp ? '/api/auth/signup' : '/api/auth/login';
      const payload = isSignUp
        ? { name: name.trim(), email: email.trim(), password }
        : { email: email.trim(), password };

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
      setErrorMessage(err.message || 'Authentication error.');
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

  const handleGoogleSignIn = async () => {
    setErrorMessage('');
    if (!isSupabaseConfigured || !supabase) {
      setErrorMessage('Please connect your Supabase project using the "Supabase Setup" button above to enable Google Sign-In.');
      setShowConfig(true);
      return;
    }

    try {
      setLoading(true);
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/studio`
        }
      });
      if (error) throw error;
    } catch (err) {
      setErrorMessage(err.message || 'Google sign in failed. Ensure Google provider is enabled in Supabase.');
      setLoading(false);
    }
  };

  return (
    <main className="auth-page-container">
      <div className="auth-card-wrapper">
        {/* Top Tag */}
        <div className="auth-brand-kicker">
          <span className="auth-kicker-dot"></span>
          <span>{isSignUp ? 'New Member Registration' : 'Member Sign In'}</span>
          <span className="auth-kicker-badge">
            {isSupabaseConfigured ? '⚡ Supabase Auth' : 'OOTD Database'}
          </span>
          <button
            type="button"
            className="btn-supabase-settings-toggle"
            onClick={() => setShowConfig(!showConfig)}
            title="Configure Supabase Project Credentials"
          >
            <Settings size={14} />
            <span>Supabase Setup</span>
          </button>
        </div>

        {/* Supabase Config Drawer */}
        {showConfig && (
          <div className="auth-supabase-config-card">
            <div className="config-head">
              <Database size={16} />
              <h4>Connect Your Supabase Project</h4>
            </div>
            <p className="config-hint">
              Paste your Supabase Project URL and Anon/Public API Key from your Supabase Dashboard:
            </p>
            <form onSubmit={handleSaveConfig} className="config-form">
              <div className="config-field">
                <label>Project URL</label>
                <input
                  type="url"
                  placeholder="https://xyzcompany.supabase.co"
                  value={customSupabaseUrl}
                  onChange={(e) => setCustomSupabaseUrl(e.target.value)}
                />
              </div>
              <div className="config-field">
                <label>Anon Public API Key</label>
                <input
                  type="password"
                  placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6..."
                  value={customSupabaseKey}
                  onChange={(e) => setCustomSupabaseKey(e.target.value)}
                />
              </div>
              <div className="config-actions">
                <button type="submit" className="btn-ink btn-save-config">
                  {configSaved ? '✓ Saved!' : 'Save & Connect Supabase'}
                </button>
                <button
                  type="button"
                  className="btn-cancel-config"
                  onClick={() => setShowConfig(false)}
                >
                  Close
                </button>
              </div>
            </form>
          </div>
        )}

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

          {/* Social Auth: Google One-Click Login */}
          <button
            type="button"
            className="btn-google-auth"
            onClick={handleGoogleSignIn}
            disabled={loading}
          >
            <svg className="google-icon" viewBox="0 0 24 24" width="18" height="18">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
              />
            </svg>
            <span>Continue with Google</span>
          </button>

          <div className="auth-or-divider">
            <span>or use email</span>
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
