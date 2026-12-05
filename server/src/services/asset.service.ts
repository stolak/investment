import { prisma } from '../utils/prisma.js';
import {
  httpError,
  nextOrgCode,
  optionalDate,
  optionalDecimal,
  pick,
  requireString,
  serialize,
  shortId
} from '../utils/helpers.js';
import type { AuthUser } from '../types/express/index.js';
import { writeAudit } from './audit.service.js';

const ASSET_CLASSES = new Set(['equity', 'bond', 'fund_unit', 'cash', 'other']);

async function loadAsset(organisationId: string, id: string) {
  const row = await prisma.asset.findFirst({
    where: { id, organisationId },
    include: { category: true }
  });
  if (!row) throw httpError(404, 'Asset not found');
  return row;
}

export async function listCategories(user: AuthUser) {
  const rows = await prisma.assetCategory.findMany({
    where: { organisationId: user.organisationId, isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }]
  });
  return serialize(rows);
}

export async function createCategory(actor: AuthUser, body: Record<string, any>) {
  const code = requireString(pick(body, 'code'), 'code').toUpperCase();
  const name = requireString(pick(body, 'name'), 'name');

  try {
    const created = await prisma.assetCategory.create({
      data: {
        id: shortId('acat'),
        organisationId: actor.organisationId,
        code,
        name,
        description: (pick(body, 'description') as string) || null,
        sortOrder: Number(pick(body, 'sort_order', 'sortOrder') ?? 0) || 0,
        isActive: pick(body, 'is_active', 'isActive') === false ? false : true
      }
    });

    await writeAudit({
      user: actor,
      action: 'create',
      module: 'assets',
      entityType: 'AssetCategory',
      entityId: created.id,
      summary: `Created asset category ${code}`
    });

    return serialize(created);
  } catch (err: any) {
    if (err?.code === 'P2002') throw httpError(409, 'Category code already exists');
    throw err;
  }
}

export async function listAssets(user: AuthUser, opts?: { q?: string; status?: string }) {
  const q = opts?.q?.trim();
  const rows = await prisma.asset.findMany({
    where: {
      organisationId: user.organisationId,
      ...(opts?.status ? { status: opts.status } : {}),
      ...(q
        ? {
            OR: [
              { code: { contains: q } },
              { name: { contains: q } },
              { ticker: { contains: q } },
              { isin: { contains: q } }
            ]
          }
        : {})
    },
    include: { category: true },
    orderBy: { name: 'asc' }
  });
  return serialize(rows);
}

export async function getAsset(actor: AuthUser, id: string) {
  return serialize(await loadAsset(actor.organisationId, id));
}

export async function createAsset(actor: AuthUser, body: Record<string, any>) {
  const name = requireString(pick(body, 'name'), 'name');
  const assetClass = requireString(pick(body, 'asset_class', 'assetClass'), 'asset_class');
  if (!ASSET_CLASSES.has(assetClass)) throw httpError(400, 'Invalid asset class');

  let code = String(pick(body, 'code') ?? '').trim();
  if (!code) code = await nextOrgCode(actor.organisationId, 'asset', 'AST');

  const categoryId = (pick(body, 'category_id', 'categoryId') as string) || null;
  if (categoryId) {
    const cat = await prisma.assetCategory.findFirst({
      where: { id: categoryId, organisationId: actor.organisationId }
    });
    if (!cat) throw httpError(400, 'Invalid category');
  }

  const faceValue = optionalDecimal(pick(body, 'face_value', 'faceValue'));
  const couponRate = optionalDecimal(pick(body, 'coupon_rate', 'couponRate'));
  const maturityDate = optionalDate(pick(body, 'maturity_date', 'maturityDate'));

  try {
    const created = await prisma.asset.create({
      data: {
        id: shortId('ast'),
        organisationId: actor.organisationId,
        categoryId,
        code,
        name,
        assetClass,
        currency: String(pick(body, 'currency') ?? 'NGN') || 'NGN',
        isin: (pick(body, 'isin') as string) || null,
        ticker: (pick(body, 'ticker') as string) || null,
        exchange: (pick(body, 'exchange') as string) || null,
        custodianName: (pick(body, 'custodian_name', 'custodianName') as string) || null,
        ...(faceValue !== undefined ? { faceValue } : {}),
        ...(couponRate !== undefined ? { couponRate } : {}),
        ...(maturityDate !== undefined ? { maturityDate } : {}),
        status: String(pick(body, 'status') ?? 'active') || 'active',
        notes: (pick(body, 'notes') as string) || null,
        createdById: actor.id
      }
    });

    await writeAudit({
      user: actor,
      action: 'create',
      module: 'assets',
      entityType: 'Asset',
      entityId: created.id,
      summary: `Created asset ${code}`
    });

    return serialize(await loadAsset(actor.organisationId, created.id));
  } catch (err: any) {
    if (err?.code === 'P2002') throw httpError(409, 'Asset code already exists');
    throw err;
  }
}

