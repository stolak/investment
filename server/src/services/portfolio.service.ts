import { prisma } from '../utils/prisma.js';
import {
  httpError,
  nextOrgCode,
  optionalDate,
  pick,
  requireString,
  serialize,
  shortId
} from '../utils/helpers.js';
import type { AuthUser } from '../types/express/index.js';
import { writeAudit } from './audit.service.js';

async function loadPortfolio(organisationId: string, id: string) {
  const row = await prisma.portfolio.findFirst({
    where: { id, organisationId },
    include: { fund: { select: { id: true, code: true, name: true, status: true } } }
  });
  if (!row) throw httpError(404, 'Portfolio not found');
  return row;
}

export async function listPortfolios(user: AuthUser, opts?: { q?: string; status?: string }) {
  const q = opts?.q?.trim();
  const rows = await prisma.portfolio.findMany({
    where: {
      organisationId: user.organisationId,
      ...(opts?.status ? { status: opts.status } : {}),
      ...(q
        ? {
            OR: [
              { code: { contains: q } },
              { name: { contains: q } },
              { managerName: { contains: q } }
            ]
          }
        : {})
    },
    include: { fund: { select: { id: true, code: true, name: true, status: true } } },
    orderBy: { name: 'asc' }
  });
  return serialize(rows);
}

export async function getPortfolio(actor: AuthUser, id: string) {
  return serialize(await loadPortfolio(actor.organisationId, id));
}

export async function createPortfolio(actor: AuthUser, body: Record<string, any>) {
  const name = requireString(pick(body, 'name'), 'name');

  let code = String(pick(body, 'code') ?? '').trim();
  if (!code) code = await nextOrgCode(actor.organisationId, 'portfolio', 'PRT');

  const fundId = (pick(body, 'fund_id', 'fundId') as string) || null;
  if (fundId) {
    const fund = await prisma.fund.findFirst({
      where: { id: fundId, organisationId: actor.organisationId }
    });
    if (!fund) throw httpError(400, 'Fund not found');
  }

  const inceptionDate = optionalDate(pick(body, 'inception_date', 'inceptionDate'));

  try {
    const created = await prisma.portfolio.create({
      data: {
        id: shortId('prt'),
        organisationId: actor.organisationId,
        fundId,
        code,
        name,
        baseCurrency: String(pick(body, 'base_currency', 'baseCurrency') ?? 'NGN') || 'NGN',
        status: String(pick(body, 'status') ?? 'active') || 'active',
        description: (pick(body, 'description') as string) || null,
        ...(inceptionDate !== undefined ? { inceptionDate } : {}),
        managerName: (pick(body, 'manager_name', 'managerName') as string) || null,
        createdById: actor.id
      }
    });

    await writeAudit({
      user: actor,
      action: 'create',
      module: 'portfolios',
      entityType: 'Portfolio',
      entityId: created.id,
      summary: `Created portfolio ${code}`
    });

    return serialize(await loadPortfolio(actor.organisationId, created.id));
  } catch (err: any) {
    if (err?.code === 'P2002') throw httpError(409, 'Portfolio code already exists');
    throw err;
  }
}

export async function updatePortfolio(actor: AuthUser, id: string, body: Record<string, any>) {
  const existing = await prisma.portfolio.findFirst({
    where: { id, organisationId: actor.organisationId }
  });
  if (!existing) throw httpError(404, 'Portfolio not found');

  const data: Record<string, unknown> = {};
  if (pick(body, 'name') !== undefined) data.name = requireString(pick(body, 'name'), 'name');
  if (pick(body, 'fund_id', 'fundId') !== undefined) {
    const fundId = (pick(body, 'fund_id', 'fundId') as string) || null;
    if (fundId) {
      const fund = await prisma.fund.findFirst({
        where: { id: fundId, organisationId: actor.organisationId }
      });
      if (!fund) throw httpError(400, 'Fund not found');
    }
    data.fundId = fundId;
  }
  if (pick(body, 'base_currency', 'baseCurrency') !== undefined) {
    data.baseCurrency = String(pick(body, 'base_currency', 'baseCurrency') || 'NGN');
  }
  if (pick(body, 'status') !== undefined) data.status = String(pick(body, 'status'));
  if (pick(body, 'description') !== undefined) {
    data.description = (pick(body, 'description') as string) || null;
  }
  if (pick(body, 'inception_date', 'inceptionDate') !== undefined) {
    data.inceptionDate = optionalDate(pick(body, 'inception_date', 'inceptionDate')) ?? null;
  }
  if (pick(body, 'manager_name', 'managerName') !== undefined) {
    data.managerName = (pick(body, 'manager_name', 'managerName') as string) || null;
  }

  await prisma.portfolio.update({ where: { id }, data: data as any });
  const updated = await loadPortfolio(actor.organisationId, id);

  await writeAudit({
    user: actor,
    action: 'update',
    module: 'portfolios',
    entityType: 'Portfolio',
    entityId: id,
    summary: `Updated portfolio ${existing.code}`,
    before: existing as unknown as Record<string, unknown>,
    after: updated as unknown as Record<string, unknown>
  });

  return serialize(updated);
}
