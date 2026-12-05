import { Prisma } from '@prisma/client';
import { prisma } from '../utils/prisma.js';
import {
  httpError,
  nextOrgCode,
  optionalDate,
  optionalDecimal,
  pick,
  serialize,
  shortId
} from '../utils/helpers.js';
import type { AuthUser } from '../types/express/index.js';
import { writeAudit } from './audit.service.js';
import { assertNotSelfApprove, recordApproval } from './investor-ops.shared.js';

const navInclude = {
  fund: {
    select: {
      id: true,
      code: true,
      name: true,
      baseCurrency: true,
      outstandingUnits: true
    }
  },
  journalEntry: {
    select: { id: true, entryNumber: true, status: true }
  },
  unitPrices: {
    select: { id: true, price: true, asOfDate: true, source: true }
  }
} as const;

function startOfDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

async function loadNav(organisationId: string, id: string) {
  const row = await prisma.navRecord.findFirst({
    where: { id, organisationId },
    include: navInclude
  });
  if (!row) throw httpError(404, 'NAV record not found');
  return row;
}

function computeNavFields(
  totalAssets: Prisma.Decimal,
  totalLiabilities: Prisma.Decimal,
  outstandingUnits: Prisma.Decimal
) {
  const netAssetValue = totalAssets.sub(totalLiabilities).toDecimalPlaces(2);
  const navPerUnit = outstandingUnits.greaterThan(0)
    ? netAssetValue.div(outstandingUnits).toDecimalPlaces(6)
    : new Prisma.Decimal(0);
  return { netAssetValue, navPerUnit };
}

/** Sum completed valuation market values for portfolios linked to the fund on asOfDate. */
export async function computeFundAssetsFromValuations(
  organisationId: string,
  fundId: string,
  asOfDate: Date
): Promise<Prisma.Decimal> {
  const day = startOfDay(asOfDate);
  const portfolios = await prisma.portfolio.findMany({
    where: { organisationId, fundId },
    select: { id: true }
  });
  if (!portfolios.length) return new Prisma.Decimal(0);

  const portfolioIds = portfolios.map((p) => p.id);
  const runs = await prisma.valuationRun.findMany({
    where: {
      organisationId,
      portfolioId: { in: portfolioIds },
      asOfDate: day,
      status: 'completed'
    },
    select: { portfolioId: true, totalMarketValue: true, completedAt: true, createdAt: true }
  });

  // Prefer one completed run per portfolio (latest completed)
  const bestByPortfolio = new Map<string, (typeof runs)[number]>();
  for (const run of runs) {
    const prev = bestByPortfolio.get(run.portfolioId);
    if (!prev) {
      bestByPortfolio.set(run.portfolioId, run);
      continue;
    }
    const prevAt = prev.completedAt ?? prev.createdAt;
    const nextAt = run.completedAt ?? run.createdAt;
    if (nextAt > prevAt) bestByPortfolio.set(run.portfolioId, run);
  }

  let total = new Prisma.Decimal(0);
  for (const run of bestByPortfolio.values()) {
    total = total.add(run.totalMarketValue);
  }
  return total.toDecimalPlaces(2);
}

export async function listNavRecords(
  actor: AuthUser,
  opts?: { fund_id?: string; status?: string }
) {
  const rows = await prisma.navRecord.findMany({
    where: {
      organisationId: actor.organisationId,
      ...(opts?.fund_id ? { fundId: opts.fund_id } : {}),
      ...(opts?.status ? { status: opts.status } : {})
    },
    include: navInclude,
    orderBy: [{ asOfDate: 'desc' }, { createdAt: 'desc' }]
  });
  return serialize(rows);
}

export async function getNavRecord(actor: AuthUser, id: string) {
  return serialize(await loadNav(actor.organisationId, id));
}

