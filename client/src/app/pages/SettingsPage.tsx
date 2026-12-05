import React from 'react';
import { useAuth } from '../context/AuthContext';

export const SettingsPage: React.FC = () => {
  const { organisation, user } = useAuth();

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      <div>
        <h1 className="display" style={{ margin: 0, fontSize: '2rem' }}>
          Settings
        </h1>
        <p style={{ margin: '0.35rem 0 0', color: 'var(--ink-muted)' }}>
          Organisation profile (read-only from session /auth/me). Editable org settings deferred.
        </p>
      </div>

      <div className="card-surface" style={{ padding: '1.25rem', maxWidth: 560 }}>
        <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>Organisation</h2>
        {!organisation ? (
          <p style={{ color: 'var(--ink-muted)', margin: 0 }}>No organisation on session.</p>
        ) : (
          <dl
            style={{
              display: 'grid',
              gridTemplateColumns: '140px 1fr',
              gap: '0.55rem 1rem',
              margin: 0
            }}
          >
            <dt style={{ color: 'var(--ink-muted)' }}>Name</dt>
            <dd style={{ margin: 0 }}>{organisation.name || '—'}</dd>
            <dt style={{ color: 'var(--ink-muted)' }}>Code</dt>
            <dd style={{ margin: 0 }}>{organisation.code || '—'}</dd>
            <dt style={{ color: 'var(--ink-muted)' }}>Id</dt>
            <dd style={{ margin: 0, fontSize: '0.85rem' }}>{organisation.id || '—'}</dd>
            {organisation.base_currency ? (
              <>
                <dt style={{ color: 'var(--ink-muted)' }}>Base currency</dt>
                <dd style={{ margin: 0 }}>{organisation.base_currency}</dd>
              </>
            ) : null}
            {organisation.status ? (
              <>
                <dt style={{ color: 'var(--ink-muted)' }}>Status</dt>
                <dd style={{ margin: 0 }}>{organisation.status}</dd>
              </>
            ) : null}
          </dl>
        )}
      </div>

      <div className="card-surface" style={{ padding: '1.25rem', maxWidth: 560 }}>
        <h2 style={{ marginTop: 0, fontSize: '1.05rem' }}>Signed-in user</h2>
        <dl
          style={{
            display: 'grid',
            gridTemplateColumns: '140px 1fr',
            gap: '0.55rem 1rem',
            margin: 0
          }}
        >
          <dt style={{ color: 'var(--ink-muted)' }}>Name</dt>
          <dd style={{ margin: 0 }}>{user?.full_name || '—'}</dd>
          <dt style={{ color: 'var(--ink-muted)' }}>Username</dt>
          <dd style={{ margin: 0 }}>{user?.username || '—'}</dd>
          <dt style={{ color: 'var(--ink-muted)' }}>Role</dt>
          <dd style={{ margin: 0 }}>{user?.role || '—'}</dd>
        </dl>
      </div>
    </div>
  );
};
