import { Prisma } from '@prisma/client';
import { prisma } from '../utils/prisma.js';
import { httpError, serialize } from '../utils/helpers.js';
import type { AuthUser } from '../types/express/index.js';
import { listAuditLogs } from './audit.service.js';

function num(d: Prisma.Decimal | number | null | undefined): number {
  if (d == null) return 0;
  if (typeof d === 'number') return d;
  return d.toNumber();
}

function parseDate(raw: unknown, label: string): Date | undefined {
  if (raw == null || raw === '') return undefined;
  const d = new Date(String(raw));
  if (Number.isNaN(d.getTime())) throw httpError(400, `Invalid ${label} date`);
  return d;
}

/** Portfolio holdings table + totals */
export async function portfolioHoldings(actor: AuthUser, portfolioId?: string) {
  if (!portfolioId) throw httpError(400, 'portfolio_id is required');

  const portfolio = await prisma.portfolio.findFirst({
    where: { id: portfolioId, organisationId: actor.organisationId }
  });
  if (!portfolio) throw httpError(404, 'Portfolio not found');

  const holdings = await prisma.holding.findMany({
    where: { organisationId: actor.organisationId, portfolioId },
    include: {
      asset: {
        select: { id: true, code: true, name: true, assetClass: true, currency: true }
      }
    },
    orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }]
  });

  const rows = holdings.map((h) => ({
    holding_id: h.id,
    asset_code: h.asset.code,
    asset_name: h.asset.name,
    asset_class: h.asset.assetClass,
    quantity: num(h.quantity),
    average_cost: num(h.averageCost),
    total_cost: num(h.totalCost),
    currency: h.currency,
    status: h.status
  }));

  const totals = {
    quantity: rows.reduce((s, r) => s + r.quantity, 0),
    total_cost: Math.round(rows.reduce((s, r) => s + r.total_cost, 0) * 100) / 100,
    holding_count: rows.length,
    active_count: rows.filter((r) => r.status === 'active').length
  };

  return serialize({
    portfolio: {
      id: portfolio.id,
      code: portfolio.code,
      name: portfolio.name,
      base_currency: portfolio.baseCurrency,
      status: portfolio.status
    },
    holdings: rows,
    totals,
    calculation_notes: [
      'total_cost = Holding.totalCost (weighted-average cost basis)',
      'average_cost = Holding.averageCost'
    ]
  });
}

/** Fund summary: outstanding units, latest NAV, unit holder count */
export async function fundSummary(actor: AuthUser, fundId?: string) {
  if (!fundId) throw httpError(400, 'fund_id is required');

  const fund = await prisma.fund.findFirst({
    where: { id: fundId, organisationId: actor.organisationId }
  });
  if (!fund) throw httpError(404, 'Fund not found');

  const [unitHolderCount, latestNav] = await Promise.all([
    prisma.unitHolder.count({
      where: { organisationId: actor.organisationId, fundId, status: 'active' }
    }),
    prisma.navRecord.findFirst({
      where: { organisationId: actor.organisationId, fundId, status: 'published' },
      orderBy: [{ asOfDate: 'desc' }, { updatedAt: 'desc' }]
    })
  ]);

  return serialize({
    fund: {
      id: fund.id,
      code: fund.code,
      name: fund.name,
      base_currency: fund.baseCurrency,
      status: fund.status,
      outstanding_units: num(fund.outstandingUnits)
    },
    outstanding_units: num(fund.outstandingUnits),
    unit_holder_count: unitHolderCount,
    latest_nav: latestNav
      ? {
          id: latestNav.id,
          as_of: latestNav.asOfDate.toISOString().slice(0, 10),
          net_asset_value: num(latestNav.netAssetValue),
          nav_per_unit: num(latestNav.navPerUnit),
          outstanding_units: num(latestNav.outstandingUnits),
          status: latestNav.status
        }
      : null,
    calculation_notes: [
      'outstanding_units from Fund.outstandingUnits',
      'latest_nav = most recent published NavRecord for fund',
      'unit_holder_count = UnitHolder where status=active for fund'
    ]
  });
}

