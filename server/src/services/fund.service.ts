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

const FUND_STATUSES = new Set(['draft', 'active', 'closed', 'suspended']);

async function loadFund(organisationId: string, id: string) {
  const row = await prisma.fund.findFirst({
    where: { id, organisationId },
    include: {
      _count: { select: { portfolios: true, unitHolders: true } }
    }
  });
  if (!row) throw httpError(404, 'Fund not found');
  return row;
}

export async function listFunds(user: AuthUser, opts?: { q?: string; status?: string }) {
  const q = opts?.q?.trim();
  const rows = await prisma.fund.findMany({
    where: {
      organisationId: user.organisationId,
      ...(opts?.status ? { status: opts.status } : {}),
      ...(q
        ? {
            OR: [
              { code: { contains: q } },
              { name: { contains: q } },
              { strategy: { contains: q } }
            ]
          }
        : {})
    },
    include: {
      _count: { select: { portfolios: true, unitHolders: true } }
    },
    orderBy: { name: 'asc' }
  });
  return serialize(rows);
}

export async function getFund(actor: AuthUser, id: string) {
  return serialize(await loadFund(actor.organisationId, id));
}

export async function createFund(actor: AuthUser, body: Record<string, any>) {
  const name = requireString(pick(body, 'name'), 'name');
  const status = String(pick(body, 'status') ?? 'active') || 'active';
  if (!FUND_STATUSES.has(status)) throw httpError(400, 'Invalid fund status');

  let code = String(pick(body, 'code') ?? '').trim();
  if (!code) code = await nextOrgCode(actor.organisationId, 'fund', 'FND');

  const inceptionDate = optionalDate(pick(body, 'inception_date', 'inceptionDate'));
  const outstandingUnits = optionalDecimal(pick(body, 'outstanding_units', 'outstandingUnits'));

  try {
    const created = await prisma.fund.create({
      data: {
        id: shortId('fnd'),
        organisationId: actor.organisationId,
        code,
        name,
        strategy: (pick(body, 'strategy') as string) || null,
        baseCurrency: String(pick(body, 'base_currency', 'baseCurrency') ?? 'NGN') || 'NGN',
        ...(inceptionDate !== undefined ? { inceptionDate } : {}),
        status,
        description: (pick(body, 'description') as string) || null,
        ...(outstandingUnits !== undefined && outstandingUnits !== null
          ? { outstandingUnits }
          : {}),
        createdById: actor.id
      }
    });

    await writeAudit({
      user: actor,
      action: 'create',
      module: 'funds',
      entityType: 'Fund',
      entityId: created.id,
      summary: `Created fund ${code}`
    });

    return serialize(await loadFund(actor.organisationId, created.id));
  } catch (err: any) {
    if (err?.code === 'P2002') throw httpError(409, 'Fund code already exists');
    throw err;
  }
}

export async function updateFund(actor: AuthUser, id: string, body: Record<string, any>) {
  const existing = await prisma.fund.findFirst({
    where: { id, organisationId: actor.organisationId }
  });
  if (!existing) throw httpError(404, 'Fund not found');

  const data: Record<string, unknown> = {};
  if (pick(body, 'name') !== undefined) data.name = requireString(pick(body, 'name'), 'name');
  if (pick(body, 'strategy') !== undefined) data.strategy = (pick(body, 'strategy') as string) || null;
  if (pick(body, 'base_currency', 'baseCurrency') !== undefined) {
    data.baseCurrency = String(pick(body, 'base_currency', 'baseCurrency') || 'NGN');
  }
  if (pick(body, 'inception_date', 'inceptionDate') !== undefined) {
    data.inceptionDate = optionalDate(pick(body, 'inception_date', 'inceptionDate')) ?? null;
  }
  if (pick(body, 'status') !== undefined) {
    const status = String(pick(body, 'status'));
    if (!FUND_STATUSES.has(status)) throw httpError(400, 'Invalid fund status');
    data.status = status;
  }
  if (pick(body, 'description') !== undefined) {
    data.description = (pick(body, 'description') as string) || null;
  }
  if (pick(body, 'outstanding_units', 'outstandingUnits') !== undefined) {
    const units = optionalDecimal(pick(body, 'outstanding_units', 'outstandingUnits'));
    data.outstandingUnits = units ?? 0;
  }

  await prisma.fund.update({ where: { id }, data: data as any });
  const updated = await loadFund(actor.organisationId, id);

  await writeAudit({
    user: actor,
    action: 'update',
    module: 'funds',
    entityType: 'Fund',
    entityId: id,
    summary: `Updated fund ${existing.code}`,
    before: existing as unknown as Record<string, unknown>,
    after: updated as unknown as Record<string, unknown>
  });

  return serialize(updated);
}
