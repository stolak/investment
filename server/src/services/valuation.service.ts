import { Prisma } from '@prisma/client';
import { prisma } from '../utils/prisma.js';
import {
  httpError,
  nextOrgCode,
  optionalDate,
  pick,
  serialize,
  shortId
} from '../utils/helpers.js';
import type { AuthUser } from '../types/express/index.js';
import { writeAudit } from './audit.service.js';
import { findLatestPriceOnOrBefore } from './market-price.service.js';

const runInclude = {
  portfolio: {
    select: {
      id: true,
      code: true,
      name: true,
      fundId: true,
      fund: { select: { id: true, code: true, name: true } }
    }
  },
  lines: {
    include: {
      asset: { select: { id: true, code: true, name: true, currency: true } },
      holding: { select: { id: true, quantity: true, averageCost: true, totalCost: true } }
    },
    orderBy: { asset: { code: 'asc' as const } }
  }
} as const;

function startOfDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

async function loadRun(organisationId: string, id: string) {
  const row = await prisma.valuationRun.findFirst({
    where: { id, organisationId },
    include: runInclude
  });
  if (!row) throw httpError(404, 'Valuation run not found');
  return row;
}

export async function listValuations(
  actor: AuthUser,
  opts?: { portfolio_id?: string; status?: string; fund_id?: string }
) {
  const rows = await prisma.valuationRun.findMany({
    where: {
      organisationId: actor.organisationId,
      ...(opts?.portfolio_id ? { portfolioId: opts.portfolio_id } : {}),
      ...(opts?.status ? { status: opts.status } : {}),
      ...(opts?.fund_id ? { portfolio: { fundId: opts.fund_id } } : {})
    },
    include: {
      portfolio: {
        select: {
          id: true,
          code: true,
          name: true,
          fundId: true,
          fund: { select: { id: true, code: true, name: true } }
        }
      },
      lines: {
        select: { id: true },
        take: 1
      }
    },
    orderBy: [{ asOfDate: 'desc' }, { createdAt: 'desc' }]
  });
  return serialize(rows);
}

export async function getValuation(actor: AuthUser, id: string) {
  return serialize(await loadRun(actor.organisationId, id));
}

/**
 * Create a valuation run and immediately compute lines from active holdings
 * using the latest MarketPrice on or before asOfDate.
 */
export async function createAndRunValuation(actor: AuthUser, body: Record<string, any>) {
  const portfolioId = String(pick(body, 'portfolio_id', 'portfolioId') || '').trim();
  if (!portfolioId) throw httpError(400, 'portfolio_id is required');

  const portfolio = await prisma.portfolio.findFirst({
    where: { id: portfolioId, organisationId: actor.organisationId }
  });
  if (!portfolio) throw httpError(400, 'Portfolio not found');

  const asOfDateRaw = optionalDate(pick(body, 'as_of_date', 'asOfDate'));
  if (!asOfDateRaw) throw httpError(400, 'as_of_date is required');
  const asOfDate = startOfDay(asOfDateRaw);

  const holdings = await prisma.holding.findMany({
    where: {
      organisationId: actor.organisationId,
      portfolioId,
      status: 'active',
      quantity: { gt: 0 }
    },
    include: { asset: { select: { id: true, code: true, name: true } } }
  });

  if (!holdings.length) {
    throw httpError(400, 'Portfolio has no active holdings to value');
  }

  const missing: string[] = [];
  const priced: Array<{
    holding: (typeof holdings)[number];
    marketPrice: Prisma.Decimal;
  }> = [];

  for (const h of holdings) {
    const mp = await findLatestPriceOnOrBefore(actor.organisationId, h.assetId, asOfDate);
    if (!mp) {
      missing.push(`${h.asset.code} (${h.asset.name})`);
      continue;
    }
    priced.push({ holding: h, marketPrice: mp.price });
  }

  if (missing.length) {
    throw httpError(
      400,
      `Missing market prices on or before ${asOfDate.toISOString().slice(0, 10)} for: ${missing.join(', ')}`,
      { missing_assets: missing }
    );
  }

  const code = await nextOrgCode(actor.organisationId, 'valuation', 'VAL');
  const runId = shortId('val');

  let totalCost = new Prisma.Decimal(0);
  let totalMarketValue = new Prisma.Decimal(0);
  const lineData: Prisma.ValuationLineCreateManyInput[] = [];

  for (const { holding: h, marketPrice } of priced) {
    const qty = h.quantity;
    const avgCost = h.averageCost;
    const holdingCost = h.totalCost;
    const marketValue = qty.mul(marketPrice).toDecimalPlaces(2);
    const unrealised = marketValue.sub(holdingCost).toDecimalPlaces(2);
    totalCost = totalCost.add(holdingCost);
    totalMarketValue = totalMarketValue.add(marketValue);
    lineData.push({
      id: shortId('vl'),
      valuationRunId: runId,
      holdingId: h.id,
      assetId: h.assetId,
      quantity: qty,
      costPrice: avgCost,
      averageCost: avgCost,
      marketPrice,
      totalCost: holdingCost,
      marketValue,
      unrealisedGainLoss: unrealised
    });
  }

  const unrealisedGainLoss = totalMarketValue.sub(totalCost).toDecimalPlaces(2);
  const now = new Date();

  try {
    await prisma.$transaction(async (tx) => {
      await tx.valuationRun.create({
        data: {
          id: runId,
          organisationId: actor.organisationId,
          portfolioId,
          code,
          asOfDate,
          status: 'completed',
          totalCost: totalCost.toDecimalPlaces(2),
          totalMarketValue: totalMarketValue.toDecimalPlaces(2),
          unrealisedGainLoss,
          createdById: actor.id,
          completedAt: now
        }
      });
      await tx.valuationLine.createMany({ data: lineData });
    });
  } catch (err: any) {
    if (err?.code === 'P2002') throw httpError(409, 'Valuation code already exists');
    throw err;
  }

  await writeAudit({
    user: actor,
    action: 'create',
    module: 'valuations',
    entityType: 'ValuationRun',
    entityId: runId,
    summary: `Completed valuation ${code} for ${portfolio.code} as of ${asOfDate.toISOString().slice(0, 10)}`
  });

  return serialize(await loadRun(actor.organisationId, runId));
}
