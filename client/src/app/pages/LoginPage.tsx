import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { alertError } from '../utils/alerts';
import { APP_NAME, APP_TAGLINE } from '../utils/env';

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await login(username.trim(), password);
    } catch (err: any) {
      await alertError('Login failed', err.message || 'Invalid credentials');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-shell">
      <div className="login-shell__hero">
        <div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(2.4rem, 5vw, 3.6rem)' }}>
            {APP_NAME}
          </div>
          <p style={{ maxWidth: 420, opacity: 0.9, fontSize: '1.05rem' }}>
            Institutional portfolio, fund, and investor operations for {APP_TAGLINE.toLowerCase()}.
          </p>
        </div>
      </div>

      <div className="login-shell__panel">
        <form className="login-form card-surface" onSubmit={onSubmit}>
          <div>
            <h1 className="display" style={{ margin: 0, fontSize: '2rem' }}>
              Sign in
            </h1>
            <p style={{ margin: '0.4rem 0 0', color: 'var(--ink-muted)' }}>
              Use your Zigma-Alpha credentials to continue.
            </p>
          </div>

          <label className="field">
            <span>Username</span>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              required
            />
          </label>

          <label className="field">
            <span>Password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </label>

          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>

          <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
            Seeded admin: <code>admin</code> / <code>Admin@123</code>
          </p>
        </form>
      </div>
    </div>
  );
};
