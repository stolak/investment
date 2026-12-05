const API = 'http://localhost:5010/api/v1';

const KEY_TO_REMOTE: Record<string, { id: string; code: string; name: string }> = {
  investment_asset: { id: 'ts-acc-1100', code: '1100', name: 'Investments (mock)' },
  cash_settlement: { id: 'ts-acc-1200', code: '1200', name: 'Cash (mock)' },
  realised_gain: { id: 'ts-acc-4100', code: '4100', name: 'Realised gain (mock)' },
  realised_loss: { id: 'ts-acc-5100', code: '5100', name: 'Realised loss (mock)' },
  investor_liability: { id: 'ts-acc-2100', code: '2100', name: 'Investor liability (mock)' },
  capital_contribution: { id: 'ts-acc-3200', code: '3200', name: 'Capital (mock)' },
  distribution_expense: { id: 'ts-acc-5200', code: '5200', name: 'Distribution expense (mock)' },
  fee_income: { id: 'ts-acc-4200', code: '4200', name: 'Fee income (mock)' }
};

async function req(path: string, opts: RequestInit = {}, token?: string) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(opts.headers as Record<string, string> | undefined)
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(API + path, { ...opts, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`${data.error || res.status} ${path} ${JSON.stringify(data)}`);
  }
  return data;
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  const adminLogin = await req('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: 'admin', password: 'Admin@123' })
  });
  const adminToken = adminLogin.token;

  const acctLogin = await req('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: 'fund_accountant', password: 'Accountant@123' })
  });
  const acctToken = acctLogin.token;
  console.log('logged in admin + fund_accountant');

  const conn = await req(
    '/integrations/connection',
    {
      method: 'PUT',
      body: JSON.stringify({
        base_url: 'http://localhost:5009/api/v1',
        username: 'ts_smoke',
        password: 'smoke-secret',
        branch_id_remote: null
      })
    },
    adminToken
  );
  if (conn.password || conn.password_enc) {
    throw new Error('password leaked in connection response');
  }
  if (!conn.password_set) throw new Error('expected password_set true');
  console.log('connection upserted', conn.status, 'mode', conn.integration_mode);

  const tested = await req('/integrations/connection/test', { method: 'POST', body: '{}' }, adminToken);
  console.log('test connection →', tested.status);
  if (tested.status !== 'connected') {
    throw new Error(`expected connected, got ${tested.status}: ${tested.last_error}`);
  }

  const remote = await req('/integrations/remote-accounts', {}, adminToken);
  console.log('remote accounts', remote.length);
  if (!Array.isArray(remote) || remote.length < 4) {
    throw new Error('expected mock remote accounts');
  }

  for (const [key, remoteAcc] of Object.entries(KEY_TO_REMOTE)) {
    await req(
      '/integrations/mappings',
      {
        method: 'PUT',
        body: JSON.stringify({
          setting_key: key,
          remote_account_id: remoteAcc.id,
          remote_account_code: remoteAcc.code,
          remote_account_name: remoteAcc.name
        })
      },
      adminToken
    );
  }
  const maps = await req('/integrations/mappings', {}, adminToken);
  console.log('mappings', maps.mappings?.length, 'keys', maps.keys?.length);

  let funds = await req('/funds', {}, adminToken);
  let portfolios = await req('/portfolios', {}, adminToken);
  let assets = await req('/assets', {}, adminToken);

  let fund = funds[0];
  if (!fund) {
    fund = await req(
      '/funds',
      {
        method: 'POST',
        body: JSON.stringify({ name: 'Phase5 Smoke Fund', strategy: 'equity' })
      },
      adminToken
    );
  }

  let portfolio = portfolios.find((p: any) => p.fund_id === fund.id) || portfolios[0];
  if (!portfolio) {
    portfolio = await req(
      '/portfolios',
      {
        method: 'POST',
        body: JSON.stringify({ name: 'Phase5 Smoke Portfolio', fund_id: fund.id })
      },
      adminToken
    );
  }

  let asset = assets[0];
  if (!asset) {
    asset = await req(
      '/assets',
      {
        method: 'POST',
        body: JSON.stringify({ name: 'Phase5 Smoke Equity', asset_class: 'equity' })
      },
      adminToken
    );
  }

  const txn = await req(
    '/transactions',
    {
      method: 'POST',
      body: JSON.stringify({
        portfolio_id: portfolio.id,
        asset_id: asset.id,
        fund_id: fund.id,
        txn_type: 'buy',
        trade_date: '2026-12-05',
        quantity: 5,
        price: 20,
        fees: 0,
        memo: 'phase5 smoke buy'
      })
    },
    acctToken
  );
  await req(`/transactions/${txn.id}/submit`, { method: 'POST', body: '{}' }, acctToken);
  await req(`/transactions/${txn.id}/approve`, { method: 'POST', body: '{}' }, adminToken);
  const posted = await req(`/transactions/${txn.id}/post`, { method: 'POST', body: '{}' }, adminToken);
  console.log('posted txn', posted.code, 'journal', posted.journal_entry_id);

  // Deferred sync (setImmediate) after transactional post — brief wait
  await sleep(400);

  let syncs = await req('/integrations/sync-records?limit=20', {}, adminToken);
  let match = syncs.find(
    (s: any) =>
      s.source_id === txn.id ||
      s.idempotency_key === `investment_transaction:${txn.id}` ||
      s.local_journal_entry_id === posted.journal_entry_id
  );

  if (!match || match.status !== 'synced') {
    console.log('sync not ready, running sync-pending…', match?.status, match?.last_error);
    await req('/integrations/sync-pending', { method: 'POST', body: JSON.stringify({ limit: 50 }) }, adminToken);
    await sleep(200);
    syncs = await req('/integrations/sync-records?limit=20', {}, adminToken);
    match = syncs.find(
      (s: any) =>
        s.source_id === txn.id ||
        s.idempotency_key === `investment_transaction:${txn.id}` ||
        s.local_journal_entry_id === posted.journal_entry_id
    );
  }

  if (!match) throw new Error('no sync record for posted transaction');
  console.log('sync record', {
    status: match.status,
    remote: match.remote_journal_id,
    entry: match.remote_entry_number,
    attempts: match.attempt_count,
    error: match.last_error
  });
  if (match.status !== 'synced') {
    throw new Error(`expected synced, got ${match.status}: ${match.last_error}`);
  }
  if (!String(match.remote_journal_id || '').startsWith('ts-je-mock-')) {
    throw new Error(`unexpected remote id ${match.remote_journal_id}`);
  }

  // Idempotent retry should remain synced
  const retried = await req(
    `/integrations/sync-records/${match.id}/retry`,
    { method: 'POST', body: '{}' },
    adminToken
  );
  if (retried.status !== 'synced') throw new Error('retry of synced record should stay synced');

  console.log('phase5 smoke OK');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
