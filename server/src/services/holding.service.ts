import { Prisma } from '@prisma/client';
import { prisma } from '../utils/prisma.js';
import { httpError, serialize, shortId } from '../utils/helpers.js';
import type { AuthUser } from '../types/express/index.js';

type DbClient = Prisma.TransactionClient | typeof prisma;

const holdingInclude = {
  portfolio: { select: { id: true, code: true, name: true, status: true } },
  asset: { select: { id: true, code: true, name: true, assetClass: true, currency: true } }
} as const;

async function loadHolding(organisationId: string, id: string) {
  const row = await prisma.holding.findFirst({
    where: { id, organisationId },
    include: holdingInclude
  });
  if (!row) throw httpError(404, 'Holding not found');
  return row;
}

export async function listHoldings(
  actor: AuthUser,
  opts?: { portfolio_id?: string; asset_id?: string; q?: string }
) {
  const q = opts?.q?.trim();
  const rows = await prisma.holding.findMany({
    where: {
      organisationId: actor.organisationId,
      ...(opts?.portfolio_id ? { portfolioId: opts.portfolio_id } : {}),
      ...(opts?.asset_id ? { assetId: opts.asset_id } : {}),
      ...(q
        ? {
            OR: [
              { currency: { contains: q } },
              { portfolio: { code: { contains: q } } },
              { portfolio: { name: { contains: q } } },
              { asset: { code: { contains: q } } },
              { asset: { name: { contains: q } } }
            ]
          }
        : {})
    },
    include: holdingInclude,
    orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }],
    take: 100
  });
  return serialize(rows);
}

export async function getHolding(actor: AuthUser, id: string) {
  return serialize(await loadHolding(actor.organisationId, id));
}

export type BuyHoldingResult = {
  holdingId: string;
  quantity: Prisma.Decimal;
  averageCost: Prisma.Decimal;
  totalCost: Prisma.Decimal;
};

export type SaleHoldingResult = {
  holdingId: string;
  quantity: Prisma.Decimal;
  averageCost: Prisma.Decimal;
  totalCost: Prisma.Decimal;
  costReleased: Prisma.Decimal;
  realisedGainLoss: Prisma.Decimal;
  status: string;
};

/** Weighted-average buy: newQty = old + qty; newTotal = oldTotal + netAmount; avg = total/qty */
export async function upsertHoldingOnBuy(
  db: DbClient,
  params: {
    organisationId: string;
    portfolioId: string;
    assetId: string;
    quantity: Prisma.Decimal;
    netAmount: Prisma.Decimal;
    currency: string;
    actorId: string;
  }
): Promise<BuyHoldingResult> {
  const existing = await db.holding.findFirst({
    where: {
      organisationId: params.organisationId,
      portfolioId: params.portfolioId,
      assetId: params.assetId
    }
  });

  const qty = new Prisma.Decimal(params.quantity);
  const net = new Prisma.Decimal(params.netAmount);

  if (!existing) {
    const created = await db.holding.create({
      data: {
        id: shortId('hld'),
        organisationId: params.organisationId,
        portfolioId: params.portfolioId,
        assetId: params.assetId,
        quantity: qty,
        totalCost: net.toDecimalPlaces(2),
        averageCost: qty.isZero() ? new Prisma.Decimal(0) : net.div(qty).toDecimalPlaces(6),
        currency: params.currency || 'NGN',
        status: 'active',
        createdById: params.actorId
      }
    });
    return {
      holdingId: created.id,
      quantity: created.quantity,
      averageCost: created.averageCost,
      totalCost: created.totalCost
    };
  }

  const newQty = existing.quantity.add(qty);
  const newTotal = existing.totalCost.add(net).toDecimalPlaces(2);
  const newAvg = newQty.isZero() ? new Prisma.Decimal(0) : newTotal.div(newQty).toDecimalPlaces(6);

  const updated = await db.holding.update({
    where: { id: existing.id },
    data: {
      quantity: newQty,
      totalCost: newTotal,
      averageCost: newAvg,
      status: 'active',
      currency: params.currency || existing.currency
    }
  });

  return {
    holdingId: updated.id,
    quantity: updated.quantity,
    averageCost: updated.averageCost,
    totalCost: updated.totalCost
  };
}

/** Sell against holding; returns costReleased and realisedGainLoss = netProceeds - costReleased */
export async function applySale(
  db: DbClient,
  params: {
    organisationId: string;
    portfolioId: string;
    assetId: string;
    quantity: Prisma.Decimal;
    netProceeds: Prisma.Decimal;
  }
): Promise<SaleHoldingResult> {
  const existing = await db.holding.findFirst({
    where: {
      organisationId: params.organisationId,
      portfolioId: params.portfolioId,
      assetId: params.assetId
    }
  });
  if (!existing) throw httpError(400, 'No holding available for this portfolio/asset');

  const qty = new Prisma.Decimal(params.quantity);
  if (qty.greaterThan(existing.quantity)) {
    throw httpError(400, 'Sell quantity exceeds holding quantity');
  }

  const costReleased = existing.averageCost.mul(qty).toDecimalPlaces(2);
  const realisedGainLoss = new Prisma.Decimal(params.netProceeds).sub(costReleased).toDecimalPlaces(2);
  const newQty = existing.quantity.sub(qty);
  const closed = newQty.isZero();
  const newTotal = closed
    ? new Prisma.Decimal(0)
    : existing.totalCost.sub(costReleased).toDecimalPlaces(2);
  const newAvg = closed ? new Prisma.Decimal(0) : existing.averageCost;

  // Conditional update prevents oversell under concurrent posts
  const claimed = await db.holding.updateMany({
    where: { id: existing.id, quantity: { gte: qty } },
    data: {
      quantity: newQty,
      totalCost: newTotal,
      averageCost: newAvg,
      status: closed ? 'closed' : 'active'
    }
  });
  if (claimed.count === 0) {
    throw httpError(400, 'Insufficient quantity (concurrent sale)');
  }

  return {
    holdingId: existing.id,
    quantity: newQty,
    averageCost: newAvg,
    totalCost: newTotal,
    costReleased,
    realisedGainLoss,
    status: closed ? 'closed' : 'active'
  };
}
