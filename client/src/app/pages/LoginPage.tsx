import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { alertError } from '../utils/alerts';
import { api } from '../utils/api';
import { APP_NAME, APP_TAGLINE } from '../utils/env';

type DemoAccount = {
  username: string;
  full_name: string;
  label: string;
  role: string;
};

/** Passwords for seeded demo accounts (client-side fill only when demo API is enabled). */
const DEMO_PASSWORDS: Record<string, string> = {
  admin: 'Admin@123',
  fund_accountant: 'Accountant@123',
  investment_ops: 'Ops@123',
  managing_director: 'Director@123'
};

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [demos, setDemos] = useState<DemoAccount[]>([]);

  useEffect(() => {
    let cancelled = false;
    api.auth
      .demoUsers()
      .then((res) => {
        if (!cancelled && res.accounts?.length) setDemos(res.accounts);
      })
      .catch(() => {
        if (!cancelled) setDemos([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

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

  const onDemoClick = async (account: DemoAccount) => {
    const demoPassword = DEMO_PASSWORDS[account.username];
    if (!demoPassword) {
      setUsername(account.username);
      return;
    }
    setUsername(account.username);
    setPassword(demoPassword);
    setBusy(true);
    try {
      await login(account.username, demoPassword);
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
              {demos.length
                ? 'Use your credentials, or click a demo user below.'
                : 'Use your Zigma-Alpha credentials to continue.'}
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

          {demos.length > 0 && (
            <div className="login-demo">
              <div className="login-demo__head">
                <span className="login-demo__title">Demo users</span>
                <span className="login-demo__hint">one-click sign-in</span>
              </div>
              <div className="login-demo__grid">
                {demos.map((account) => (
                  <button
                    key={account.username}
                    type="button"
                    className="login-demo__chip"
                    disabled={busy}
                    onClick={() => void onDemoClick(account)}
                  >
                    <span className="login-demo__label">{account.label}</span>
                    <span className="login-demo__meta">
                      {account.username} · {account.role}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
};