export async function createNavRecord(actor: AuthUser, body: Record<string, any>) {
  const fundId = String(pick(body, 'fund_id', 'fundId') || '').trim();
  if (!fundId) throw httpError(400, 'fund_id is required');

  const fund = await prisma.fund.findFirst({
    where: { id: fundId, organisationId: actor.organisationId }
  });
  if (!fund) throw httpError(400, 'Fund not found');

  const asOfDateRaw = optionalDate(pick(body, 'as_of_date', 'asOfDate'));
  if (!asOfDateRaw) throw httpError(400, 'as_of_date is required');
  const asOfDate = startOfDay(asOfDateRaw);

  const computedAssets = await computeFundAssetsFromValuations(
    actor.organisationId,
    fundId,
    asOfDate
  );

  const overrideAssets = optionalDecimal(pick(body, 'total_assets', 'totalAssets'));
  const totalAssets = overrideAssets ?? computedAssets;
  if (totalAssets.lessThan(0)) throw httpError(400, 'total_assets cannot be negative');

  const totalLiabilities =
    optionalDecimal(pick(body, 'total_liabilities', 'totalLiabilities')) ?? new Prisma.Decimal(0);
  if (totalLiabilities.lessThan(0)) throw httpError(400, 'total_liabilities cannot be negative');

  const outstandingUnits =
    optionalDecimal(pick(body, 'outstanding_units', 'outstandingUnits')) ?? fund.outstandingUnits;

  const { netAssetValue, navPerUnit } = computeNavFields(
    totalAssets,
    totalLiabilities,
    outstandingUnits
  );
  const code = await nextOrgCode(actor.organisationId, 'nav', 'NAV');

  try {
    const created = await prisma.navRecord.create({
      data: {
        id: shortId('nav'),
        organisationId: actor.organisationId,
        fundId,
        code,
        asOfDate,
        totalAssets: totalAssets.toDecimalPlaces(2),
        totalLiabilities: totalLiabilities.toDecimalPlaces(2),
        netAssetValue,
        outstandingUnits,
        navPerUnit,
        status: 'draft',
        memo: (pick(body, 'memo') as string) || null,
        createdById: actor.id
      }
    });

    await writeAudit({
      user: actor,
      action: 'create',
      module: 'nav',
      entityType: 'NavRecord',
      entityId: created.id,
      summary: `Created NAV draft ${code} for ${fund.code} (assets=${totalAssets}, computed=${computedAssets})`
    });

    const result = await loadNav(actor.organisationId, created.id);
    return serialize({
      ...result,
      computed_total_assets: computedAssets,
      assets_from_valuations: computedAssets
    });
  } catch (err: any) {
    if (err?.code === 'P2002') throw httpError(409, 'NAV code already exists');
    throw err;
  }
}