export async function updateAsset(actor: AuthUser, id: string, body: Record<string, any>) {
  const existing = await prisma.asset.findFirst({
    where: { id, organisationId: actor.organisationId }
  });
  if (!existing) throw httpError(404, 'Asset not found');

  const data: Record<string, unknown> = {};
  if (pick(body, 'name') !== undefined) data.name = requireString(pick(body, 'name'), 'name');
  if (pick(body, 'asset_class', 'assetClass') !== undefined) {
    const assetClass = requireString(pick(body, 'asset_class', 'assetClass'), 'asset_class');
    if (!ASSET_CLASSES.has(assetClass)) throw httpError(400, 'Invalid asset class');
    data.assetClass = assetClass;
  }
  if (pick(body, 'category_id', 'categoryId') !== undefined) {
    const categoryId = (pick(body, 'category_id', 'categoryId') as string) || null;
    if (categoryId) {
      const cat = await prisma.assetCategory.findFirst({
        where: { id: categoryId, organisationId: actor.organisationId }
      });
      if (!cat) throw httpError(400, 'Invalid category');
    }
    data.categoryId = categoryId;
  }
  if (pick(body, 'currency') !== undefined) {
    data.currency = String(pick(body, 'currency') || 'NGN');
  }
  if (pick(body, 'isin') !== undefined) data.isin = (pick(body, 'isin') as string) || null;
  if (pick(body, 'ticker') !== undefined) data.ticker = (pick(body, 'ticker') as string) || null;
  if (pick(body, 'exchange') !== undefined) {
    data.exchange = (pick(body, 'exchange') as string) || null;
  }
  if (pick(body, 'custodian_name', 'custodianName') !== undefined) {
    data.custodianName = (pick(body, 'custodian_name', 'custodianName') as string) || null;
  }
  if (pick(body, 'face_value', 'faceValue') !== undefined) {
    data.faceValue = optionalDecimal(pick(body, 'face_value', 'faceValue')) ?? null;
  }
  if (pick(body, 'coupon_rate', 'couponRate') !== undefined) {
    data.couponRate = optionalDecimal(pick(body, 'coupon_rate', 'couponRate')) ?? null;
  }
  if (pick(body, 'maturity_date', 'maturityDate') !== undefined) {
    data.maturityDate = optionalDate(pick(body, 'maturity_date', 'maturityDate')) ?? null;
  }
  if (pick(body, 'status') !== undefined) data.status = String(pick(body, 'status'));
  if (pick(body, 'notes') !== undefined) data.notes = (pick(body, 'notes') as string) || null;

  await prisma.asset.update({ where: { id }, data: data as any });
  const updated = await loadAsset(actor.organisationId, id);

  await writeAudit({
    user: actor,
    action: 'update',
    module: 'assets',
    entityType: 'Asset',
    entityId: id,
    summary: `Updated asset ${existing.code}`,
    before: existing as unknown as Record<string, unknown>,
    after: updated as unknown as Record<string, unknown>
  });

  return serialize(updated);
}
