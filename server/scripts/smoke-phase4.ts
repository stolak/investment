const API = 'http://localhost:5010/api/v1';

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

  let funds = await req('/funds', {}, adminToken);
  let portfolios = await req('/portfolios', {}, adminToken);
  let assets = await req('/assets', {}, adminToken);
  let holdings = await req('/holdings', {}, adminToken);
  console.log('counts', {
    funds: funds.length,
    portfolios: portfolios.length,
    assets: assets.length,
    holdings: holdings.length
  });

  let fund = funds[0];
  if (!fund) {
    fund = await req(
      '/funds',
      {
        method: 'POST',
        body: JSON.stringify({ name: 'Smoke Fund', strategy: 'equity', base_currency: 'NGN' })
      },
      adminToken
    );
  }

  let portfolio =
    portfolios.find((p: any) => p.fund_id === fund.id) || portfolios[0];
  if (!portfolio) {
    portfolio = await req(
      '/portfolios',
      {
        method: 'POST',
        body: JSON.stringify({ name: 'Smoke Portfolio', fund_id: fund.id })
      },
      adminToken
    );
  } else if (!portfolio.fund_id) {
    portfolio = await req(
      `/portfolios/${portfolio.id}`,
      { method: 'PATCH', body: JSON.stringify({ fund_id: fund.id }) },
      adminToken
    );
  }

  let asset = assets[0];
  if (!asset) {
    asset = await req(
      '/assets',
      {
        method: 'POST',
        body: JSON.stringify({ name: 'Smoke Equity', asset_class: 'equity', currency: 'NGN' })
      },
      adminToken
    );
  }

  holdings = await req('/holdings', {}, adminToken);
  let holding = holdings.find(
    (h: any) => h.portfolio_id === portfolio.id && Number(h.quantity) > 0
  );

  if (!holding) {
    const txn = await req(
      '/transactions',
      {
        method: 'POST',
        body: JSON.stringify({
          portfolio_id: portfolio.id,
          asset_id: asset.id,
          fund_id: fund.id,
          txn_type: 'buy',
          trade_date: '2026-12-01',
          quantity: 100,
          price: 10,
          fees: 0
        })
      },
      acctToken
    );
    await req(`/transactions/${txn.id}/submit`, { method: 'POST', body: '{}' }, acctToken);
    await req(`/transactions/${txn.id}/approve`, { method: 'POST', body: '{}' }, adminToken);
    await req(`/transactions/${txn.id}/post`, { method: 'POST', body: '{}' }, adminToken);
    holdings = await req('/holdings', {}, adminToken);
    holding = holdings.find(
      (h: any) => h.portfolio_id === portfolio.id && Number(h.quantity) > 0
    );
    console.log('posted buy, holding qty', holding?.quantity, 'cost', holding?.total_cost);
  } else {
    console.log(
      'existing holding',
      holding.asset?.code || holding.asset_id,
      'qty',
      holding.quantity,
      'cost',
      holding.total_cost
    );
    asset = assets.find((a: any) => a.id === holding.asset_id) || asset;
  }

  fund = await req(`/funds/${fund.id}`, {}, adminToken);
  if (Number(fund.outstanding_units) <= 0) {
    let investors = await req('/investors', {}, adminToken);
    let inv = investors[0];
    if (!inv) {
      inv = await req(
        '/investors',
        {
          method: 'POST',
          body: JSON.stringify({ full_name: 'Smoke Investor', type: 'individual' })
        },
        adminToken
      );
    }
    const sub = await req(
      '/subscriptions',
      {
        method: 'POST',
        body: JSON.stringify({
          investor_id: inv.id,
          fund_id: fund.id,
          dealing_date: '2026-12-01',
          amount: 1000,
          unit_price: 10,
          fees: 0
        })
      },
      acctToken
    );
    await req(`/subscriptions/${sub.id}/submit`, { method: 'POST', body: '{}' }, acctToken);
    await req(`/subscriptions/${sub.id}/approve`, { method: 'POST', body: '{}' }, adminToken);
    await req(`/subscriptions/${sub.id}/post`, { method: 'POST', body: '{}' }, adminToken);
    fund = await req(`/funds/${fund.id}`, {}, adminToken);
    console.log('posted subscription, outstanding units', fund.outstanding_units);
  } else {
    console.log('fund units', fund.outstanding_units);
  }

  const asOf = '2026-12-05';
  const marketPrice = 12.5;
  const mp = await req(
    '/market-prices',
    {
      method: 'POST',
      body: JSON.stringify({
        asset_id: holding.asset_id || asset.id,
        as_of_date: asOf,
        price: marketPrice,
        currency: 'NGN'
      })
    },
    acctToken
  );
  console.log('market price', mp.price);

  const val = await req(
    '/valuations',
    {
      method: 'POST',
      body: JSON.stringify({ portfolio_id: portfolio.id, as_of_date: asOf })
    },
    acctToken
  );
  console.log(
    'valuation',
    val.code,
    'MV',
    val.total_market_value,
    'cost',
    val.total_cost,
    'ugl',
    val.unrealised_gain_loss
  );

  const nav = await req(
    '/nav',
    {
      method: 'POST',
      body: JSON.stringify({
        fund_id: fund.id,
        as_of_date: asOf,
        total_liabilities: 0
      })
    },
    acctToken
  );
  console.log(
    'nav draft',
    nav.code,
    'assets',
    nav.total_assets,
    'nav',
    nav.net_asset_value,
    'npu',
    nav.nav_per_unit,
    'computed',
    nav.computed_total_assets
  );

  await req(`/nav/${nav.id}/submit`, { method: 'POST', body: '{}' }, acctToken);
  await req(`/nav/${nav.id}/approve`, { method: 'POST', body: '{}' }, adminToken);
  const published = await req(`/nav/${nav.id}/publish`, { method: 'POST', body: '{}' }, adminToken);
  console.log('published', published.status, 'npu', published.nav_per_unit);

  const ups = await req(`/unit-prices?fund_id=${fund.id}`, {}, adminToken);
  console.log(
    'unit prices',
    ups.map((u: any) => ({ as_of: String(u.as_of_date).slice(0, 10), price: u.price, source: u.source }))
  );

  try {
    const nav2 = await req(
      '/nav',
      { method: 'POST', body: JSON.stringify({ fund_id: fund.id, as_of_date: asOf }) },
      acctToken
    );
    await req(`/nav/${nav2.id}/submit`, { method: 'POST', body: '{}' }, acctToken);
    await req(`/nav/${nav2.id}/approve`, { method: 'POST', body: '{}' }, adminToken);
    await req(`/nav/${nav2.id}/publish`, { method: 'POST', body: '{}' }, adminToken);
    console.log('ERROR: second publish should have failed');
  } catch (e: any) {
    console.log('second publish blocked OK:', String(e.message).slice(0, 140));
  }

  const unitLookup = await req(`/funds/${fund.id}/unit-price?date=${asOf}`, {}, adminToken);
  console.log('fund unit-price lookup', unitLookup.unit_price?.price);

  console.log('\n=== SMOKE SUMMARY ===');
  console.log(
    JSON.stringify(
      {
        market_price: marketPrice,
        total_market_value: val.total_market_value,
        total_cost: val.total_cost,
        unrealised_gain_loss: val.unrealised_gain_loss,
        nav_assets: published.total_assets,
        net_asset_value: published.net_asset_value,
        outstanding_units: published.outstanding_units,
        nav_per_unit: published.nav_per_unit,
        unit_price_history_count: ups.length
      },
      null,
      2
    )
  );
}

main().catch((e) => {
  console.error('SMOKE FAIL', e);
  process.exit(1);
});