export async function updateNavRecord(actor: AuthUser, id: string, body: Record<string, any>) {
  const existing = await prisma.navRecord.findFirst({
    where: { id, organisationId: actor.organisationId }
  });
  if (!existing) throw httpError(404, 'NAV record not found');
  if (existing.status !== 'draft') throw httpError(400, 'Only draft NAV records can be edited');

  const data: Record<string, unknown> = {};

  if (pick(body, 'as_of_date', 'asOfDate') !== undefined) {
    const asOfDateRaw = optionalDate(pick(body, 'as_of_date', 'asOfDate'));
    if (!asOfDateRaw) throw httpError(400, 'as_of_date is required');
    data.asOfDate = startOfDay(asOfDateRaw);
  }

  if (pick(body, 'total_assets', 'totalAssets') !== undefined) {
    const totalAssets = optionalDecimal(pick(body, 'total_assets', 'totalAssets'));
    if (totalAssets == null || totalAssets.lessThan(0)) {
      throw httpError(400, 'total_assets cannot be negative');
    }
    data.totalAssets = totalAssets.toDecimalPlaces(2);
  }

  if (pick(body, 'total_liabilities', 'totalLiabilities') !== undefined) {
    const totalLiabilities =
      optionalDecimal(pick(body, 'total_liabilities', 'totalLiabilities')) ?? new Prisma.Decimal(0);
    if (totalLiabilities.lessThan(0)) {
      throw httpError(400, 'total_liabilities cannot be negative');
    }
    data.totalLiabilities = totalLiabilities.toDecimalPlaces(2);
  }

  if (pick(body, 'outstanding_units', 'outstandingUnits') !== undefined) {
    const units = optionalDecimal(pick(body, 'outstanding_units', 'outstandingUnits'));
    if (units == null || units.lessThan(0)) {
      throw httpError(400, 'outstanding_units cannot be negative');
    }
    data.outstandingUnits = units;
  }

  if (pick(body, 'memo') !== undefined) {
    data.memo = (pick(body, 'memo') as string) || null;
  }

  // Optionally recompute assets from valuations for the (possibly new) as-of date
  if (pick(body, 'recompute_assets', 'recomputeAssets') === true) {
    const asOf = (data.asOfDate as Date | undefined) ?? existing.asOfDate;
    data.totalAssets = await computeFundAssetsFromValuations(
      actor.organisationId,
      existing.fundId,
      asOf
    );
  }

  const nextAssets = (data.totalAssets as Prisma.Decimal | undefined) ?? existing.totalAssets;
  const nextLiab =
    (data.totalLiabilities as Prisma.Decimal | undefined) ?? existing.totalLiabilities;
  const nextUnits =
    (data.outstandingUnits as Prisma.Decimal | undefined) ?? existing.outstandingUnits;
  const computed = computeNavFields(nextAssets, nextLiab, nextUnits);
  data.netAssetValue = computed.netAssetValue;
  data.navPerUnit = computed.navPerUnit;

  await prisma.navRecord.update({ where: { id }, data: data as any });
  const updated = await loadNav(actor.organisationId, id);

  await writeAudit({
    user: actor,
    action: 'update',
    module: 'nav',
    entityType: 'NavRecord',
    entityId: id,
    summary: `Updated draft ${existing.code}`,
    before: existing as unknown as Record<string, unknown>,
    after: updated as unknown as Record<string, unknown>
  });

  return serialize(updated);
}

export async function submitNav(actor: AuthUser, id: string) {
  const existing = await prisma.navRecord.findFirst({
    where: { id, organisationId: actor.organisationId }
  });
  if (!existing) throw httpError(404, 'NAV record not found');
  if (existing.status !== 'draft' && existing.status !== 'rejected') {
    throw httpError(400, 'Only draft or rejected NAV records can be submitted');
  }

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.navRecord.update({
      where: { id },
      data: {
        status: 'pending_approval',
        submittedById: actor.id,
        submittedAt: now,
        rejectedById: null,
        rejectedAt: null,
        rejectionReason: null
      }
    });
    await recordApproval(actor.organisationId, 'nav', id, 'submit', actor.id, null, tx);
  });

  await writeAudit({
    user: actor,
    action: 'submit',
    module: 'nav',
    entityType: 'NavRecord',
    entityId: id,
    summary: `Submitted NAV ${existing.code} for approval`
  });

  return serialize(await loadNav(actor.organisationId, id));
}

export async function approveNav(actor: AuthUser, id: string) {
  const existing = await prisma.navRecord.findFirst({
    where: { id, organisationId: actor.organisationId }
  });
  if (!existing) throw httpError(404, 'NAV record not found');
  if (existing.status !== 'pending_approval') {
    throw httpError(400, 'Only pending NAV records can be approved');
  }
  assertNotSelfApprove(existing.createdById, actor.id);

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.navRecord.update({
      where: { id },
      data: { status: 'approved', approvedById: actor.id, approvedAt: now }
    });
    await recordApproval(actor.organisationId, 'nav', id, 'approve', actor.id, null, tx);
  });

  await writeAudit({
    user: actor,
    action: 'approve',
    module: 'nav',
    entityType: 'NavRecord',
    entityId: id,
    summary: `Approved NAV ${existing.code}`
  });

  return serialize(await loadNav(actor.organisationId, id));
}