/** Investor statement: unit holders, ledger entries in range, posted sub/red */
export async function investorStatement(
  actor: AuthUser,
  opts: { investor_id?: string; from?: string; to?: string }
) {
  if (!opts.investor_id) throw httpError(400, 'investor_id is required');

  const investor = await prisma.investor.findFirst({
    where: { id: opts.investor_id, organisationId: actor.organisationId }
  });
  if (!investor) throw httpError(404, 'Investor not found');

  const from = parseDate(opts.from, 'from');
  const to = parseDate(opts.to, 'to');
  if (to) {
    // inclusive end-of-day
    to.setHours(23, 59, 59, 999);
  }

  const unitHolders = await prisma.unitHolder.findMany({
    where: { organisationId: actor.organisationId, investorId: investor.id },
    include: { fund: { select: { id: true, code: true, name: true } } },
    orderBy: { accountNumber: 'asc' }
  });

  const uhIds = unitHolders.map((u) => u.id);

  const dateFilter: Prisma.DateTimeFilter | undefined =
    from || to
      ? {
          ...(from ? { gte: from } : {}),
          ...(to ? { lte: to } : {})
        }
      : undefined;

  const [ledgerEntries, subscriptions, redemptions] = await Promise.all([
    uhIds.length
      ? prisma.investorLedgerEntry.findMany({
          where: {
            organisationId: actor.organisationId,
            unitHolderId: { in: uhIds },
            ...(dateFilter ? { entryDate: dateFilter } : {})
          },
          orderBy: [{ entryDate: 'asc' }, { createdAt: 'asc' }],
          take: 500
        })
      : Promise.resolve([]),
    prisma.subscription.findMany({
      where: {
        organisationId: actor.organisationId,
        status: 'posted',
        unitHolderId: { in: uhIds.length ? uhIds : ['__none__'] },
        ...(dateFilter ? { dealingDate: dateFilter } : {})
      },
      orderBy: { dealingDate: 'asc' },
      take: 200
    }),
    prisma.redemption.findMany({
      where: {
        organisationId: actor.organisationId,
        status: 'posted',
        unitHolderId: { in: uhIds.length ? uhIds : ['__none__'] },
        ...(dateFilter ? { dealingDate: dateFilter } : {})
      },
      orderBy: { dealingDate: 'asc' },
      take: 200
    })
  ]);

  return serialize({
    investor: {
      id: investor.id,
      code: investor.code,
      full_name: investor.fullName,
      type: investor.type,
      status: investor.status
    },
    period: {
      from: opts.from || null,
      to: opts.to || null
    },
    unit_holders: unitHolders.map((uh) => ({
      id: uh.id,
      account_number: uh.accountNumber,
      fund_code: uh.fund.code,
      fund_name: uh.fund.name,
      unit_balance: num(uh.unitBalance),
      status: uh.status
    })),
    ledger_entries: ledgerEntries,
    subscriptions_posted: subscriptions,
    redemptions_posted: redemptions,
    calculation_notes: [
      'Ledger entries filtered by entryDate in [from, to] when provided',
      'Subscriptions/redemptions: status=posted for investor unit holders in date range'
    ]
  });
}

/** Audit rows for date range / module */
export async function auditReport(
  actor: AuthUser,
  opts: { from?: string; to?: string; module?: string }
) {
  const from = parseDate(opts.from, 'from');
  const to = parseDate(opts.to, 'to');
  if (to) to.setHours(23, 59, 59, 999);

  const rows = await listAuditLogs(actor.organisationId, {
    limit: 500,
    module: opts.module,
    from,
    to
  });

  return serialize({
    period: { from: opts.from || null, to: opts.to || null },
    module: opts.module || null,
    rows,
    calculation_notes: ['Reuses audit.service.listAuditLogs with optional date and module filters']
  });
}

