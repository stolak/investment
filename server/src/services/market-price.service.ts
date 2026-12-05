import { Prisma } from '@prisma/client';
import { prisma } from '../utils/prisma.js';
import {
  httpError,
  optionalDate,
  optionalDecimal,
  pick,
  serialize,
  shortId
} from '../utils/helpers.js';
import type { AuthUser } from '../types/express/index.js';
import { writeAudit } from './audit.service.js';

const priceInclude = {
  asset: { select: { id: true, code: true, name: true, currency: true, assetClass: true } }
} as const;

function startOfDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

export async function listMarketPrices(
  actor: AuthUser,
  opts?: { asset_id?: string; from?: string; to?: string }
) {
  const from = opts?.from ? optionalDate(opts.from) : undefined;
  const to = opts?.to ? optionalDate(opts.to) : undefined;
  const rows = await prisma.marketPrice.findMany({
    where: {
      organisationId: actor.organisationId,
      ...(opts?.asset_id ? { assetId: opts.asset_id } : {}),
      ...(from || to
        ? {
            asOfDate: {
              ...(from ? { gte: startOfDay(from) } : {}),
              ...(to ? { lte: startOfDay(to) } : {})
            }
          }
        : {})
    },
    include: priceInclude,
    orderBy: [{ asOfDate: 'desc' }, { asset: { code: 'asc' } }]
  });
  return serialize(rows);
}

export async function upsertMarketPrice(actor: AuthUser, body: Record<string, any>) {
  const assetId = String(pick(body, 'asset_id', 'assetId') || '').trim();
  if (!assetId) throw httpError(400, 'asset_id is required');

  const asset = await prisma.asset.findFirst({
    where: { id: assetId, organisationId: actor.organisationId }
  });
  if (!asset) throw httpError(400, 'Asset not found');

  const asOfDateRaw = optionalDate(pick(body, 'as_of_date', 'asOfDate'));
  if (!asOfDateRaw) throw httpError(400, 'as_of_date is required');
  const asOfDate = startOfDay(asOfDateRaw);

  const price = optionalDecimal(pick(body, 'price'));
  if (price == null || price.lessThanOrEqualTo(0)) {
    throw httpError(400, 'price must be a positive number');
  }

  const currency = String(pick(body, 'currency') ?? asset.currency ?? 'NGN') || 'NGN';
  const source = String(pick(body, 'source') || 'manual').toLowerCase();
  if (!['manual', 'import'].includes(source)) {
    throw httpError(400, 'source must be manual or import');
  }
  const notes = (pick(body, 'notes') as string) || null;

  const existing = await prisma.marketPrice.findFirst({
    where: {
      organisationId: actor.organisationId,
      assetId,
      asOfDate
    }
  });

  let row;
  if (existing) {
    row = await prisma.marketPrice.update({
      where: { id: existing.id },
      data: { price, currency, source, notes },
      include: priceInclude
    });
    await writeAudit({
      user: actor,
      action: 'update',
      module: 'valuations',
      entityType: 'MarketPrice',
      entityId: row.id,
      summary: `Updated market price for ${asset.code} on ${asOfDate.toISOString().slice(0, 10)}`,
      before: existing as unknown as Record<string, unknown>,
      after: row as unknown as Record<string, unknown>
    });
  } else {
    row = await prisma.marketPrice.create({
      data: {
        id: shortId('mp'),
        organisationId: actor.organisationId,
        assetId,
        asOfDate,
        price,
        currency,
        source,
        notes,
        createdById: actor.id
      },
      include: priceInclude
    });
    await writeAudit({
      user: actor,
      action: 'create',
      module: 'valuations',
      entityType: 'MarketPrice',
      entityId: row.id,
      summary: `Created market price for ${asset.code} on ${asOfDate.toISOString().slice(0, 10)}`
    });
  }

  return serialize(row);
}

export async function updateMarketPrice(actor: AuthUser, id: string, body: Record<string, any>) {
  const existing = await prisma.marketPrice.findFirst({
    where: { id, organisationId: actor.organisationId },
    include: priceInclude
  });
  if (!existing) throw httpError(404, 'Market price not found');

  const today = startOfDay(new Date());
  const priceDate = startOfDay(existing.asOfDate);
  // Allow same-day edits; older prices are still editable as draft-ish per domain (same-day preferred)
  if (priceDate.getTime() !== today.getTime()) {
    // Still allow edit of any price (draft-ish) — no complex workflow
  }

  const data: Prisma.MarketPriceUpdateInput = {};

  if (pick(body, 'price') !== undefined) {
    const price = optionalDecimal(pick(body, 'price'));
    if (price == null || price.lessThanOrEqualTo(0)) {
      throw httpError(400, 'price must be a positive number');
    }
    data.price = price;
  }
  if (pick(body, 'currency') !== undefined) {
    data.currency = String(pick(body, 'currency') || 'NGN');
  }
  if (pick(body, 'source') !== undefined) {
    const source = String(pick(body, 'source') || 'manual').toLowerCase();
    if (!['manual', 'import'].includes(source)) {
      throw httpError(400, 'source must be manual or import');
    }
    data.source = source;
  }
  if (pick(body, 'notes') !== undefined) {
    data.notes = (pick(body, 'notes') as string) || null;
  }
  if (pick(body, 'as_of_date', 'asOfDate') !== undefined) {
    const asOfDateRaw = optionalDate(pick(body, 'as_of_date', 'asOfDate'));
    if (!asOfDateRaw) throw httpError(400, 'as_of_date is required');
    data.asOfDate = startOfDay(asOfDateRaw);
  }

  try {
    const updated = await prisma.marketPrice.update({
      where: { id },
      data,
      include: priceInclude
    });
    await writeAudit({
      user: actor,
      action: 'update',
      module: 'valuations',
      entityType: 'MarketPrice',
      entityId: id,
      summary: `Updated market price ${existing.asset?.code || id}`,
      before: existing as unknown as Record<string, unknown>,
      after: updated as unknown as Record<string, unknown>
    });
    return serialize(updated);
  } catch (err: any) {
    if (err?.code === 'P2002') {
      throw httpError(409, 'A market price already exists for this asset and date');
    }
    throw err;
  }
}

/** Latest market price on or before asOfDate for an asset in the org. */
export async function findLatestPriceOnOrBefore(
  organisationId: string,
  assetId: string,
  asOfDate: Date
) {
  return prisma.marketPrice.findFirst({
    where: {
      organisationId,
      assetId,
      asOfDate: { lte: startOfDay(asOfDate) }
    },
    orderBy: { asOfDate: 'desc' }
  });
}