export async function rejectNav(actor: AuthUser, id: string, body: Record<string, any>) {
  const existing = await prisma.navRecord.findFirst({
    where: { id, organisationId: actor.organisationId }
  });
  if (!existing) throw httpError(404, 'NAV record not found');
  if (existing.status !== 'pending_approval') {
    throw httpError(400, 'Only pending NAV records can be rejected');
  }
  assertNotSelfApprove(existing.createdById, actor.id);

  const reason = String(pick(body, 'reason', 'rejection_reason', 'rejectionReason') || '').trim();
  if (!reason) throw httpError(400, 'rejection reason is required');

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.navRecord.update({
      where: { id },
      data: {
        status: 'rejected',
        rejectedById: actor.id,
        rejectedAt: now,
        rejectionReason: reason
      }
    });
    await recordApproval(actor.organisationId, 'nav', id, 'reject', actor.id, reason, tx);
  });

  await writeAudit({
    user: actor,
    action: 'reject',
    module: 'nav',
    entityType: 'NavRecord',
    entityId: id,
    summary: `Rejected NAV ${existing.code}: ${reason}`
  });

  return serialize(await loadNav(actor.organisationId, id));
}

/**
 * Publish approved NAV → upsert UnitPrice.
 * Blocks publish when outstandingUnits = 0 and navPerUnit would be meaningless for dealing
 * (domain: allow draft with 0 units; block publish).
 * Phase 4: does NOT auto-book unrealised to GL (journalEntryId left null unless later wired).
 */
export async function publishNav(actor: AuthUser, id: string) {
  const existing = await prisma.navRecord.findFirst({
    where: { id, organisationId: actor.organisationId }
  });
  if (!existing) throw httpError(404, 'NAV record not found');
  if (existing.status !== 'approved') {
    throw httpError(400, 'Only approved NAV records can be published');
  }
  if (existing.outstandingUnits.lessThanOrEqualTo(0)) {
    throw httpError(400, 'Cannot publish NAV when outstanding units are zero');
  }

  const publishedSameDate = await prisma.navRecord.findFirst({
    where: {
      organisationId: actor.organisationId,
      fundId: existing.fundId,
      asOfDate: existing.asOfDate,
      status: 'published',
      id: { not: id }
    }
  });
  if (publishedSameDate) {
    throw httpError(
      409,
      `A published NAV already exists for this fund on ${existing.asOfDate.toISOString().slice(0, 10)}. Corrections require a new as-of date.`
    );
  }

  const now = new Date();
  const unitPriceId = shortId('up');

  await prisma.$transaction(async (tx) => {
    const claimed = await tx.navRecord.updateMany({
      where: { id, organisationId: actor.organisationId, status: 'approved' },
      data: {
        status: 'published',
        publishedById: actor.id,
        publishedAt: now
      }
    });
    if (claimed.count !== 1) {
      throw httpError(409, 'NAV was already published or status changed');
    }

    await recordApproval(actor.organisationId, 'nav', id, 'publish', actor.id, null, tx);

    const existingUp = await tx.unitPrice.findFirst({
      where: {
        organisationId: actor.organisationId,
        fundId: existing.fundId,
        asOfDate: existing.asOfDate
      }
    });

    if (existingUp) {
      await tx.unitPrice.update({
        where: { id: existingUp.id },
        data: {
          price: existing.navPerUnit,
          source: 'nav_publish',
          navRecordId: id
        }
      });
    } else {
      await tx.unitPrice.create({
        data: {
          id: unitPriceId,
          organisationId: actor.organisationId,
          fundId: existing.fundId,
          asOfDate: existing.asOfDate,
          price: existing.navPerUnit,
          source: 'nav_publish',
          navRecordId: id
        }
      });
    }
  });

  await writeAudit({
    user: actor,
    action: 'publish',
    module: 'nav',
    entityType: 'NavRecord',
    entityId: id,
    summary: `Published NAV ${existing.code}; unit price ${existing.navPerUnit}`
  });

  return serialize(await loadNav(actor.organisationId, id));
}