type CsvRow = Record<string, string | number | null | undefined>;

function toCsv(headers: string[], rows: CsvRow[]): string {
  const esc = (v: string | number | null | undefined) => {
    if (v == null) return '';
    const s = String(v);
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const lines = [headers.join(',')];
  for (const row of rows) {
    lines.push(headers.map((h) => esc(row[h])).join(','));
  }
  return lines.join('\r\n') + '\r\n';
}

/** Build CSV for supported report types */
export async function exportCsv(
  actor: AuthUser,
  type: string | undefined,
  query: Record<string, string | undefined>
): Promise<{ filename: string; body: string }> {
  if (!type) throw httpError(400, 'type is required');

  switch (type) {
    case 'portfolio-holdings': {
      const data = (await portfolioHoldings(actor, query.portfolio_id)) as any;
      const headers = [
        'asset_code',
        'asset_name',
        'asset_class',
        'quantity',
        'average_cost',
        'total_cost',
        'currency',
        'status'
      ];
      const rows = (data.holdings || []) as CsvRow[];
      return {
        filename: `portfolio-holdings-${data.portfolio?.code || 'export'}.csv`,
        body: toCsv(headers, rows)
      };
    }
    case 'fund-summary': {
      const data = (await fundSummary(actor, query.fund_id)) as any;
      const headers = [
        'fund_code',
        'fund_name',
        'outstanding_units',
        'unit_holder_count',
        'nav_as_of',
        'net_asset_value',
        'nav_per_unit'
      ];
      const rows: CsvRow[] = [
        {
          fund_code: data.fund?.code,
          fund_name: data.fund?.name,
          outstanding_units: data.outstanding_units,
          unit_holder_count: data.unit_holder_count,
          nav_as_of: data.latest_nav?.as_of ?? '',
          net_asset_value: data.latest_nav?.net_asset_value ?? '',
          nav_per_unit: data.latest_nav?.nav_per_unit ?? ''
        }
      ];
      return {
        filename: `fund-summary-${data.fund?.code || 'export'}.csv`,
        body: toCsv(headers, rows)
      };
    }
    case 'investor-statement': {
      const data = (await investorStatement(actor, {
        investor_id: query.investor_id,
        from: query.from,
        to: query.to
      })) as any;
      const headers = [
        'entry_date',
        'entry_type',
        'source_type',
        'source_id',
        'units_delta',
        'amount_delta',
        'balance_units_after',
        'memo'
      ];
      const rows = ((data.ledger_entries || []) as any[]).map((e) => ({
        entry_date: e.entry_date ? String(e.entry_date).slice(0, 10) : '',
        entry_type: e.entry_type,
        source_type: e.source_type,
        source_id: e.source_id,
        units_delta: e.units_delta,
        amount_delta: e.amount_delta,
        balance_units_after: e.balance_units_after,
        memo: e.memo
      }));
      return {
        filename: `investor-statement-${data.investor?.code || 'export'}.csv`,
        body: toCsv(headers, rows)
      };
    }
    case 'audit': {
      const data = (await auditReport(actor, {
        from: query.from,
        to: query.to,
        module: query.module
      })) as any;
      const headers = [
        'created_at',
        'module',
        'action',
        'entity_type',
        'entity_id',
        'summary',
        'user_id'
      ];
      const rows = ((data.rows || []) as any[]).map((r) => ({
        created_at: r.created_at,
        module: r.module,
        action: r.action,
        entity_type: r.entity_type,
        entity_id: r.entity_id,
        summary: r.summary,
        user_id: r.user_id
      }));
      return {
        filename: 'audit-export.csv',
        body: toCsv(headers, rows)
      };
    }
    default:
      throw httpError(
        400,
        'Unsupported export type. Use portfolio-holdings | fund-summary | investor-statement | audit'
      );
  }
}
