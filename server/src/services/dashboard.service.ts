import { Prisma } from '@prisma/client';
import { prisma } from '../utils/prisma.js';
import { serialize } from '../utils/helpers.js';
import type { AuthUser } from '../types/express/index.js';

function num(d: Prisma.Decimal | number | null | undefined): number {
  if (d == null) return 0;
  if (typeof d === 'number') return d;
  return d.toNumber();
}

/**
 * Dashboard summary — all KPIs from DB with documented calculation sources.
 * No invented financial figures.
 */
export async function getSummary(actor: AuthUser) {
  const orgId = actor.organisationId;
  const calculationNotes: string[] = [];

  // ── Queues ────────────────────────────────────────────────────────────────
  const [
    pendingTxns,
    pendingSubs,
    pendingReds,
    pendingNav,
    failedSyncs,
    openCapitalCalls,
    portfolioCount,
    fundCount,
    investorCount,
    holdingsAgg,
    realisedAgg,
    holdings,
    recentTxns
  ] = await Promise.all([
    prisma.investmentTransaction.count({
      where: { organisationId: orgId, status: 'pending_approval' }
    }),
    prisma.subscription.count({
      where: { organisationId: orgId, status: 'pending_approval' }
    }),
    prisma.redemption.count({
      where: { organisationId: orgId, status: 'pending_approval' }
    }),
    prisma.navRecord.count({
      where: { organisationId: orgId, status: 'pending_approval' }
    }),
    prisma.syncRecord.count({
      where: { organisationId: orgId, status: 'failed' }
    }),
    prisma.capitalCall.count({
      where: {
        organisationId: orgId,
        status: { in: ['approved', 'processing', 'partially_paid'] }
      }
    }),
    prisma.portfolio.count({ where: { organisationId: orgId, status: 'active' } }),
    prisma.fund.count({ where: { organisationId: orgId, status: 'active' } }),
    prisma.investor.count({ where: { organisationId: orgId, status: 'active' } }),
    prisma.holding.aggregate({
      where: { organisationId: orgId, status: 'active' },
      _sum: { totalCost: true }
    }),
    prisma.investmentTransaction.aggregate({
      where: {
        organisationId: orgId,
        status: 'posted',
        realisedGainLoss: { not: null }
      },
      _sum: { realisedGainLoss: true }
    }),
    prisma.holding.findMany({
      where: { organisationId: orgId, status: 'active' },
      include: {
        asset: { select: { id: true, assetClass: true, code: true, name: true } }
      }
    }),
    prisma.investmentTransaction.findMany({
      where: { organisationId: orgId, status: 'posted' },
      include: {
        portfolio: { select: { id: true, code: true, name: true } },
        asset: { select: { id: true, code: true, name: true, assetClass: true } }
      },
      orderBy: { postedAt: 'desc' },
      take: 10
    })
  ]);

  const pendingApprovals = pendingTxns + pendingSubs + pendingReds + pendingNav;

  // ── AUM: latest published NavRecord.netAssetValue per fund ────────────────
  const publishedNavs = await prisma.navRecord.findMany({
    where: { organisationId: orgId, status: 'published' },
    orderBy: [{ fundId: 'asc' }, { asOfDate: 'desc' }, { publishedAt: 'desc' }],
    include: { fund: { select: { id: true, code: true, name: true } } }
  });

  const latestNavByFund = new Map<string, (typeof publishedNavs)[0]>();
  for (const nav of publishedNavs) {
    if (!latestNavByFund.has(nav.fundId)) latestNavByFund.set(nav.fundId, nav);
  }

  let aum = 0;
  let aumSource =
    'Sum of latest published NavRecord.netAssetValue per fund (status=published, most recent as_of_date)';
  if (latestNavByFund.size > 0) {
    for (const nav of latestNavByFund.values()) {
      aum += num(nav.netAssetValue);
    }
  } else {
    aum = num(holdingsAgg._sum.totalCost);
    aumSource =
      'Fallback: sum of Holding.totalCost where status=active (no published NavRecord found for any fund)';
    calculationNotes.push(
      'AUM fell back to sum of active holding totalCost because no published NAV records exist.'
    );
  }

  // ── Unrealised G/L: latest completed ValuationRun per portfolio ───────────
  const completedRuns = await prisma.valuationRun.findMany({
    where: { organisationId: orgId, status: 'completed' },
    orderBy: [{ portfolioId: 'asc' }, { asOfDate: 'desc' }, { completedAt: 'desc' }],
    include: {
      lines: {
        include: { asset: { select: { assetClass: true } }, holding: { select: { id: true } } }
      }
    }
  });

  const latestRunByPortfolio = new Map<string, (typeof completedRuns)[0]>();
  for (const run of completedRuns) {
    if (!latestRunByPortfolio.has(run.portfolioId)) {
      latestRunByPortfolio.set(run.portfolioId, run);
    }
  }

  let unrealised = 0;
  let unrealisedSource =
    'Sum of ValuationRun.unrealisedGainLoss for latest completed run per portfolio';
  if (latestRunByPortfolio.size > 0) {
    for (const run of latestRunByPortfolio.values()) {
      unrealised += num(run.unrealisedGainLoss);
    }
  } else {
    unrealised = 0;
    unrealisedSource =
      'No completed ValuationRun found; unrealised_gl = 0';
    calculationNotes.push('Unrealised G/L is 0 — no completed valuation runs.');
  }

  const realised = num(realisedAgg._sum.realisedGainLoss);
  const totalInvestedCost = num(holdingsAgg._sum.totalCost);

  // ── Asset allocation: prefer latest valuation marketValue by asset class ──
  const marketByHolding = new Map<string, number>();
  for (const run of latestRunByPortfolio.values()) {
    for (const line of run.lines) {
      if (line.holdingId) {
        marketByHolding.set(line.holdingId, num(line.marketValue));
      }
    }
  }

  const allocMap = new Map<string, number>();
  let usedMarket = false;
  for (const h of holdings) {
    const cls = h.asset.assetClass || 'other';
    const market = marketByHolding.get(h.id);
    let value: number;
    if (market != null) {
      value = market;
      usedMarket = true;
    } else {
      // qty * avgCost ≈ totalCost
      value = num(h.totalCost);
    }
    allocMap.set(cls, (allocMap.get(cls) || 0) + value);
  }
  if (usedMarket) {
    calculationNotes.push(
      'Asset allocation uses ValuationLine.marketValue from latest completed valuation per portfolio when available; otherwise Holding.totalCost (qty × avgCost).'
    );
  } else if (holdings.length > 0) {
    calculationNotes.push(
      'Asset allocation uses Holding.totalCost (quantity × averageCost) — no completed valuation lines matched holdings.'
    );
  }

  const assetAllocation = [...allocMap.entries()]
    .map(([name, value]) => ({ name, value: Math.round(value * 100) / 100 }))
    .sort((a, b) => b.value - a.value);

  const fundNav = [...latestNavByFund.values()].map((nav) => ({
    fund_code: nav.fund.code,
    fund_name: nav.fund.name,
    nav: num(nav.netAssetValue),
    as_of: nav.asOfDate.toISOString().slice(0, 10)
  }));

  const kpis = [
    {
      key: 'aum',
      label: 'AUM',
      value: Math.round(aum * 100) / 100,
      source: aumSource
    },
    {
      key: 'portfolio_count',
      label: 'Active Portfolios',
      value: portfolioCount,
      source: 'Count of Portfolio where status=active'
    },
    {
      key: 'fund_count',
      label: 'Active Funds',
      value: fundCount,
      source: 'Count of Fund where status=active'
    },
    {
      key: 'investor_count',
      label: 'Active Investors',
      value: investorCount,
      source: 'Count of Investor where status=active'
    },
    {
      key: 'total_invested_cost',
      label: 'Total Invested Cost',
      value: Math.round(totalInvestedCost * 100) / 100,
      source: 'Sum of Holding.totalCost where status=active'
    },
    {
      key: 'realised_gl',
      label: 'Realised G/L',
      value: Math.round(realised * 100) / 100,
      source:
        'Sum of InvestmentTransaction.realisedGainLoss where status=posted and realisedGainLoss is not null'
    },
    {
      key: 'unrealised_gl',
      label: 'Unrealised G/L',
      value: Math.round(unrealised * 100) / 100,
      source: unrealisedSource
    },
    {
      key: 'pending_approvals',
      label: 'Pending Approvals',
      value: pendingApprovals,
      source:
        'Count of pending_approval across InvestmentTransaction + Subscription + Redemption + NavRecord'
    }
  ];

  return serialize({
    kpis,
    queues: {
      pending_transactions: pendingTxns,
      pending_subscriptions: pendingSubs,
      pending_redemptions: pendingReds,
      pending_nav: pendingNav,
      failed_syncs: failedSyncs,
      open_capital_calls: openCapitalCalls
    },
    charts: {
      asset_allocation: assetAllocation,
      realised_vs_unrealised: {
        realised: Math.round(realised * 100) / 100,
        unrealised: Math.round(unrealised * 100) / 100
      },
      fund_nav: fundNav
    },
    recent_transactions: recentTxns,
    calculation_notes: calculationNotes
  });
}
